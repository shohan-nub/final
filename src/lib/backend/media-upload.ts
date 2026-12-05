import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import { getDatabase } from "@/db";
import { auditLogs, mediaAssets } from "@/db/schema";
import { mediaUploadPolicy, validateUploadFile, uploadSection } from "@/lib/media-upload-policy";
import { AdminError } from "./admin";
import { uploadStorage } from "./filesystem-storage";

export async function readUpload(request: Request) {
  const section = uploadSection(request.headers.get("x-media-section"));
  if (!section) throw new AdminError(400, "Invalid media section.");
  const mimeType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  let name: string;
  try { name = decodeURIComponent(request.headers.get("x-file-name") ?? "").split(/[\\/]/).at(-1)!; } catch { throw new AdminError(400, "The filename is invalid."); }
  if (!name || name.length > 255 || /[\x00-\x1f\x7f]/.test(name)) throw new AdminError(400, "The filename is invalid.");
  const declaredSize = request.headers.get("content-length");
  if (declaredSize && !/^\d+$/.test(declaredSize)) throw new AdminError(400, "Invalid upload size.");
  const error = validateUploadFile(name, mimeType, declaredSize ? Number(declaredSize) : 1);
  if (error) throw new AdminError(error.includes("exceeds") ? 413 : 415, error);
  const limit = mimeType.startsWith("image/") ? mediaUploadPolicy.imageBytes : mediaUploadPolicy.videoBytes;
  const reader = request.body?.getReader(); if (!reader) throw new AdminError(400, "Choose a file to upload.");
  const chunks: Uint8Array[] = []; let size = 0;
  try { while (true) { const { value, done } = await reader.read(); if (done) break; size += value.byteLength; if (size > limit) { await reader.cancel(); throw new AdminError(413, "The file exceeds its upload size limit."); } chunks.push(value); } }
  finally { reader.releaseLock(); }
  if (!size || (declaredSize && Number(declaredSize) !== size)) throw new AdminError(400, "The file is empty or incomplete.");
  return { name, mimeType, body: Buffer.concat(chunks), size, section };
}

export async function validateUpload(input: Awaited<ReturnType<typeof readUpload>>) {
  const detected = await fileTypeFromBuffer(input.body).catch(() => undefined);
  if (!detected || detected.mime !== input.mimeType) throw new AdminError(415, "File contents do not match the selected image/video type.");
  let width: number | null = null, height: number | null = null;
  if (input.mimeType.startsWith("image/")) {
    try {
      const image = sharp(input.body, { limitInputPixels: mediaUploadPolicy.maxPixels, failOn: "warning" });
      const info = await image.metadata();
      if (!info.width || !info.height || info.width * info.height > mediaUploadPolicy.maxPixels) throw new Error();
      await image.stats(); // Decode the image, not merely its header.
      width = info.width; height = info.height;
    } catch { throw new AdminError(422, "The image is corrupt, unsupported or exceeds 40 megapixels."); }
  }
  return { ...input, width, height, kind: input.mimeType.startsWith("image/") ? "image" as const : "video" as const, sha256: createHash("sha256").update(input.body).digest("hex") };
}
export async function saveUpload(values: typeof mediaAssets.$inferInsert, userId: string, label: string) {
  await getDatabase().transaction(async tx => {
    await tx.insert(mediaAssets).values(values);
    await tx.insert(auditLogs).values({ id: randomUUID(), actorId: userId, action: "media.upload", entityType: "media_asset", entityId: values.id, details: { label, mimeType: values.mimeType, bytes: values.byteSize } });
  });
}
export async function storeUpload(input: Awaited<ReturnType<typeof validateUpload>>, userId: string, deps = { storage: uploadStorage, save: saveUpload }) {
  const storage = await deps.storage();
  const section = uploadSection(input.section);
  if (!section) throw new AdminError(400, "Invalid media section.");
  const extension = mediaUploadPolicy.types[input.mimeType]?.[0];
  if (!extension) throw new AdminError(415, "Unsupported media type.");
  const id = randomUUID(), generatedName = randomUUID() + "." + extension;
  const key = `${section}/${id}/${generatedName}`, publicPath = storage.publicUrl(key);
  let created = false;
  try {
    await storage.put(key, input.body, input.mimeType, input.sha256); created = true;
    await storage.verify(key, input.size, input.sha256);
    const record = { id, kind: input.kind, sourceKind: "uploaded" as const, storageKey: key, publicPath, mimeType: input.mimeType, byteSize: input.size, sha256: input.sha256, width: input.width, height: input.height, durationMs: null, altText: input.name.replace(/\.[^.]+$/, "").slice(0, 300), visibility: "public" as const, status: "ready" as const, uploadedBy: userId };
    await deps.save(record, userId, input.name);
    return { ...record, originalFilename: input.name, usage: [], version: 1 };
  } catch {
    if (created) await storage.remove(key).catch(() => { console.error("Upload cleanup failed; filesystem reconciliation required."); });
    throw new AdminError(502, "Upload could not be saved and verified. Check filesystem access and database availability, then retry.");
  }
}
let processing = false;
const attempts = new Map<string, { start: number; count: number }>();
export function reserveUpload(userId: string) {
  const now = Date.now(); for (const [id, entry] of attempts) if (now - entry.start > 60_000) attempts.delete(id);
  const bucket = attempts.get(userId) ?? { start: now, count: 0 };
  if (processing || bucket.count >= 10) throw new AdminError(429, "Another upload is processing, or the upload rate limit was reached. Please retry shortly.");
  bucket.count++; attempts.set(userId, bucket); processing = true; return () => { processing = false; };
}

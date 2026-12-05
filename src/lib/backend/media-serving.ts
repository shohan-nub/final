import "server-only";
import { Readable } from "node:stream";
import { eq } from "drizzle-orm";
import { getDatabase } from "@/db";
import { mediaAssets } from "@/db/schema";
import { mediaUploadPolicy } from "@/lib/media-upload-policy";
import { filesystemConfiguration, filesystemPublicUrl, mediaKeyParts, openStoredFile } from "./filesystem-core";

type PublicFile = Pick<typeof mediaAssets.$inferSelect, "id" | "sourceKind" | "storageKey" | "publicPath" | "visibility" | "status" | "mimeType" | "kind" | "byteSize">;
async function lookup(id: string): Promise<PublicFile | undefined> {
  const [asset] = await getDatabase().select({ id: mediaAssets.id, sourceKind: mediaAssets.sourceKind, storageKey: mediaAssets.storageKey, publicPath: mediaAssets.publicPath, visibility: mediaAssets.visibility, status: mediaAssets.status, mimeType: mediaAssets.mimeType, kind: mediaAssets.kind, byteSize: mediaAssets.byteSize }).from(mediaAssets).where(eq(mediaAssets.id, id)).limit(1);
  return asset;
}
async function openFile(key: string) {
  const config = filesystemConfiguration(); if (!config) throw Error("STORAGE_NOT_CONFIGURED");
  return openStoredFile(config, key);
}
const baseHeaders = { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Cross-Origin-Resource-Policy": "same-origin" };
const unavailable = (status: number) => new Response(null, { status, headers: baseHeaders });
export function mediaRange(value: string | null, size: number) {
  if (!value) return { start: 0, end: size - 1, partial: false };
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2])) return null;
  let start: number, end: number;
  if (!match[1]) { const suffix = Number(match[2]); if (!Number.isSafeInteger(suffix) || suffix < 1) return null; start = Math.max(0, size - suffix); end = size - 1; }
  else { start = Number(match[1]); end = match[2] ? Number(match[2]) : size - 1; }
  if (![start,end].every(Number.isSafeInteger) || start < 0 || start >= size || end < start) return null;
  return { start, end: Math.min(end, size - 1), partial: true };
}
export async function serveUploadedMedia(request: Request, id: string, filename: string, deps = { lookup, openFile }) {
  const key = `portfolio-media/${id}/${filename}`;
  if (!mediaKeyParts(key)) return unavailable(404);
  let asset: PublicFile | undefined;
  try { asset = await deps.lookup(id); } catch { return unavailable(503); }
  const keyParts = asset ? mediaKeyParts(asset.storageKey) : null;
  if (!asset || asset.visibility !== "public" || asset.status !== "ready" || asset.sourceKind !== "uploaded" || asset.id !== id || !keyParts || keyParts[1] !== id || keyParts[2] !== filename || asset.publicPath !== filesystemPublicUrl(asset.storageKey) || !mediaUploadPolicy.types[asset.mimeType]?.includes(filename.split(".").at(-1)!) || !asset.mimeType.startsWith(asset.kind + "/")) return unavailable(404);
  try {
    const { file, info } = await deps.openFile(asset.storageKey);
    if (info.size !== asset.byteSize || info.size < 1) { await file.close(); return unavailable(404); }
    const range = mediaRange(request.headers.get("range"), info.size);
    if (!range) { await file.close(); return new Response(null, { status: 416, headers: { ...baseHeaders, "Content-Range": `bytes */${info.size}`, "Accept-Ranges": "bytes" } }); }
    const headers = { ...baseHeaders, "Content-Type": asset.mimeType, "Content-Length": String(range.end - range.start + 1), "Content-Disposition": `inline; filename="${filename}"`, "Accept-Ranges": "bytes", ...(range.partial ? { "Content-Range": `bytes ${range.start}-${range.end}/${info.size}` } : {}) };
    if (request.method === "HEAD") { await file.close(); return new Response(null, { status: range.partial ? 206 : 200, headers }); }
    if (request.signal.aborted) { await file.close(); return unavailable(499); }
    const stream = file.createReadStream({ start: range.start, end: range.end, autoClose: true });
    const abort = () => stream.destroy(); request.signal.addEventListener("abort", abort, { once: true });
    stream.once("close", () => request.signal.removeEventListener("abort", abort));
    return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { status: range.partial ? 206 : 200, headers });
  } catch { return unavailable(404); }
}

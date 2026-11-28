import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createStorageSigner } from "../../supabase/server";
import { localPreviewEnabled } from "../local-preview";
import { getVisualSlot, visualExpirySeconds, visualSlots } from "../visual-slots";
import { RepositoryError } from "./result";
import { verifiedVisualPaths } from "./verified-visual-paths";
import { publicSlotId } from "./storage-slot-ids";

export type StoredVisual = { object?: string; external?: string; bucket?: true; alt?: string; href?: string | null };
export const visualFileName = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:webp|jpg|png|mp4)$/;
const previewRoot = () => join(process.cwd(), ".sparklab-visual-preview");

async function readRange(path: string, { start, end }: { start: number; end: number }) {
  const buffer = Buffer.alloc(end - start + 1);
  const file = await open(path, "r");
  try {
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await file.read(buffer, offset, buffer.length - offset, start + offset);
      if (!bytesRead) throw new RepositoryError("read local visual");
      offset += bytesRead;
    }
    return buffer;
  } finally {
    await file.close();
  }
}

export class SiteStorageRepository {
  async signPublished(paths: string[], getSigner = createStorageSigner) {
    if (!paths.length) return new Map<string, string>();
    const { data, error } = await getSigner().createSignedUrls(paths, visualExpirySeconds);
    if (error) throw new RepositoryError("sign published visuals");
    return new Map((data ?? []).flatMap(item => item.path && item.signedUrl && !item.error ? [[item.path, item.signedUrl]] : []));
  }

  async getVerifiedUrls() {
    const paths = new Map<string, string>(Object.entries(verifiedVisualPaths).map(([id, path]) => [path, id]));
    const { data, error } = await createStorageSigner().createSignedUrls([...paths.keys()], visualExpirySeconds);
    if (error) throw new RepositoryError("sign site visuals");
    const signed = new Map<string, string>();
    for (const item of data ?? []) {
      const id = item.path ? paths.get(item.path) : undefined;
      if (id && item.signedUrl && !item.error) signed.set(publicSlotId(id), item.signedUrl);
    }
    return signed;
  }
}

function slotDirectory(id: string) {
  if (!localPreviewEnabled() || !getVisualSlot(id)) throw new RepositoryError("open visual preview slot");
  return join(previewRoot(), id);
}

export class LocalVisualRepository {
  async get(id: string): Promise<StoredVisual> {
    try {
      const text = await readFile(join(slotDirectory(id), "current.json"), "utf8");
      return JSON.parse(text) as StoredVisual;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
      throw error;
    }
  }

  async list() {
    return Object.fromEntries(await Promise.all(visualSlots.map(async ({ id }) => [id, await this.get(id)])));
  }

  async save(id: string, entry: StoredVisual, upload?: { file: Blob; extension: string }) {
    const dir = slotDirectory(id);
    await mkdir(dir, { recursive: true });
    const temporary = join(dir, randomUUID() + ".json");
    const object = upload ? `${randomUUID()}.${upload.extension}` : undefined;
    try {
      if (upload && object) await writeFile(join(dir, object), Buffer.from(await upload.file.arrayBuffer()), { flag: "wx" });
      const saved = object ? { ...entry, object } : entry;
      await writeFile(temporary, JSON.stringify(saved), { flag: "wx" });
      await rename(temporary, join(dir, "current.json"));
      return saved;
    } catch (error) {
      await rm(temporary, { force: true }).catch(() => {});
      if (object) await rm(join(dir, object), { force: true }).catch(() => {});
      throw error;
    }
  }

  async file(id: string, file: string) {
    if (!visualFileName.test(file)) return null;
    const path = join(slotDirectory(id), file);
    try {
      const details = await stat(path);
      if (!details.isFile()) return null;
      return { size: details.size, read: (range: { start: number; end: number }) => readRange(path, range) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }
}

import "server-only";

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database";
import { portfolioBucket } from "@/lib/supabase/server";
import { getVisualSlot } from "../visual-slots";
import { readResult, RepositoryError, StorageRepositoryError } from "./result";
import type { StoredVisual } from "./visual-assets";
import { publicSlotId, storageSlotId } from "./storage-slot-ids";

// `id` is the public slot id; Storage keeps the original folder names (see storage-slot-ids).
export const managedVisualPath = (id: string, object: string) => "site-visuals/" + storageSlotId(id) + "/" + object;

function manifest(value: Json): Record<string, StoredVisual> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, StoredVisual> : {};
}

export class PublishedVisualRepository {
  constructor(private readonly client: SupabaseClient<Database>) {}

  private async current() {
    const result = await this.client.from("site_settings").select("visual_overrides").eq("id", 1).maybeSingle();
    return manifest(readResult("read site visuals", result)?.visual_overrides ?? null);
  }

  // Rows are keyed by the stored slot id; callers only ever see public ids.
  async list() {
    return Object.fromEntries(Object.entries(await this.current()).map(([id, entry]) => [publicSlotId(id), entry]));
  }

  async get(id: string) {
    return (await this.current())[storageSlotId(id)] ?? {};
  }

  async save(id: string, entry: StoredVisual, upload?: { file: Blob; extension: string }, expected?: StoredVisual) {
    if (!getVisualSlot(id)) throw new RepositoryError("save unknown visual");
    const bucket = portfolioBucket(this.client);
    const object = upload ? randomUUID() + "." + upload.extension : undefined;
    const path = object ? managedVisualPath(id, object) : undefined;
    if (upload && path) {
      const result = await bucket.upload(path, upload.file, { contentType: upload.file.type, upsert: false });
      if (result.error) throw new StorageRepositoryError("upload visual");
    }
    const saved = object ? { ...entry, object } : entry;
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = await this.current();
      const key = storageSlotId(id);
      const previous = current[key] ?? {};
      if (expected && JSON.stringify(expected) !== JSON.stringify(previous)) break;
      const next = { ...current };
      if (Object.keys(saved).length) next[key] = saved;
      else delete next[key];
      const result = await this.client.from("site_settings").update({ visual_overrides: next })
        .eq("id", 1).eq("visual_overrides", JSON.stringify(current)).select("id").maybeSingle();
      if (result.error) {
        // The response may be lost after the write. Preserve an object that might now be referenced.
        throw new RepositoryError("save visual", result.error.code);
      }
      if (result.data) {
        // Remove only objects previously generated for this slot, after the new manifest is durable.
        if (previous.object && previous.object !== saved.object && /^[0-9a-f-]{36}\.(webp|jpg|png|mp4)$/.test(previous.object))
          await bucket.remove([managedVisualPath(id, previous.object)]).catch(() => {});
        return saved;
      }
    }
    if (path) await bucket.remove([path]).catch(() => {});
    throw new RepositoryError("save concurrent visual", "40001");
  }
}

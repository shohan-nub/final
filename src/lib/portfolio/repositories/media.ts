import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, PortfolioTables } from "@/lib/supabase/database";
import type { createStorageSigner } from "@/lib/supabase/server";
import { readResult, RepositoryError, StorageRepositoryError } from "./result";

const managementFields = "id,project_id,kind,storage_path,external_url,alt_text,caption,sort_order";
type MediaTable = PortfolioTables["project_media"];

export class MediaRepository {
  constructor(
    private readonly db: SupabaseClient<Database>,
    private readonly getSigner: typeof createStorageSigner,
  ) {}

  async listManaged(projectId: string) {
    const pageSize = 100;
    const readPage = async (offset: number) => {
      const response = await this.db.from("project_media").select(managementFields)
        .eq("project_id", projectId).order("sort_order").order("id").range(offset, offset + pageSize - 1);
      return readResult("list managed media records", response) ?? [];
    };
    const rows = await readPage(0);
    for (let offset = pageSize; rows.length === offset; offset += pageSize) {
      const page = await readPage(offset);
      rows.push(...page);
      if (page.length < pageSize) break;
    }
    return rows;
  }

  async listByProject(projectId: string) {
    const response = await this.db.from("project_media")
      .select("id,kind,storage_path,external_url,alt_text,caption,sort_order,projects!inner(id)")
      .eq("project_id", projectId).not("projects.published_at", "is", null)
      .order("sort_order").order("id");
    return readResult("list public project media", response) ?? [];
  }

  async getProjectCover(projectId: string) {
    const response = await this.db.from("projects").select("cover_path,cover_alt")
      .eq("id", projectId).not("published_at", "is", null).maybeSingle();
    return readResult("read public project cover", response);
  }

  async signPaths(paths: string[], expiresIn: number): Promise<Map<string, string>> {
    if (!paths.length) return new Map();
    const { data, error } = await this.getSigner().createSignedUrls(paths, expiresIn);
    if (error) throw new RepositoryError("sign project media");
    const urls = new Map<string, string>();
    for (const item of data ?? []) {
      if (item.path && item.signedUrl && !item.error) urls.set(item.path, item.signedUrl);
    }
    return urls;
  }

  async findById(projectId: string, id: string) {
    const response = await this.db.from("project_media").select(managementFields)
      .eq("project_id", projectId).eq("id", id).maybeSingle();
    return readResult("find project media by ID", response);
  }

  async create(values: MediaTable["Insert"]) {
    const response = await this.db.from("project_media").insert(values).select(managementFields).single();
    return readResult("create project media", response);
  }

  async update(projectId: string, id: string, values: MediaTable["Update"]) {
    const response = await this.db.from("project_media").update(values)
      .eq("project_id", projectId).eq("id", id).select(managementFields).maybeSingle();
    return readResult("update project media", response);
  }

  async delete(projectId: string, id: string) {
    const response = await this.db.from("project_media").delete()
      .eq("project_id", projectId).eq("id", id).select(managementFields).maybeSingle();
    return readResult("delete project media", response);
  }

  async isPathReferenced(projectId: string, path: string, isCover: boolean) {
    const response = isCover
      ? await this.db.from("projects").select("id").eq("id", projectId).eq("cover_path", path).maybeSingle()
      : await this.db.from("project_media").select("id").eq("project_id", projectId)
        .eq("storage_path", path).limit(1).maybeSingle();
    return !!readResult("find Storage path reference", response);
  }

  async uploadObject(path: string, file: Blob) {
    return this.storage("upload media", async () =>
      this.getSigner().upload(path, file, { contentType: file.type, upsert: false }));
  }

  async signPath(path: string, expiresIn: number) {
    const result = await this.storage("sign media", () => this.getSigner().createSignedUrl(path, expiresIn));
    return result.signedUrl;
  }

  objectExists(path: string) {
    return this.storage("check media object", async () => {
      // The SDK returns false with a not-found error, but throws other Storage failures.
      const { data } = await this.getSigner().exists(path);
      return { data, error: null };
    });
  }

  async removeObject(path: string) {
    const removed = await this.storage("remove media", () => this.getSigner().remove([path]));
    if (removed.length) return;
    const exists = await this.objectExists(path);
    if (exists) throw new StorageRepositoryError("remove media");
  }

  async listObjectNames(prefix: string) {
    const names: string[] = [];
    const limit = 100;
    for (let offset = 0; ; offset += limit) {
      const items = await this.storage("list project objects", () => this.getSigner()
        .list(prefix, { limit, offset, sortBy: { column: "name", order: "asc" } }));
      names.push(...items.filter(item => item.id).map(item => item.name));
      if (items.length < limit) return names;
    }
  }

  private async storage<T>(operation: string, read: () => Promise<{ data: T | null; error: unknown }>) {
    try {
      const { data, error } = await read();
      if (!error && data !== null) return data;
    } catch {
      // Storage SDK and transport failures have the same service-facing error.
    }
    throw new StorageRepositoryError(operation);
  }
}

export type ManagedMediaRecord = NonNullable<Awaited<ReturnType<MediaRepository["findById"]>>>;

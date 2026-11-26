import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, PortfolioTables } from "@/lib/supabase/database";
import { readResult } from "./result";

const fields = "id,slug,title,description,technologies,cover_path,cover_alt,live_url,github_url,sort_order,published_at,category:project_categories(id,slug,name)";
const managementFields = "id,category_id,slug,title,description,technologies,cover_path,cover_alt,live_url,github_url,sort_order,published_at";
type ProjectTable = PortfolioTables["projects"];

export class ProjectRepository {
  constructor(private readonly db: SupabaseClient<Database>) {}

  async listManaged() {
    const pageSize = 100;
    const readPage = async (offset: number) => {
      const response = await this.db.from("projects").select(managementFields)
        .order("sort_order").order("id").range(offset, offset + pageSize - 1);
      return readResult("list managed project records", response) ?? [];
    };
    const rows = await readPage(0);
    for (let offset = pageSize; rows.length === offset; offset += pageSize) {
      const page = await readPage(offset);
      rows.push(...page);
      if (page.length < pageSize) break;
    }
    return rows;
  }

  async listPublished(categoryId?: string) {
    const pageSize = 100;
    const projects: ProjectRecord[] = [];
    for (let offset = 0; ; offset += pageSize) {
      const query = this.db.from("projects").select(fields).not("published_at", "is", null);
      if (categoryId) query.eq("category_id", categoryId);
      const response = await query.order("sort_order").order("id").range(offset, offset + pageSize - 1);
      const page = readResult("list published projects", response) ?? [];
      projects.push(...page);
      if (page.length < pageSize) return projects;
    }
  }

  async findPublishedBySlug(slug: string) {
    const response = await this.db.from("projects").select(fields)
      .not("published_at", "is", null).eq("slug", slug).maybeSingle();
    return readResult("find published project", response);
  }

  async listPublishedVisuals(slugs: readonly string[]) {
    if (!slugs.length) return [];
    const response = await this.db.from("projects").select("slug,live_url")
      .in("slug", slugs).not("published_at", "is", null);
    return readResult("read existing project visuals", response) ?? [];
  }

  async findById(id: string) {
    const response = await this.db.from("projects").select(managementFields).eq("id", id).maybeSingle();
    return readResult("find project by ID", response);
  }

  async slugExists(slug: string, exceptId?: string) {
    const query = this.db.from("projects").select("id").eq("slug", slug);
    if (exceptId) query.neq("id", exceptId);
    return !!readResult("check project slug", await query.limit(1).maybeSingle());
  }

  async create(values: ProjectTable["Insert"]) {
    const response = await this.db.from("projects").insert(values).select(managementFields).single();
    return readResult("create project", response);
  }

  async update(id: string, values: ProjectTable["Update"]) {
    const response = await this.db.from("projects").update(values).eq("id", id)
      .select(managementFields).maybeSingle();
    return readResult("update project", response);
  }

  async delete(id: string) {
    const response = await this.db.from("projects").delete().eq("id", id)
      .select(managementFields).maybeSingle();
    return readResult("delete project", response);
  }

  async setPublication(
    id: string,
    publishedAt: string | null,
    expected: { published_at: string | null; cover_path: string | null; cover_alt: string | null },
  ) {
    const query = this.db.from("projects").update({ published_at: publishedAt }).eq("id", id);
    for (const column of ["published_at", "cover_path", "cover_alt"] as const) {
      const value = expected[column];
      if (value === null) query.is(column, null);
      else query.eq(column, value);
    }
    const response = await query.select(managementFields).maybeSingle();
    return readResult("change project publication", response);
  }

  async setCover(id: string, path: string | null, alt: string | null, previousPath: string | null) {
    const query = this.db.from("projects").update({ cover_path: path, cover_alt: alt }).eq("id", id);
    if (previousPath === null) query.is("cover_path", null);
    else query.eq("cover_path", previousPath);
    if (path === null) query.is("published_at", null);
    const response = await query.select(managementFields).maybeSingle();
    return readResult("change project cover", response);
  }
}

export type ProjectRecord = NonNullable<Awaited<ReturnType<ProjectRepository["findPublishedBySlug"]>>>;
export type ManagedProjectRecord = NonNullable<Awaited<ReturnType<ProjectRepository["findById"]>>>;

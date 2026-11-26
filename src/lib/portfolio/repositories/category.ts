import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, PortfolioTables } from "@/lib/supabase/database";
import { readResult } from "./result";

const fields = "id,slug,name";
type CategoryTable = PortfolioTables["project_categories"];

export class CategoryRepository {
  constructor(private readonly db: SupabaseClient<Database>) {}

  async listManaged() {
    const pageSize = 100;
    const readPage = async (offset: number) => {
      const response = await this.db.from("project_categories").select(fields)
        .order("name").order("id").range(offset, offset + pageSize - 1);
      return readResult("list managed category records", response) ?? [];
    };
    const rows = await readPage(0);
    for (let offset = pageSize; rows.length === offset; offset += pageSize) {
      const page = await readPage(offset);
      rows.push(...page);
      if (page.length < pageSize) break;
    }
    return rows;
  }

  async listWithPublishedProjects() {
    const response = await this.db.from("project_categories")
      .select("id,slug,name,projects!inner(id)").not("projects.published_at", "is", null)
      .order("name").order("id");
    return readResult("list public categories", response) ?? [];
  }

  async findBySlug(slug: string) {
    const response = await this.db.from("project_categories").select("id,slug,name,projects!inner(id)")
      .not("projects.published_at", "is", null).eq("slug", slug).maybeSingle();
    return readResult("find public category", response);
  }

  async findById(id: string) {
    const response = await this.db.from("project_categories").select(fields).eq("id", id).maybeSingle();
    return readResult("find category by ID", response);
  }

  async slugExists(slug: string, exceptId?: string) {
    const query = this.db.from("project_categories").select("id").eq("slug", slug);
    if (exceptId) query.neq("id", exceptId);
    return !!readResult("check category slug", await query.limit(1).maybeSingle());
  }

  async nameExists(name: string, exceptId?: string) {
    // Use an escaped, anchored regex so punctuation in a name cannot act as a wildcard.
    const pattern = "^" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$";
    const query = this.db.from("project_categories").select("id").filter("name", "imatch", pattern);
    if (exceptId) query.neq("id", exceptId);
    return !!readResult("check category name", await query.limit(1).maybeSingle());
  }

  async hasProjects(id: string) {
    const response = await this.db.from("projects").select("id").eq("category_id", id).limit(1).maybeSingle();
    return !!readResult("check category relationships", response);
  }

  async create(values: CategoryTable["Insert"]) {
    const response = await this.db.from("project_categories").insert(values).select(fields).single();
    return readResult("create category", response);
  }

  async update(id: string, values: CategoryTable["Update"]) {
    const response = await this.db.from("project_categories").update(values).eq("id", id).select(fields).maybeSingle();
    return readResult("update category", response);
  }

  async delete(id: string) {
    const response = await this.db.from("project_categories").delete().eq("id", id).select("id").maybeSingle();
    return readResult("delete category", response);
  }
}

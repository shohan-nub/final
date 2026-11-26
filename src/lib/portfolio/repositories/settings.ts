import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, PortfolioTables } from "@/lib/supabase/database";
import { readResult } from "./result";

export const settingsFields = "primary_color,secondary_color,background_color,text_color,accent_color,muted_text_color,surface_color,public_email";
export type SettingsRecord = Omit<PortfolioTables["site_settings"]["Row"], "id" | "updated_at" | "theme_design" | "process_colors" | "visual_overrides">;
export type SettingsUpdate = PortfolioTables["site_settings"]["Update"];

export interface SettingsStore {
  getSingleton(): Promise<SettingsRecord | null>;
  updateSingleton(values: SettingsUpdate): Promise<SettingsRecord | null>;
}

export class SettingsRepository {
  constructor(private readonly db: SupabaseClient<Database> | SettingsStore) {}

  async getSingleton(): Promise<SettingsRecord | null> {
    if (!("from" in this.db)) return this.db.getSingleton();
    const response = await this.db.from("site_settings").select(settingsFields).eq("id", 1).maybeSingle();
    return readResult("read site settings", response);
  }

  async getAppearance() {
    if (!("from" in this.db)) return null;
    const response = await this.db.from("site_settings")
      .select("primary_color,secondary_color,background_color,text_color,accent_color,muted_text_color,surface_color,public_email,theme_design,process_colors").eq("id", 1).maybeSingle();
    if (response.error?.code === "42703") return null;
    return readResult("read appearance", response);
  }

  async updateSingleton(values: SettingsUpdate): Promise<SettingsRecord | null> {
    if (!("from" in this.db)) return this.db.updateSingleton(values);
    const response = await this.db.from("site_settings").update(values).eq("id", 1).select(settingsFields).maybeSingle();
    return readResult("update site settings", response);
  }
}

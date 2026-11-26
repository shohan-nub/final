export type Json = string | number | boolean | null | Json[] | { [key: string]: Json | undefined };

type Timestamps = { created_at: string; updated_at: string };

type CategoryRow = Timestamps & { id: string; slug: string; name: string };

type ProjectRow = Timestamps & {
  id: string;
  category_id: string | null;
  slug: string;
  title: string;
  description: string | null;
  technologies: string[];
  cover_path: string | null;
  cover_alt: string | null;
  live_url: string | null;
  github_url: string | null;
  sort_order: number;
  published_at: string | null;
};

type MediaRow = Timestamps & {
  id: string;
  project_id: string;
  kind: string;
  storage_path: string | null;
  external_url: string | null;
  alt_text: string | null;
  caption: string | null;
  sort_order: number;
};

type SettingsRow = {
  id: number;
  primary_color: string;
  secondary_color: string;
  background_color: string;
  text_color: string;
  accent_color: string;
  muted_text_color: string;
  surface_color: string;
  public_email: string | null;
  theme_design: "modern" | "og";
  process_colors: Json;
  visual_overrides: Json;
  updated_at: string;
};

type ForeignKey<Name extends string, Column extends string, Relation extends string> = {
  foreignKeyName: Name;
  columns: [Column];
  isOneToOne: false;
  referencedRelation: Relation;
  referencedColumns: ["id"];
};

type Table<Row, Insert, Update, Relationships extends unknown[] = []> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: Relationships;
};

type CategoryValues = Pick<CategoryRow, "name" | "slug">;
type ProjectValues = Omit<ProjectRow, keyof Timestamps | "id">;
type ProjectInsert = Pick<ProjectValues, "slug" | "title"> & Partial<ProjectValues>;
type MediaValues = Omit<MediaRow, keyof Timestamps | "id">;
type MediaInsert = Pick<MediaValues, "project_id" | "kind"> & Partial<MediaValues> & { id?: string };

export type Database = {
  public: {
    Tables: {
      project_categories: Table<CategoryRow, CategoryValues, Partial<CategoryValues>>;
      projects: Table<ProjectRow, ProjectInsert, Partial<ProjectValues>, [
        ForeignKey<"projects_category_id_fkey", "category_id", "project_categories">,
      ]>;
      project_media: Table<MediaRow, MediaInsert, Partial<Pick<MediaValues, "alt_text" | "caption" | "sort_order">>, [
        ForeignKey<"project_media_project_id_fkey", "project_id", "projects">,
      ]>;
      site_settings: Table<SettingsRow, never, Partial<Omit<SettingsRow, "id" | "updated_at">>>;
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
  };
};

export type PortfolioTables = Database["public"]["Tables"];

import type { ProjectMedia, SiteSettings } from "./types";

export type ProjectInput = {
  slug: string;
  title: string;
  categoryId?: string | null;
  description?: string | null;
  technologies?: string[];
  liveUrl?: string | null;
  githubUrl?: string | null;
  sortOrder?: number;
};

export type ManagedProject = Required<ProjectInput> & {
  id: string;
  coverPath: string | null;
  coverAlt: string | null;
  publishedAt: string | null;
};

export type CategoryInput = { slug: string; name: string };
export type WebsiteColors = Omit<SiteSettings, "publicEmail">;

export type MediaMetadata = {
  altText?: string | null;
  caption?: string | null;
};

export type MediaUpload = MediaMetadata & { file: Blob; sortOrder?: number };

export type ManagedMedia = Omit<ProjectMedia, "url"> & {
  projectId: string;
  storagePath: string | null;
  externalUrl: string | null;
};

export type StorageCleanup =
  | { status: "complete" }
  | { status: "pending"; paths: string[]; rescanProject?: true; code: "STORAGE_FAILURE"; message: string };

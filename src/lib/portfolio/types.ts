export type ProjectCategory = { id: string; slug: string; name: string };

export type Project = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  displayLabel?: string | null;
  technologies: string[];
  category: ProjectCategory | null;
  cover: { altText: string | null; url: string | null } | null;
  liveUrl: string | null;
  githubUrl: string | null;
  sortOrder: number;
  publishedAt: string;
};

export type ProjectMedia = {
  id: string;
  kind: "image" | "video";
  altText: string | null;
  caption: string | null;
  sortOrder: number;
  url: string | null;
};

export type ProjectDetails = Project & { media: ProjectMedia[] };

export type SiteSettings = {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  textColor: string;
  accentColor: string;
  mutedTextColor: string;
  surfaceColor: string;
  publicEmail: string | null;
};

export type ApiErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "DATA_UNAVAILABLE" | "INTERNAL_ERROR";
export type ApiResponse<T> =
  | { success: true; data: T }
  | { success: false; error: { code: ApiErrorCode; message: string } };

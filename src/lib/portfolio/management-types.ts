import type { SiteSettings } from "./types";

// Retain the shared public color type without the removed management model.
export type WebsiteColors = Omit<SiteSettings, "publicEmail">;

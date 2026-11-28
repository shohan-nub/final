import type { MetadataRoute } from "next";
import { canonicalUrl, contentUpdated, indexableRoutes, isVercelPreview } from "./site-metadata";

// Every public page. Supabase has no published project pages yet; when it does,
// add them here from the projects service.
export default function sitemap(): MetadataRoute.Sitemap {
  if (isVercelPreview) return [];

  return indexableRoutes.map(path => ({
    url: canonicalUrl(path),
    lastModified: contentUpdated,
    changeFrequency: path === "/" ? "weekly" : path === "/privacy-policy" || path === "/terms" ? "yearly" : "monthly",
    priority: path === "/" ? 1 : path.startsWith("/services") ? .9 : path === "/privacy-policy" || path === "/terms" ? .3 : .7,
  }));
}

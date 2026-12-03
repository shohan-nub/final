import type { MetadataRoute } from "next";
import { isVercelPreview, siteOrigin } from "./site-metadata";

// Private areas: the Admin Panel, its sign-in page, any dashboard and the APIs.
const privatePaths = ["/admin", "/admin/", "/admin-login", "/login", "/dashboard", "/api/"];
// AI search and answer engines are welcome to read and cite the public site.
const aiCrawlers = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-Web", "PerplexityBot", "Google-Extended", "Applebot-Extended"];

export default function robots(): MetadataRoute.Robots {
  if (isVercelPreview) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: privatePaths, other: { "Content-Signal": "search=yes, ai-train=no" } },
      ...aiCrawlers.map(userAgent => ({ userAgent, allow: "/", disallow: privatePaths })),
    ],
    sitemap: new URL("/sitemap.xml", siteOrigin).href,
    host: siteOrigin,
  };
}

// The public origin used for canonical URLs, metadataBase, sitemap, robots and JSON-LD.
// Set NEXT_PUBLIC_SITE_URL (e.g. https://your-verified-domain.example); anything that is not a
// plain https origin falls back to the production domain.
export const productionOrigin = "https://angular-lavenderblush-chicken-20.hostingersite.com";

function readOrigin(value) {
  try {
    const url = new URL(String(value ?? "").trim());
    return url.protocol === "https:" && !url.username && !url.password ? url.origin : null;
  } catch {
    return null;
  }
}

export const siteOrigin = readOrigin(process.env.NEXT_PUBLIC_SITE_URL) ?? productionOrigin;

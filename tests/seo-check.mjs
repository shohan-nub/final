// Crawls the running production build like a search engine (raw HTML, no JS) and checks
// metadata, structured data, robots/sitemap/llms files and internal links.
// Usage: TEST_BASE_URL=http://127.0.0.1:3240 node tests/seo-check.mjs [--json out.json]
import { writeFile } from "node:fs/promises";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const production = "https://sparklabltd.com";
const out = process.argv.includes("--json") ? process.argv[process.argv.indexOf("--json") + 1] : null;
const decode = s => s.replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

const meta = (html, attr, name) => {
  const tag = html.match(new RegExp(`<meta[^>]*${attr}="${name.replace(/[.:]/g, "\\$&")}"[^>]*>`, "i"))?.[0];
  return tag ? decode(tag.match(/content="([^"]*)"/i)?.[1] ?? "") : null;
};
const text = html => decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")).trim();

async function get(path, init) {
  const response = await fetch(base + path, { redirect: "manual", ...init });
  return { status: response.status, headers: response.headers, body: response.status < 300 ? await response.text() : "" };
}

function inspect(path, html, headers) {
  const head = html.slice(0, html.indexOf("</head>") + 7);
  const jsonLd = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => {
    try { return JSON.parse(m[1]); } catch (error) { return { invalid: error.message }; }
  });
  const nodes = jsonLd.flatMap(block => block["@graph"] ?? [block]);
  const h1 = [...html.matchAll(/<h1[\s>][\s\S]*?<\/h1>/gi)].map(m => text(m[0]));
  return {
    path,
    title: decode(head.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? ""),
    description: meta(head, "name", "description"),
    canonical: head.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? null,
    robots: meta(head, "name", "robots"),
    xRobots: headers.get("x-robots-tag"),
    lang: html.match(/<html[^>]*lang="([^"]+)"/)?.[1] ?? null,
    viewport: meta(head, "name", "viewport"),
    ogTitle: meta(head, "property", "og:title"), ogDescription: meta(head, "property", "og:description"),
    ogUrl: meta(head, "property", "og:url"), ogImage: meta(head, "property", "og:image"), ogType: meta(head, "property", "og:type"),
    twitterCard: meta(head, "name", "twitter:card"), twitterImage: meta(head, "name", "twitter:image"),
    icon: /<link rel="icon"/.test(head), appleIcon: /<link rel="apple-touch-icon"/.test(head), manifest: /<link rel="manifest"/.test(head),
    h1, h2Count: (html.match(/<h2[\s>]/gi) ?? []).length,
    jsonLdTypes: nodes.map(n => n["@type"] ?? (n.invalid ? "INVALID" : "?")),
    jsonLdInvalid: jsonLd.filter(b => b.invalid).length,
    jsonLd: nodes,
    vercelApp: (html.match(/vercel\.app/g) ?? []).length,
    localhost: (html.match(/localhost|127\.0\.0\.1/g) ?? []).length,
    mainText: text(html.match(/<main[\s\S]*<\/main>/)?.[0] ?? "").length,
    visibleText: text(html.replace(/<head[\s\S]*?<\/head>/, "")),
    links: [...new Set([...html.matchAll(/<a[^>]+href="([^"#?]*)(?:[?#][^"]*)?"/g)].map(m => m[1]).filter(h => h.startsWith("/") && !h.startsWith("//")))],
    imagesMissingAlt: [...html.matchAll(/<img(?![^>]*\balt=)[^>]*>/g)].length,
  };
}

const problems = [];
const flag = (path, issue) => problems.push(`${path}: ${issue}`);

// robots / sitemap / llms
const robots = await get("/robots.txt");
const sitemap = await get("/sitemap.xml");
const llms = await get("/llms.txt");
const llmsFull = await get("/llms-full.txt");
const sitemapUrls = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
for (const [name, file] of [["/robots.txt", robots], ["/sitemap.xml", sitemap], ["/llms.txt", llms], ["/llms-full.txt", llmsFull]]) {
  if (file.status !== 200) flag(name, `status ${file.status}`);
  if (/vercel\.app/.test(file.body)) flag(name, "mentions vercel.app");
}
if (!/Sitemap: https:\/\/sparklabltd\.com\/sitemap\.xml/.test(robots.body)) flag("/robots.txt", "no sparklabltd.com sitemap reference");
for (const path of ["/admin", "/admin-login", "/api/"]) if (!robots.body.includes(`Disallow: ${path}`)) flag("/robots.txt", `does not disallow ${path}`);
for (const bot of ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-Web", "PerplexityBot", "Google-Extended", "Applebot-Extended"]) {
  if (!robots.body.includes(`User-Agent: ${bot}`)) flag("/robots.txt", `no explicit rule for ${bot}`);
}
for (const url of sitemapUrls) if (!url.startsWith(production + "/") && url !== production) flag("/sitemap.xml", `non-production URL ${url}`);
if (!/<lastmod>/.test(sitemap.body)) flag("/sitemap.xml", "no lastModified");

// Pages: sitemap URLs plus every internal link we discover from them.
const pages = new Map();
const queue = sitemapUrls.map(url => new URL(url).pathname);
if (!queue.includes("/")) queue.unshift("/");
const statuses = new Map();
while (queue.length) {
  const path = queue.shift();
  if (pages.has(path) || statuses.has(path)) continue;
  const response = await get(path);
  statuses.set(path, response.status);
  if (response.status !== 200) { flag(path, `status ${response.status}`); continue; }
  const page = inspect(path, response.body, response.headers);
  pages.set(path, page);
  for (const link of page.links) if (!statuses.has(link) && !pages.has(link) && !/\.(png|jpe?g|webp|svg|mp4|ico|txt|xml)$/i.test(link)) queue.push(link);
}

const titles = new Map(), descriptions = new Map();
for (const page of pages.values()) {
  const { path } = page;
  const inSitemap = sitemapUrls.some(url => new URL(url).pathname === path);
  if (!page.title) flag(path, "no <title>");
  if (!page.description) flag(path, "no meta description");
  else if (page.description.length < 70 || page.description.length > 170) flag(path, `description length ${page.description.length}`);
  if (page.title.length > 65) flag(path, `title length ${page.title.length}`);
  const expected = path === "/" ? production : production + path;
  if (page.canonical !== expected) flag(path, `canonical ${page.canonical}`);
  if (page.lang !== "en") flag(path, `lang ${page.lang}`);
  if (!page.viewport) flag(path, "no viewport");
  for (const key of ["ogTitle", "ogDescription", "ogUrl", "ogImage", "twitterCard", "twitterImage"]) if (!page[key]) flag(path, `missing ${key}`);
  if (page.ogImage && !page.ogImage.startsWith(production)) flag(path, `og:image ${page.ogImage}`);
  if (!page.icon || !page.appleIcon || !page.manifest) flag(path, "missing icon/apple-touch-icon/manifest");
  if (page.h1.length !== 1) flag(path, `${page.h1.length} <h1>`);
  if (page.jsonLdInvalid) flag(path, "invalid JSON-LD");
  if (page.jsonLdTypes.length === 0) flag(path, "no JSON-LD");
  const ids = page.jsonLd.map(n => n["@id"]).filter(Boolean);
  if (new Set(ids).size !== ids.length) flag(path, "duplicate JSON-LD @id");
  if (path !== "/" && !page.jsonLdTypes.includes("BreadcrumbList")) flag(path, "no BreadcrumbList");
  // Required properties per type, absolute https URLs, and FAQ text that matches the visible page.
  const required = {
    ProfessionalService: ["name", "url", "logo", "description", "address"], WebSite: ["name", "url"], Person: ["name"],
    Service: ["name", "description", "provider"], FAQPage: ["mainEntity"], BreadcrumbList: ["itemListElement"],
    CollectionPage: ["name", "url"], ContactPage: ["url"],
  };
  for (const node of page.jsonLd) {
    const type = node["@type"];
    if (!required[type]) { flag(path, `unexpected JSON-LD type ${type}`); continue; }
    for (const key of required[type]) if (node[key] == null || node[key] === "") flag(path, `${type} missing ${key}`);
    for (const url of JSON.stringify(node).match(/"(?:url|item|logo|image|@id)":"([^"]+)"/g) ?? []) {
      const value = url.split("\":\"")[1].slice(0, -1);
      if (!value.startsWith(production)) flag(path, `${type} URL not on ${production}: ${value}`);
    }
    if (type === "FAQPage") for (const q of node.mainEntity) {
      if (q["@type"] !== "Question" || !q.name || q.acceptedAnswer?.["@type"] !== "Answer" || !q.acceptedAnswer.text) flag(path, "malformed FAQ entry");
      else if (!page.visibleText.includes(q.name) || !page.visibleText.includes(q.acceptedAnswer.text)) flag(path, `FAQ text not visible: ${q.name}`);
    }
    if (type === "BreadcrumbList") node.itemListElement.forEach((item, i) => { if (item.position !== i + 1 || !item.name || !item.item) flag(path, "malformed breadcrumb"); });
  }
  if (page.vercelApp) flag(path, "mentions vercel.app");
  if (page.localhost) flag(path, "mentions localhost");
  if (page.imagesMissingAlt) flag(path, `${page.imagesMissingAlt} <img> without alt`);
  if (inSitemap && (/noindex/i.test(page.robots ?? "") || /noindex/i.test(page.xRobots ?? ""))) flag(path, "in sitemap but noindex");
  if (!inSitemap && !/noindex/i.test(page.robots ?? "")) flag(path, "indexable page missing from sitemap");
  titles.set(page.title, [...(titles.get(page.title) ?? []), path]);
  descriptions.set(page.description, [...(descriptions.get(page.description) ?? []), path]);
}
for (const [value, paths] of [...titles, ...descriptions]) if (paths.length > 1) flag(paths.join(", "), `duplicate title/description "${String(value).slice(0, 50)}"`);

// Private routes must not be indexable.
for (const path of ["/admin", "/admin/appearance", "/admin-login"]) {
  const response = await get(path);
  const html = response.body;
  const noindex = /noindex/i.test(meta(html, "name", "robots") ?? "") || /noindex/i.test(response.headers.get("x-robots-tag") ?? "");
  if (response.status === 200 && !noindex) flag(path, "private route is indexable");
  statuses.set(path, response.status);
}
const missing = await get("/this-page-does-not-exist");
if (missing.status !== 404) flag("/404", `unknown URL returns ${missing.status}`);

// Security headers on the homepage.
const home = await fetch(base + "/");
for (const header of ["x-content-type-options", "referrer-policy", "permissions-policy"]) if (!home.headers.get(header)) flag("headers", `missing ${header}`);
if (!home.headers.get("x-frame-options") && !/frame-ancestors/.test(home.headers.get("content-security-policy") ?? "")) flag("headers", "no clickjacking protection");

const summary = {
  base, sitemapUrls, robots: robots.body, statuses: Object.fromEntries(statuses),
  pages: [...pages.values()].map(({ links, visibleText, ...page }) => ({ ...page, internalLinks: links.length, visibleChars: visibleText.length })),
  problems,
};
if (out) await writeFile(out, JSON.stringify(summary, null, 2));
for (const page of summary.pages) console.log(`${String(statuses.get(page.path)).padEnd(4)} ${page.path.padEnd(34)} h1=${page.h1.length} jsonld=[${page.jsonLdTypes.join(",")}] "${page.title}"`);
console.log(`\n${sitemapUrls.length} sitemap URLs, ${pages.size} pages crawled, ${problems.length} problems`);
for (const problem of problems) console.log("  - " + problem);
process.exitCode = problems.length ? 1 : 0;

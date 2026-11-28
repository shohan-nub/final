// Click depth from the homepage using only real <a href> links in the raw HTML (no JavaScript).
// Fails if a key page is not reachable within 2 clicks.
// Usage: node tests/link-depth-check.mjs
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const required = ["/about", "/faq", "/portfolio", "/contact", "/services", "/services/ai-automation", "/services/web-development", "/services/mobile-apps", "/services/custom-software", "/privacy-policy", "/terms", "/approach"];
const links = async path => {
  const html = await (await fetch(base + path)).text();
  return [...new Set([...html.matchAll(/<a\b[^>]*\bhref="([^"#?]*)/g)].map(m => m[1]).filter(h => h.startsWith("/") && !h.startsWith("//") && !h.startsWith("/api/")).map(h => h.replace(/\/$/, "") || "/"))];
};
const depth = new Map([["/", 0]]);
let frontier = ["/"];
for (let d = 1; d <= 2; d++) {
  const next = [];
  for (const page of frontier) for (const href of await links(page)) if (!depth.has(href)) { depth.set(href, d); next.push(href); }
  frontier = next;
}
const home = await links("/");
console.log("homepage <a> links:", home.join(" "));
let failed = 0;
for (const page of required) { const d = depth.get(page); if (d === undefined) failed++; console.log(`${d === undefined ? "FAIL" : "PASS"} ${page.padEnd(28)} depth ${d ?? "> 2"}`); }
process.exitCode = failed ? 1 : 0;

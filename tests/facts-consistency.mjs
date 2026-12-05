// Cross-checks the verified facts (src/lib/site-config.ts) against what the running site
// serves: visible text (raw HTML, no JavaScript), JSON-LD, /llms.txt and /llms-full.txt.
// Also fails on forbidden strings (old prices, old founder wording, vercel.app, localhost …).
// Usage: TEST_BASE_URL=http://127.0.0.1:3240 node tests/facts-consistency.mjs
import { contact, location, officeAddress, serviceFacts, site, formatUsd } from "../src/lib/site-config.ts";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const pages = ["/", "/about", "/services", "/services/ai-automation", "/services/web-development", "/services/mobile-apps", "/services/custom-software", "/approach", "/portfolio", "/faq", "/contact", "/privacy-policy", "/terms"];
const get = async path => { const res = await fetch(base + path); if (!res.ok) throw new Error(`${path} ${res.status}`); return res.text(); };
const decode = s => s.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ");
const visible = html => decode(html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
const jsonLd = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));

const html = Object.fromEntries(await Promise.all(pages.map(async p => [p, await get(p)])));
const text = Object.fromEntries(pages.map(p => [p, visible(html[p])]));
const ld = Object.fromEntries(pages.map(p => [p, JSON.stringify(jsonLd(html[p]))]));
const llms = await get("/llms.txt");
const llmsFull = await get("/llms-full.txt");
const allText = Object.values(text).join(" ");
const allLd = Object.values(ld).join(" ");

const rows = [];
const check = (fact, value, sources) => {
  const where = Object.entries(sources).map(([name, body]) => `${name}:${body.includes(value) ? "yes" : "NO"}`);
  rows.push({ fact, value: value.length > 48 ? value.slice(0, 45) + "…" : value, result: where.every(w => w.endsWith("yes")) ? "PASS" : "FAIL", where: where.join(" ") });
};
const everywhere = { visible: allText, jsonld: allLd, "llms.txt": llms, "llms-full": llmsFull };

check("Founder name", site.founder.name, everywhere);
check("Founder title", `${site.founder.name} (${site.founder.jobTitle})`, { "llms.txt": llms, "llms-full": llmsFull });
check("Founded", String(site.foundingYear), everywhere);
check("Office street", location.office.streetAddress, everywhere);
check("Office city", location.office.addressLocality, everywhere);
check("Team location", "remotely from Dhaka", { visible: allText, "llms.txt": llms, "llms-full": llmsFull });
check("Bangladesh-based", "Bangladesh-based", everywhere);
check("Delivery", "2–3 weeks", { visible: allText, "llms.txt": llms, "llms-full": llmsFull });
check("Email", contact.email, everywhere);
for (const service of Object.values(serviceFacts)) {
  check(`Price ${service.slug}`, formatUsd(service.from), { visible: allText, "llms.txt": llms, "llms-full": llmsFull });
  check(`JSON-LD lowPrice ${service.slug}`, `"lowPrice":${service.from}`, { jsonld: allLd });
  for (const tech of service.stack) check(`Stack ${service.slug}: ${tech}`, tech, { visible: allText, "llms-full": llmsFull });
}
check("Custom software upper bound", formatUsd(serviceFacts["custom-software"].upTo), { visible: allText, "llms.txt": llms, "llms-full": llmsFull });
check("JSON-LD highPrice", `"highPrice":${serviceFacts["custom-software"].upTo}`, { jsonld: allLd });
check("Office address string", officeAddress, { visible: allText, "llms-full": llmsFull });

// Forbidden strings anywhere in served output.
const served = { pages: Object.values(html).join(" "), llms: llms + llmsFull, robots: await get("/robots.txt"), sitemap: await get("/sitemap.xml"),
  // Public JSON APIs the browser can call (the raw HTML above already includes the RSC payload).
  api: (await Promise.all(["/api/site-visuals", "/api/projects", "/api/categories", "/api/settings"].map(async path => {
    const response = await fetch(base + path);
    const body = await response.text();
    const unavailable = path === "/api/categories";
    if (response.status !== (unavailable ? 503 : 200)) throw new Error(`${path}: unexpected compatibility status ${response.status}`);
    if (unavailable && JSON.parse(body).error?.code !== "DATA_UNAVAILABLE") throw new Error(`${path}: missing explicit unavailable contract`);
    return body;
  }))).join(" ") };
const forbidden = ["vercel.app", "localhost", "127.0.0.1", "Dhaka-based", "based in Dhaka", "Fazle", "Shohan", "lorem", "$30,000", "$32,000", "$2,000–$", "$2,500–$", "$4,000–$", "$5,000–$", "under $2,000", "Typical project range", "aggregateRating", "\"Review\""];
for (const term of forbidden) {
  const hits = Object.entries(served).filter(([, body]) => body.toLowerCase().includes(term.toLowerCase())).map(([name]) => name);
  rows.push({ fact: "absent", value: term, result: hits.length ? "FAIL" : "PASS", where: hits.join(",") || "-" });
}
// Client work is confidential: no client/project name anywhere in served output (full raw HTML of
// every page incl. alt/aria/attributes/image URLs, JSON-LD, llms, robots, sitemap, OG image route).
const names = ["ILUF", "Huse", "Soltek", "Nexr", "Sentra", "Rivora", "Sleep ?Plugg", "AirFi", "Solbex", "Payland", "QuantumCore", "Soltex", "Khadi"];
const everything = Object.entries({ ...html, ...served });
for (const name of [...names, "Echo"]) {
  const re = new RegExp(`\\b${name}\\b`, name === "Echo" ? "" : "i");
  const hits = everything.filter(([, body]) => re.test(body)).map(([where]) => where);
  rows.push({ fact: "confidential name absent", value: name.replace(" ?", " "), result: hits.length ? "FAIL" : "PASS", where: hits.join(",") || "-" });
}
// "Dhaka" may only appear as the team's (remote) location, the timezone or the footer globe city.
const dhaka = [...allText.matchAll(/.{0,40}Dhaka.{0,30}/g)].map(m => m[0].trim());
const badDhaka = dhaka.filter(s => !/remotely from Dhaka|Asia\/Dhaka|Remote, Dhaka|from Dhaka/.test(s));
rows.push({ fact: "Dhaka only as team location", value: `${dhaka.length} mentions`, result: badDhaka.length ? "FAIL" : "PASS", where: badDhaka.join(" | ") || "-" });

console.table(rows);
const failed = rows.filter(r => r.result !== "PASS");
console.log(`${rows.length - failed.length}/${rows.length} checks passed`);
if (failed.length) process.exitCode = 1;

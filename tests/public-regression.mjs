import assert from "node:assert/strict";
import mysql from "mysql2/promise";
import { getDatabaseConfig } from "../src/db/config.ts";
import { mkdir, writeFile } from "node:fs/promises";
import { siteOrigin } from "../src/app/site-origin.mjs";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3250";
const dir = "test-artifacts/backend-removal";
await mkdir(dir, { recursive: true });
const pages = ["/", "/about", "/services", "/services/ai-automation", "/services/web-development", "/services/mobile-apps", "/services/custom-software", "/approach", "/portfolio", "/faq", "/contact", "/privacy-policy", "/terms"];
const results = [];
async function check(name, run) {
  try { const evidence = await run(); results.push({ name, passed: true, evidence }); console.log("PASS", name); }
  catch (error) { results.push({ name, passed: false, error: error.message }); console.log("FAIL", name, error.message); }
}
async function get(path, options) { return fetch(base + path, { ...options, signal: AbortSignal.timeout(30000) }); }
for (const path of pages) await check("public page " + path, async () => {
  const response = await get(path); assert.equal(response.status, 200);
  const html = await response.text(); assert.match(html, /<main[\s>]/); assert.match(html, /<h1[\s>]/);
  assert.ok(html.includes('rel="canonical" href="' + (path === "/" ? siteOrigin : siteOrigin + path) + '"'));
  for (const name of ["og:title", "og:url", "twitter:card"]) assert.ok(html.includes(name));
  const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
  assert.ok(ld.length); assert.ok(!html.includes("supabase.co"));
  return { status: response.status, structuredDataBlocks: ld.length };
});
for (const path of ["/robots.txt", "/sitemap.xml", "/llms.txt", "/llms-full.txt", "/index.md", "/.well-known/mcp/server-card.json", "/opengraph-image", "/twitter-image"]) await check("discovery " + path, async () => { const r = await get(path); assert.equal(r.status, 200); await r.arrayBuffer(); });
await check("homepage Markdown quality and discovery headers", async () => {
  const r = await get("/", { headers: { Accept: "text/markdown" } });assert.match(r.headers.get("content-type"), /text\/markdown/);assert.equal(await r.text(), await (await get("/index.md")).text());
  assert.match(r.headers.get("vary"), /Accept/);assert.match(r.headers.get("link"), /index\.md/);assert.match(r.headers.get("cache-control"), /no-store/);
  assert.match((await get("/", { headers: { Accept: "text/markdown;q=0, text/html" } })).headers.get("content-type"), /text\/html/);
});
for (const file of ["card5.mp4", "creative-loop.mp4"]) await check("local video byte ranges " + file, async () => {
  const r = await get("/" + file, { headers: { Range: "bytes=0-1023" } });assert.equal(r.status, 206);assert.match(r.headers.get("content-type"), /video\/mp4/);assert.match(r.headers.get("content-range"), /^bytes 0-1023\/\d+$/);assert.equal((await r.arrayBuffer()).byteLength, 1024);
});
await check("MySQL public catalog, media compatibility and protected admin boundaries", async () => {
  for (const path of ["/api/settings", "/api/site-visuals"]) { const r = await get(path);assert.equal(r.status, 200);assert.equal((await r.json()).success, true); }
  const catalog = await get("/api/projects"); assert.equal(catalog.status, 200);
  const entries = (await catalog.json()).data;
  let connection, expected;
  try { connection = await mysql.createConnection(getDatabaseConfig()); const [rows] = await connection.query("SELECT p.public_key AS id FROM projects p INNER JOIN media_assets m ON p.cover_media_id=m.id WHERE p.is_published=true AND m.visibility='public' AND m.status='ready' AND m.kind='image' ORDER BY p.sort_order,p.id"); expected = rows.map(row => row.id); }
  catch { throw Error("Read-only published-project verification unavailable."); } finally { await connection?.end().catch(() => {}); }
  assert.deepEqual(entries.map(p => p.id), expected); assert.ok(entries.every(p => p.category === null && p.cover?.url));
  if (entries.length) { const detail = await get("/api/projects/" + entries[0].slug); assert.equal(detail.status, 200); assert.equal((await detail.json()).data.slug, entries[0].slug); }
  assert.equal((await get("/api/projects/unknown")).status, 404);
  assert.equal((await get("/api/categories")).status, 503);
  for (const path of ["/api/admin/projects", "/api/admin/media", "/api/admin/media-slots", "/api/admin/inquiries", "/api/admin/audit-logs", "/api/admin/auth/session"]) assert.equal((await get(path)).status, 401);
  assert.equal((await get("/api/projects?bad=1")).status, 400);
  assert.equal((await get("/admin-login")).status, 200);
  const admin = await get("/admin"); assert.ok((await admin.text()).includes("/admin-login"));
  for (const path of ["/api/admin/catalog", "/api/site-visuals/preview", "/api/site-visuals/file/work-01/original"]) assert.equal((await get(path)).status, 404);
});
await check("contact validation stays reachable without database credentials", async () => { const r = await get("/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });assert.equal(r.status, 400); });
const toolNames = ["get_business_info", "get_services", "get_portfolio_projects", "get_contact_info", "get_development_process"];
let rpcId = 1;
async function rpc(method, params) {
  const r = await get("/mcp", { method: "POST", headers: { "content-type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: rpcId++, method, params }) });
  assert.equal(r.status, 200); const json = await r.json();assert.ok(!json.error, JSON.stringify(json.error));return json.result;
}
await check("MCP initialize, exact five tools, all calls and input rejection", async () => {
  const init = await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "local-public-regression", version: "1.0" } });assert.ok(init.serverInfo);
  const list = await rpc("tools/list", {});assert.deepEqual(list.tools.map(t => t.name).sort(), [...toolNames].sort());
  for (const name of toolNames) {const result = await rpc("tools/call", { name, arguments: {} });assert.ok(!result.isError);assert.ok(result.content.length);JSON.parse(result.content[0].text);}
  const invalid = await rpc("tools/call", { name: toolNames[0], arguments: { unexpected: true } });assert.equal(invalid.isError, true);
  const cors = await get("/mcp", { method: "OPTIONS" });assert.equal(cors.status, 204);assert.equal(cors.headers.get("access-control-allow-origin"), "*");
  return { tools: toolNames };
});
await writeFile(dir + "/http-results.json", JSON.stringify({ base, results }, null, 2) + "\n");
if (results.some(r => !r.passed)) process.exitCode = 1;

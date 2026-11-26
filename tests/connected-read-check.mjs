import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3100";
const results = [];
async function check(name, run) {
  try { const details = await run(); results.push({ name, passed: true, details }); console.log("PASS", name); }
  catch (error) { results.push({ name, passed: false, error: error.message }); console.log("FAIL", name, error.message); }
}
const get = (url, options = {}) => fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
for (const path of ["/api/projects", "/api/categories", "/api/settings"]) {
  await check(`connected public ${path}`, async () => {
    const response = await get(base + path);
    const body = await response.json();
    assert.equal(response.status, 200, "Expected HTTP 200; actual HTTP " + response.status);
    assert.equal(body.success, true);
  });
}
await check("connected Supabase signup disabled", async () => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  assert.ok(url && key, "Supabase public configuration is required");
  const response = await get(new URL("/auth/v1/settings", url), { headers: { apikey: key } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).disable_signup, true, "Public signup remains enabled");
});
await check("connected portfolio-media bucket remains private", async () => {
  assert.ok(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY, "Server configuration is required");
  const response = await get(new URL("/storage/v1/bucket/portfolio-media", process.env.SUPABASE_URL), { headers: { apikey: process.env.SUPABASE_SECRET_KEY } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).public, false);
});
const response = await get(base + "/api/site-visuals");
assert.equal(response.status, 200);
const visuals = (await response.json()).data;
for (const [slot, file] of [["creative-showreel", "card5.mp4"], ["services-overview-loop", "creative-loop.mp4"]]) {
  await check(`${slot}: local and connected signed media responses`, async () => {
    const details = [];
    assert.ok(visuals[slot]?.url, "Connected signed video URL is missing");
    for (const url of [base + "/" + file, visuals[slot].url]) {
      const full = await get(url);
      assert.equal(full.status, 200);
      assert.ok(full.headers.get("content-type")?.startsWith("video/mp4"));
      await full.body?.cancel();
      const partial = await get(url, { headers: { Range: "bytes=0-1023" } });
      assert.equal(partial.status, 206);
      assert.match(partial.headers.get("content-range"), /^bytes 0-1023\/\d+$/);
      assert.ok(partial.headers.get("content-type")?.startsWith("video/mp4"));
      details.push({ full: full.status, range: partial.status, mime: partial.headers.get("content-type") });
      await partial.body?.cancel();
    }
    return details;
  });
}
await mkdir("test-artifacts", { recursive: true });
await writeFile("test-artifacts/connected-read-results.json", JSON.stringify({ scope: "Read-only connected checks; no SQL, writes, authentication changes or email delivery", results }, null, 2));
if (results.some(result => !result.passed)) process.exitCode = 1;

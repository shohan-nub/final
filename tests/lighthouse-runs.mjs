// Repeated local Lighthouse runs with medians. Requires a running production server.
// Usage: LH_PHASE=before node tests/lighthouse-runs.mjs
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const phase = process.env.LH_PHASE || "after";
const runs = Number(process.env.LH_RUNS || 5);
const paths = (process.env.LH_PATHS || "/").split(",");
const forms = (process.env.LH_FORMS || "mobile,desktop").split(",");
// LH_CATEGORIES=performance,seo,accessibility,best-practices adds those category scores.
const categories = (process.env.LH_CATEGORIES || "performance").split(",");
const dir = resolve("test-artifacts/lighthouse", phase);
await mkdir(dir, { recursive: true });
// LH_CHROME=path runs Lighthouse in another Chrome (e.g. installed Chrome stable instead of Playwright Chromium).
const chrome = process.env.LH_CHROME || chromium.executablePath();
const median = values => { const v = values.filter(x => typeof x === "number").sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
const ms = n => n == null ? null : Math.round(n);

const summary = {};
for (const path of paths) for (const form of forms) {
  const rows = [];
  for (let run = 1; run <= runs; run++) {
    const out = join(dir, `${form}${path.replace(/\W+/g, "-")}${run}.json`);
    const args = ["-y", "lighthouse@12.8.2", base + path, "--quiet", "--output=json", "--output-path=" + out,
      `--only-categories=${categories.join(",")}`, "--chrome-flags=--headless=new --no-first-run", ...(form === "desktop" ? ["--preset=desktop"] : [])];
    execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", args, { stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, CHROME_PATH: chrome } });
    const lhr = JSON.parse(await readFile(out, "utf8"));
    const a = lhr.audits;
    const num = id => a[id]?.numericValue;
    const row = {
      score: Math.round(lhr.categories.performance.score * 100),
      ...Object.fromEntries(categories.filter(c => c !== "performance").map(c => [c, Math.round(lhr.categories[c].score * 100)])),
      fcp: ms(num("first-contentful-paint")), lcp: ms(num("largest-contentful-paint")), tbt: ms(num("total-blocking-time")),
      cls: num("cumulative-layout-shift"), si: ms(num("speed-index")), tti: ms(num("interactive")),
      bootupMs: ms(num("bootup-time")), mainThreadMs: ms(num("mainthread-work-breakdown")),
      unusedJsKiB: Math.round((a["unused-javascript"]?.details?.overallSavingsBytes ?? 0) / 1024),
      renderBlockingMs: ms(a["render-blocking-insight"]?.metricSavings?.FCP ?? a["render-blocking-resources"]?.numericValue ?? 0),
      totalKiB: Math.round((num("total-byte-weight") ?? 0) / 1024),
      jsKiB: Math.round((a["resource-summary"]?.details?.items?.find(i => i.resourceType === "script")?.transferSize ?? 0) / 1024),
      lcpElement: a["largest-contentful-paint-element"]?.details?.items?.[0]?.items?.[0]?.node?.snippet?.slice(0, 120),
    };
    rows.push(row);
    console.log(phase, form, path, "run", run, JSON.stringify(row));
  }
  const key = form + " " + path;
  summary[key] = Object.fromEntries(Object.keys(rows[0]).map(k => [k, typeof rows[0][k] === "number" ? median(rows.map(r => r[k])) : rows[0][k]]));
}
await writeFile(join(dir, "summary.json"), JSON.stringify(summary, null, 2));
console.table(Object.fromEntries(Object.entries(summary).map(([k, v]) => [k, { ...v, lcpElement: undefined }])));
void execFileSync;

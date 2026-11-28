// A/B screening of CSS variants on an emulated phone (375x812, 4x CPU, cold browser per run).
// Each variant's CSS is injected before first paint. Variants are interleaved run by run so
// background load affects them equally. Reports medians of: load TBT (sum of task time over
// 50 ms after FCP, first 8 s), total long-task time, FCP, and (with AB_SCROLL=1) the share of
// slow frames (> 50 ms) and long-task time during a full-page wheel scroll.
// Usage: AB_RUNS=5 node tests/gpu-ab.mjs variants.json [/path]
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const [variantFile, path = "/"] = process.argv.slice(2);
const variants = JSON.parse(await readFile(variantFile, "utf8"));
const runs = Number(process.env.AB_RUNS || 5);
const median = v => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

async function measure(css) {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    await page.addInitScript(css => {
      window.__long = []; window.__fcp = 0;
      new PerformanceObserver(l => l.getEntries().forEach(e => window.__long.push([e.startTime, e.duration]))).observe({ type: "longtask", buffered: true });
      new PerformanceObserver(l => l.getEntries().forEach(e => { if (e.name === "first-contentful-paint") window.__fcp = e.startTime; })).observe({ type: "paint", buffered: true });
      if (!css) return;
      const add = () => { const s = document.createElement("style"); s.textContent = css; (document.head || document.documentElement).append(s); };
      if (document.documentElement) add(); else document.addEventListener("readystatechange", add, { once: true });
    }, css || "");
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.goto(base + path, { waitUntil: "load" });
    await page.waitForTimeout(8000);
    const load = await page.evaluate(() => ({ long: window.__long, fcp: window.__fcp }));
    const after = load.long.filter(([start]) => start >= load.fcp && start < 8000);
    const result = {
      tbt: Math.round(after.reduce((a, [, d]) => a + Math.max(0, d - 50), 0)),
      longMs: Math.round(load.long.reduce((a, [, d]) => a + d, 0)),
      fcp: Math.round(load.fcp),
    };
    if (process.env.AB_SCROLL) {
      await page.evaluate(() => {
        window.__frames = []; window.__long2 = [];
        new PerformanceObserver(l => l.getEntries().forEach(e => window.__long2.push(e.duration))).observe({ type: "longtask" });
        let last = performance.now();
        const tick = now => { window.__frames.push(now - last); last = now; if (!window.__stop) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      });
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < height; y += 120) { await page.mouse.wheel(0, 120); await page.waitForTimeout(16); }
      await page.waitForTimeout(800);
      const s = await page.evaluate(() => { window.__stop = true; return { frames: window.__frames.slice(1), long: window.__long2 }; });
      result.slowPct = Math.round(s.frames.filter(f => f > 50).length / s.frames.length * 1000) / 10;
      result.scrollLongMs = Math.round(s.long.reduce((a, b) => a + b, 0));
    }
    return result;
  } finally {
    await browser.close();
  }
}

const results = Object.fromEntries(Object.keys(variants).map(name => [name, []]));
for (let run = 0; run < runs; run++) {
  for (const [name, css] of Object.entries(variants)) {
    const r = await measure(css);
    results[name].push(r);
    console.log(`run ${run + 1} ${name.padEnd(22)} ${JSON.stringify(r)}`);
  }
}
const summary = Object.fromEntries(Object.entries(results).map(([name, rows]) => [name, Object.fromEntries(Object.keys(rows[0]).map(k => [k, median(rows.map(r => r[k]))]))]));
console.table(summary);
await mkdir("test-artifacts/gpu-ab", { recursive: true });
await writeFile(`test-artifacts/gpu-ab/${variantFile.split(/[\\/]/).pop().replace(/\.json$/, "")}${path.replace(/\W+/g, "-")}.json`, JSON.stringify({ path, runs, summary, results }, null, 2));

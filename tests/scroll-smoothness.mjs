// Scroll smoothness on an emulated mid-range phone: 4x CPU throttle, 375x812, touch.
// Scrolls the whole page with wheel steps and records frame intervals (rAF), long tasks
// and total blocking time during the scroll. Emulated diagnostics, not device numbers.
// Usage: SCROLL_PHASE=before node tests/scroll-smoothness.mjs [/path ...]
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const phase = process.env.SCROLL_PHASE || "after";
const runs = Number(process.env.SCROLL_RUNS || 3);
const paths = process.argv.slice(2).length ? process.argv.slice(2) : ["/", "/services", "/services/ai-automation"];
const median = v => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

const browser = await chromium.launch({ channel: "chrome" });
const results = {};
try {
  for (const path of paths) {
    const rows = [];
    for (let run = 0; run < runs; run++) {
      const context = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await page.goto(base + path, { waitUntil: "load" });
      await page.waitForTimeout(2500);
      await page.evaluate(() => {
        const w = window;
        w.__frames = []; w.__long = [];
        new PerformanceObserver(list => { for (const e of list.getEntries()) w.__long.push(e.duration); }).observe({ type: "longtask" });
        let last = performance.now();
        const tick = now => { w.__frames.push(now - last); last = now; if (!w.__stop) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      });
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      const steps = Math.min(400, Math.ceil(height / 120));
      const started = Date.now();
      for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(16); }
      await page.waitForTimeout(800);
      const data = await page.evaluate(() => { window.__stop = true; return { frames: window.__frames.slice(1), long: window.__long, y: scrollY }; });
      const frames = data.frames;
      rows.push({
        seconds: Math.round((Date.now() - started) / 100) / 10,
        frames: frames.length,
        p50FrameMs: Math.round(median(frames) * 10) / 10,
        p95FrameMs: Math.round([...frames].sort((a, b) => a - b)[Math.floor(frames.length * .95)] * 10) / 10,
        jankyPct: Math.round(frames.filter(f => f > 50).length / frames.length * 1000) / 10,
        longTasks: data.long.length,
        longTaskMs: Math.round(data.long.reduce((a, b) => a + b, 0)),
        tbtMs: Math.round(data.long.reduce((a, b) => a + Math.max(0, b - 50), 0)),
        reachedEnd: data.y + 812 >= height - 5,
      });
      await context.close();
    }
    results[path] = Object.fromEntries(Object.keys(rows[0]).map(k => [k, typeof rows[0][k] === "number" ? median(rows.map(r => r[k])) : rows.every(r => r[k])]));
    console.log(phase, path, JSON.stringify(results[path]));
  }
} finally {
  await browser.close();
}
await mkdir("test-artifacts/scroll", { recursive: true });
await writeFile(`test-artifacts/scroll/${phase}.json`, JSON.stringify(results, null, 2));
console.table(results);

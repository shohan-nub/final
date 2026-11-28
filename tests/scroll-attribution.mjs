// Where does scroll jank happen? Scrolls the page on an emulated phone (375x812, 4x CPU)
// and attributes every frame and long task to the section at the middle of the viewport.
// Usage: node tests/scroll-attribution.mjs [/path] (SCROLL_RUNS=3)
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const path = process.argv[2] || "/";
const runs = Number(process.env.SCROLL_RUNS || 3);
const totals = new Map();
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (let run = 0; run < runs; run++) {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.goto(base + path, { waitUntil: "load" });
    await page.waitForTimeout(2500);
    await page.evaluate(() => {
      const sections = () => [...document.querySelectorAll("main[data-public-site] > *, main[data-public-site] ~ footer, main > header, main > section, main > nav, main > div")]
        .map(e => ({ name: e.id || e.className.toString().split(" ")[0].replace(/_[A-Za-z0-9]{5}$/, "").slice(0, 26) || e.tagName, top: e.getBoundingClientRect().top + scrollY, bottom: e.getBoundingClientRect().bottom + scrollY }));
      window.__where = () => { const mid = scrollY + innerHeight / 2; return (sections().find(s => mid >= s.top && mid < s.bottom) || { name: "?" }).name; };
      window.__frames = []; window.__long = [];
      new PerformanceObserver(l => l.getEntries().forEach(e => window.__long.push([e.duration, window.__where()]))).observe({ type: "longtask" });
      let last = performance.now();
      const tick = now => { window.__frames.push([now - last, window.__where()]); last = now; if (!window.__stop) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 120) { await page.mouse.wheel(0, 120); await page.waitForTimeout(16); }
    await page.waitForTimeout(800);
    const { frames, long } = await page.evaluate(() => { window.__stop = true; return { frames: window.__frames.slice(1), long: window.__long }; });
    for (const [ms, where] of frames) { const t = totals.get(where) ?? { frames: 0, slow: 0, longMs: 0, longTasks: 0 }; t.frames++; if (ms > 50) t.slow++; totals.set(where, t); }
    for (const [ms, where] of long) { const t = totals.get(where) ?? { frames: 0, slow: 0, longMs: 0, longTasks: 0 }; t.longMs += ms; t.longTasks++; totals.set(where, t); }
    await context.close();
  }
} finally {
  await browser.close();
}
console.table(Object.fromEntries([...totals].map(([k, t]) => [k, { frames: t.frames, slow: t.slow, slowPct: Math.round(t.slow / Math.max(1, t.frames) * 1000) / 10, longTasks: t.longTasks, longMsPerRun: Math.round(t.longMs / runs) }])));

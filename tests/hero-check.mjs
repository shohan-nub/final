// Hero and SEO/GEO visual + layout-shift check. Usage: HERO_PHASE=before node tests/hero-check.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const phase = process.env.HERO_PHASE || "after";
const dir = resolve("test-artifacts/hero-seo", phase);
await mkdir(dir, { recursive: true });
const sizes = [[1440, 900], [1366, 768], [1024, 768], [768, 1024], [390, 844], [360, 800]];
const browser = await chromium.launch({ channel: "chrome" });
const results = [];
try {
  for (const [width, height] of sizes) {
    const touch = width < 1024;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__shifts = [];
      new PerformanceObserver(list => list.getEntries().forEach(e => { if (!e.hadRecentInput) window.__shifts.push({ value: e.value, t: Math.round(e.startTime), nodes: e.sources?.map(s => s.node?.className?.toString?.().slice(0, 50) ?? s.node?.nodeName) }); })).observe({ type: "layout-shift", buffered: true });
    });
    const label = width + "x" + height;
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(base, { waitUntil: "load" });
    await page.waitForTimeout(1500);
    const geometry = await page.evaluate(() => {
      const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), left: Math.round(b.left), width: Math.round(b.width), height: Math.round(b.height) }; };
      return { hero: r(".hero"), h1: r(".hero h1"), map: r(".hero-map"), mapBase: r(".hero-map .map-base"), mapOverlay: r("#hero-world-map"), voice: r(".hero [class*=HeroVoicePrompt_placement]"), nav: r(".hero .nav-shell"), overflow: document.documentElement.scrollWidth - innerWidth };
    });
    await page.screenshot({ path: join(dir, label + "-hero.png") });
    const loadShift = await page.evaluate(() => window.__shifts.reduce((s, e) => s + e.value, 0));
    // Scroll from the hero into the next section and back.
    const heroHeight = geometry.hero?.height ?? height;
    for (const f of [.35, .7, 1.05]) {
      await page.evaluate(y => scrollTo({ top: y, behavior: "instant" }), Math.round(heroHeight * f));
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(dir, `${label}-scroll-${Math.round(f * 100)}.png`) });
    }
    await page.evaluate(() => document.querySelector("#destinations")?.scrollIntoView({ block: "start", behavior: "instant" }));
    await page.waitForTimeout(1200);
    await page.screenshot({ path: join(dir, `${label}-seo-geo.png`) });
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(400);
    const shifts = await page.evaluate(() => window.__shifts);
    const row = { viewport: label, geometry, loadShift: Number(loadShift.toFixed(4)), totalShift: Number(shifts.reduce((s, e) => s + e.value, 0).toFixed(4)), shifts: shifts.slice(0, 6), errors };
    results.push(row);
    console.log(label, "CLS load", row.loadShift, "CLS all", row.totalShift, "overflow", geometry.overflow, "map", JSON.stringify(geometry.mapBase), JSON.stringify(geometry.mapOverlay), errors.length ? "ERRORS " + errors.join(";") : "");
    await context.close();
  }
} finally {
  await browser.close();
  await writeFile(join(dir, "results.json"), JSON.stringify(results, null, 2));
}

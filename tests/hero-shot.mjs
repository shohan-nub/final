// Hero screenshots (first viewport) at desktop 1440 and phone 375, reduced motion for stable frames.
// Usage: HERO_SHOT=after node tests/hero-shot.mjs
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const phase = process.env.HERO_SHOT || "after";
await mkdir("test-artifacts/hero-glow", { recursive: true });
const b = await chromium.launch({ channel: "chrome" });
for (const [width, height] of [[1440, 900], [375, 812]]) {
  const m = width < 1024;
  const p = await b.newPage({ viewport: { width, height }, isMobile: m, hasTouch: m, deviceScaleFactor: 1, reducedMotion: "reduce" });
  await p.goto(base + "/", { waitUntil: "load" }); await p.waitForTimeout(1500);
  await p.screenshot({ path: `test-artifacts/hero-glow/${phase}-${width}.png` });
  await p.close();
}
await b.close();

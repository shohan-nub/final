// Full-page screenshots of public pages at 375 / 768 / 1440 for before/after visual comparison.
// Usage: SCREEN_PHASE=before node tests/seo-screens.mjs [/path ...]
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const phase = process.env.SCREEN_PHASE || "after";
const paths = process.argv.slice(2).length ? process.argv.slice(2) : ["/", "/about", "/services", "/approach", "/contact"];
const dir = `test-artifacts/seo/screens-${phase}`;
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [375, 768, 1440]) {
    const mobile = width < 1024;
    const context = await browser.newContext({ viewport: { width, height: mobile ? 812 : 900 }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile, reducedMotion: "reduce" });
    for (const path of paths) {
      const page = await context.newPage();
      await page.goto(base + path, { waitUntil: "load" });
      await page.waitForTimeout(1200);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const name = (path === "/" ? "home" : path.slice(1).replace(/\//g, "_")) + `-${width}.png`;
      await page.screenshot({ path: `${dir}/${name}`, fullPage: true });
      console.log(`${width} ${path.padEnd(28)} overflow ${overflow}`);
      await page.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
}

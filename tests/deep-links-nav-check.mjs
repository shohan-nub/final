// Refresh, back/forward and in-page navigation for home deep links.
import { chromium } from "playwright";
const base = "http://127.0.0.1:3240";
const browser = await chromium.launch({ channel: "chrome" });
const top = (page, sel) => page.evaluate(s => Math.round(document.querySelector(s).getBoundingClientRect().top), sel);
const cls = page => page.evaluate(() => (window.__cls ?? []).reduce((a, b) => a + b, 0).toFixed(4));
for (const [w, h] of [[390, 844], [1366, 768]]) {
  const m = w < 1024;
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: m ? 2 : 1, isMobile: m, hasTouch: m });
  await context.addInitScript(() => { window.__cls = []; new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput) window.__cls.push(e.value); })).observe({ type: "layout-shift", buffered: true }); });
  const page = await context.newPage();
  const label = `${w}x${h}`;
  await page.goto(base + "/#destinations", { waitUntil: "load" }); await page.waitForTimeout(3000);
  console.log(label, "direct #destinations top", await top(page, "#destinations"), "CLS", await cls(page));
  await page.reload({ waitUntil: "load" }); await page.waitForTimeout(3000);
  console.log(label, "after refresh top", await top(page, "#destinations"), "CLS", await cls(page));
  await page.goto(base + "/about", { waitUntil: "load" }); await page.waitForTimeout(800);
  await page.goBack({ waitUntil: "load" }); await page.waitForTimeout(3000);
  console.log(label, "back to /#destinations top", await top(page, "#destinations"), "CLS", await cls(page), "url", new URL(page.url()).hash);
  await page.goForward({ waitUntil: "load" }); await page.waitForTimeout(800);
  console.log(label, "forward ->", new URL(page.url()).pathname);
  await page.goBack({ waitUntil: "load" }); await page.waitForTimeout(3000);
  console.log(label, "back again top", await top(page, "#destinations"), "CLS", await cls(page));
  // In-page: from the top, use the consultation CTA (#contact) like a visitor.
  await page.goto(base + "/", { waitUntil: "load" }); await page.waitForTimeout(800);
  const cta = page.locator("a.consultation-cta");
  await cta.scrollIntoViewIfNeeded(); await page.waitForTimeout(700);
  if (m) await cta.tap(); else await cta.click();
  await page.waitForTimeout(3500);
  console.log(label, "in-page CTA -> #contact top", await top(page, "#contact"));
  // Hash change via a nav link to a section further up, then browser back.
  await page.evaluate(() => { location.hash = "#destinations"; }); await page.waitForTimeout(3000);
  console.log(label, "hash change -> #destinations top", await top(page, "#destinations"));
  await page.goBack(); await page.waitForTimeout(3000);
  console.log(label, "back (hash) -> #contact top", await top(page, "#contact"), "hash", new URL(page.url()).hash);
  await context.close();
}
await browser.close();

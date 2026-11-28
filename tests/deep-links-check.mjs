// Home deep links: target position and CLS when opening /#destinations and /#contact directly.
import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "chrome" });
for (const [w, h] of [[390, 844], [360, 800], [1366, 768]]) for (const hash of ["#destinations", "#contact"]) {
  const m = w < 1024;
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: m ? 2 : 1, isMobile: m, hasTouch: m });
  await page.addInitScript(() => { window.__s = []; new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput) window.__s.push([Number(e.value.toFixed(4)), Math.round(e.startTime), e.sources?.map(s => s.node?.className?.toString?.().slice(0, 28) ?? s.node?.nodeName).join("|")]); })).observe({ type: "layout-shift", buffered: true }); });
  await page.goto("http://127.0.0.1:3240/" + hash, { waitUntil: "load" });
  await page.waitForTimeout(4000);
  const s = await page.evaluate(() => window.__s);
  const top = await page.evaluate(h => Math.round(document.querySelector(h)?.getBoundingClientRect().top ?? -1), hash);
  console.log(`${w}x${h}`, hash, "CLS", s.reduce((a, e) => a + e[0], 0).toFixed(4), "targetTop", top, JSON.stringify(s.slice(0, 3)));
  await page.close();
}
await browser.close();

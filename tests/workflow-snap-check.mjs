// Stopping mid-entrance must settle each card fully in or fully out (20% rule), both directions.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const dir = resolve("test-artifacts/workflow-snap", process.env.SNAP_ARTIFACT_RUN || ".");
await mkdir(dir, { recursive: true });
const sizes = (process.env.SNAP_SIZES ? process.env.SNAP_SIZES.split(",").map(s => s.split("x").map(Number)) : [[1366, 768], [1440, 900], [1024, 768], [768, 1024], [390, 844], [360, 800]]);
// Timeline (see WorkflowMotion): lead .1, each card rises .75 then rests .25; reel 3.1 -> 4.5.
const total = 4.5;
const entrances = [[.1, .85], [1.1, 1.85], [2.1, 2.85], [3.1, 4.5]];
const browser = await chromium.launch({ channel: "chrome" });
const results = [];
try {
  for (const [width, height] of sizes) {
    const touch = width < 1024;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch });
    const page = await context.newPage();
    const label = width + "x" + height;
    await page.goto(base, { waitUntil: "load" });
    await page.locator(".workflow-track").evaluate(el => scrollTo({ top: el.getBoundingClientRect().top + scrollY, behavior: "instant" }));
    await page.locator(".workflow-track[data-stack-ready]").waitFor();
    const go = async progress => page.evaluate(p => { const t = document.querySelector(".workflow-track"); scrollTo({ top: t.getBoundingClientRect().top + scrollY + (t.offsetHeight - t.firstElementChild.offsetHeight) * p, behavior: "instant" }); }, progress);
    const progressNow = () => page.evaluate(() => { const t = document.querySelector(".workflow-track"); return -t.getBoundingClientRect().top / (t.offsetHeight - t.firstElementChild.offsetHeight); });
    const row = { viewport: label, cases: [] };
    for (const [index, [start, settled]] of entrances.entries()) {
      const shownAt = s => start + (1 - Math.sqrt(1 - s)) * (index === 3 ? .6 : .75); // inverse of power2.out
      for (const [direction, shown] of [["forward", .1], ["forward", .3], ["forward", .55], ["reverse", .9], ["reverse", .55], ["reverse", .3]]) {
        // Start from the settled state on the side we come from.
        await go(direction === "forward" ? Math.max(0, start - .05) / total : Math.min(total, settled + .05) / total);
        await page.waitForTimeout(700);
        await go(shownAt(shown) / total);
        // Judge the resting position: wait until the page has stopped scrolling.
        await page.waitForTimeout(400);
        await page.evaluate(async () => {
          let last = scrollY, still = 0;
          const end = performance.now() + 3000;
          while (performance.now() < end && still < 12) { await new Promise(requestAnimationFrame); still = scrollY === last ? still + 1 : 0; last = scrollY; }
        });
        const time = (await progressNow()) * total;
        const settledIn = time >= settled - .02;
        const settledOut = time <= start + .02;
        const expected = direction === "forward" ? shown >= .2 : shown > .8;
        const ok = (settledIn || settledOut) && settledIn === expected;
        row.cases.push({ entrance: index + 2, direction, shown, endTime: Number(time.toFixed(3)), result: settledIn ? "in" : settledOut ? "out" : "PARTIAL", ok });
        if (!ok) await page.screenshot({ path: join(dir, `${label}-fail-${index + 2}-${direction}-${shown}.png`) });
      }
    }
    // Video still plays after snapping onto the showreel.
    await go(.99); await page.waitForTimeout(1200);
    row.video = await page.evaluate(() => { const v = document.querySelector(".project-showreel"); return { paused: v.paused, readyState: v.readyState }; });
    const failed = row.cases.filter(c => !c.ok);
    row.passed = failed.length === 0;
    results.push(row);
    console.log(row.passed ? "PASS" : "FAIL", label, failed.map(c => `${c.entrance}/${c.direction}/${c.shown}->${c.result}@${c.endTime}`).join(" "), "video", JSON.stringify(row.video));
    if (!row.passed) process.exitCode = 1;
    await context.close();
  }
} finally {
  await browser.close();
  await writeFile(join(dir, "results.json"), JSON.stringify(results, null, 2));
}
void assert;


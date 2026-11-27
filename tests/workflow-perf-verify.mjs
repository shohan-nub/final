// Behaviour checks that accompany tests/workflow-perf-trace.mjs.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const dir = resolve("test-artifacts/workflow-perf/verify");
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const results = [];
const check = async (name, fn) => {
  try { await fn(); results.push({ name, passed: true }); console.log("PASS", name); }
  catch (error) { results.push({ name, passed: false, error: error.message }); console.log("FAIL", name, error.message); process.exitCode = 1; }
};

try {
  await check("reduced motion keeps every panel in normal flow", async () => {
    const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, reducedMotion: "reduce" });
    await page.goto(base);
    await page.locator(".workflow-track").scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    assert.equal(await page.locator(".workflow-track[data-stack-ready]").count(), 0);
    assert.equal(await page.locator(".workflow-track .capability-card[inert], .workflow-showreel[inert]").count(), 0);
    assert.equal(await page.locator(".workflow-track .capability-card").count(), 4);
    await page.screenshot({ path: join(dir, "reduced-motion-1024x768.png") });
    await page.close();
  });

  await check("visual pause state is mirrored on the card without :has()", async () => {
    const page = await browser.newPage({ viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true });
    await page.goto(base);
    await page.locator(".workflow-track").evaluate(el => scrollTo({ top: el.getBoundingClientRect().top + scrollY, behavior: "instant" }));
    await page.locator(".workflow-track[data-stack-ready]").waitFor();
    await page.waitForTimeout(600);
    const state = await page.evaluate(() => [...document.querySelectorAll(".capability-stack > .capability-card")].map(card => ({
      idle: card.hasAttribute("data-visual-idle"),
      paused: card.querySelector('[class*="visualMount"]')?.hasAttribute("data-visual-paused"),
    })));
    for (const card of state) assert.equal(card.idle, card.paused);
    assert.equal(state[0].idle, false, "first card visual should run");
    assert.equal(state[3].idle, true, "fourth card visual should be paused while card one is active");
    const css = await page.evaluate(() => [...document.styleSheets].flatMap(s => { try { return [...s.cssRules].map(r => r.cssText); } catch { return []; } })
      .filter(t => t.includes(":has([data-visual-paused])") || t.includes("cal-modal-box")).length);
    assert.equal(css, 0);
    await page.close();
  });

  await check("booking modal visibility locks page scroll", async () => {
    // Uses the real Cal embed (network); the lock must follow the dialog's visibility.
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await page.goto(base + "/contact");
    const overflow = () => page.evaluate(() => ({ attr: document.body.hasAttribute("data-cal-modal-open"), overflow: getComputedStyle(document.body).overflow }));
    assert.equal((await overflow()).attr, false);
    const before = (await overflow()).overflow;
    assert.notEqual(before, "hidden");
    await page.getByRole("link", { name: /Book a 30-Minute Call/ }).click();
    await page.waitForFunction(() => document.querySelector("cal-modal-box")?.style.visibility === "visible", null, { timeout: 20000 });
    assert.deepEqual(await overflow(), { attr: true, overflow: "hidden" });
    await page.screenshot({ path: join(dir, "booking-modal-open.png") });
    await page.evaluate(() => window.Cal?.ns?.["sparklab-discovery"]?.("closeModal"));
    await page.waitForFunction(() => document.querySelector("cal-modal-box")?.style.visibility !== "visible", null, { timeout: 10000 });
    await page.waitForFunction(() => !document.body.hasAttribute("data-cal-modal-open"));
    assert.equal((await overflow()).overflow, before);
    await page.close();
  });

  await check("scroll screenshots across the sequence (768x1024)", async () => {
    const context = await browser.newContext({ viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.goto(base);
    await page.locator(".workflow-track").evaluate(el => scrollTo({ top: el.getBoundingClientRect().top + scrollY, behavior: "instant" }));
    await page.locator(".workflow-track[data-stack-ready]").waitFor();
    // Mid-rise and settled frames for each transition.
    for (const stop of [.02, .1, .217, .32, .439, .55, .661, .75, .82, .9, .99]) {
      await page.evaluate(stop => { const t = document.querySelector(".workflow-track"); scrollTo({ top: t.getBoundingClientRect().top + scrollY + (t.offsetHeight - innerHeight) * stop, behavior: "instant" }); }, stop);
      await page.waitForTimeout(350);
      await page.screenshot({ path: join(dir, "768x1024-" + String(Math.round(stop * 1000)).padStart(3, "0") + ".png") });
    }
    await context.close();
  });

  await check("services technology bridge still renders", async () => {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    assert.equal((await page.goto(base + "/services")).status(), 200);
    const bridge = page.getByRole("button", { name: /Next\.js, (connected|not connected)/ }).first();
    await bridge.scrollIntoViewIfNeeded();
    await bridge.waitFor();
    await page.close();
  });
} finally {
  await browser.close();
  await writeFile(join(dir, "results.json"), JSON.stringify(results, null, 2));
}

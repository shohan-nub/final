import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3100";
const artifacts = new URL("../" + (process.env.BROWSER_ARTIFACT_DIR || "test-artifacts") + "/", import.meta.url);
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.platform === "win32" ? { channel: "msedge" } : {}) });
const results = [];
const errors = [];
const colors = { primaryColor: "#d96b32", secondaryColor: "#b9562d", backgroundColor: "#fffcf8", textColor: "#242321", accentColor: "#fff0e5", mutedTextColor: "#77716b", surfaceColor: "#f0ede8", publicEmail: null };
async function check(name, run) {
  try { await run(); results.push({ name, passed: true }); console.log("PASS", name); }
  catch (error) { results.push({ name, passed: false, error: error.message }); console.log("FAIL", name, error.message); }
}
async function newPage(options = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, ...options });
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/api/settings", route => route.fulfill({ json: { success: true, data: { ...colors, design: "og", processColors: {} } } }));
  await page.route("**/api/site-visuals", route => route.fulfill({ json: { success: true, data: {} } }));
  return page;
}
async function scrollProgress(page, progress) {
  await page.evaluate(fraction => {
    const track = document.querySelector(".workflow-track");
    const top = track.getBoundingClientRect().top + scrollY;
    window.scrollTo({ top: top + (track.offsetHeight - innerHeight) * fraction, behavior: "instant" });
  }, progress);
}
async function enterWorkflow(page) {
  await page.locator(".workflow-track").evaluate(element => window.scrollTo({ top: element.getBoundingClientRect().top + scrollY, behavior: "instant" }));
  if (await page.evaluate(() => matchMedia("(min-width:1024px) and (min-height:700px) and (prefers-reduced-motion:no-preference)").matches))
    await page.waitForFunction(() => document.querySelector(".workflow-track")?.hasAttribute("data-stack-ready"));
}
const viewports = [{ name: "desktop", width: 1440, height: 1000 }, { name: "tablet", width: 820, height: 1180 }, { name: "mobile", width: 390, height: 844 }];
try {
  for (const viewport of viewports) {
    for (const path of ["/", "/services", "/about", "/approach", "/contact"]) {
      await check(`${viewport.name} public page ${path}`, async () => {
        const page = await newPage({ viewport });
        try {
          const response = await page.goto(base + path, { waitUntil: "networkidle" });
          assert.equal(response.status(), 200);
          assert.ok(await page.locator("h1").count());
          assert.ok(await page.locator("main").count());
          if (path === "/") assert.ok(await page.locator("footer").count());
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, "horizontal overflow");
          if (path === "/") {
            assert.equal(await page.locator(".capability-stack > .capability-card").count(), 4);
            assert.equal(await page.locator("video").count(), 2);
            for (const selector of [".hero", ".service-overview", ".consultation-section", ".workflow-track"]) assert.equal(await page.locator(selector).count(), 1);
          }
          await page.screenshot({ path: new URL(`${viewport.name}-${path.replaceAll("/", "") || "home"}.png`, artifacts).pathname.replace(/^\/([A-Za-z]:)/, "$1") });
        } finally { await page.close(); }
      });
    }
    await check(`${viewport.name} card sequence, reverse scroll, and showreel sound`, async () => {
      const page = await newPage({ viewport });
      try {
        await page.goto(base, { waitUntil: "networkidle" });
        await enterWorkflow(page);
        await scrollProgress(page, 0);
        await page.screenshot({ path: new URL(`${viewport.name}-workflow.png`, artifacts).pathname.replace(/^\/([A-Za-z]:)/, "$1") });
        const stacked = await page.locator(".workflow-track").evaluate(el => el.hasAttribute("data-stack-ready"));
        if (stacked) {
        for (const [progress, expected] of [[0, 0], [.22, 1], [.4, 2], [.59, 3], [.82, 4], [.99, 4], [.59, 3], [.22, 1], [0, 0]]) {
          await scrollProgress(page, progress);
          await page.waitForFunction(index => [...document.querySelectorAll(".capability-stack > .capability-card, .workflow-showreel")].findIndex(panel => panel.hasAttribute("data-workflow-active")) === index, expected);
          const fit = await page.evaluate(() => {
            const panel = document.querySelector("[data-workflow-active]");
            const rect = panel.getBoundingClientRect();
            const copy = panel.querySelector(".capability-copy");
            return { visible: rect.top < innerHeight && rect.bottom > 0, copyFits: !copy || copy.scrollHeight <= copy.clientHeight + 2 };
          });
          assert.equal(fit.visible, true);
          assert.equal(fit.copyFits, true, "card text is clipped");
        }
        } else {
          for (const card of await page.locator(".capability-stack > .capability-card").all()) {
            await card.scrollIntoViewIfNeeded();
            assert.equal(await card.evaluate(el => getComputedStyle(el).position), "relative");
            assert.equal(await card.evaluate(el => { const copy=el.querySelector(".capability-copy");return copy.scrollHeight<=copy.clientHeight+2; }),true);
          }
        }
        if (stacked) await scrollProgress(page, .99);
        else await page.locator(".project-showreel").scrollIntoViewIfNeeded();
        await page.waitForFunction(() => { const v = document.querySelector(".project-showreel"); return v.readyState >= 2 && !v.paused; });
        await page.getByRole("button", { name: "Enable showreel sound" }).click();
        assert.equal(await page.locator(".project-showreel").evaluate(v => v.muted), false);
        await page.getByRole("button", { name: "Mute showreel sound" }).click();
        assert.equal(await page.locator(".project-showreel").evaluate(v => v.muted), true);
        await page.screenshot({ path: new URL(`${viewport.name}-showreel.png`, artifacts).pathname.replace(/^\/([A-Za-z]:)/, "$1") });
        await page.setViewportSize({ width: viewport.height, height: viewport.width });
        if (viewport.width < 520) {
          await page.waitForFunction(() => !document.querySelector(".workflow-track").hasAttribute("data-stack-ready"));
          assert.equal(await page.locator(".capability-card[inert]").count(), 0);
        }
        await page.setViewportSize(viewport);
        await enterWorkflow(page);
      } finally { await page.close(); }
    });
  }
  await check("reduced motion and JavaScript failure retain normal-flow cards", async () => {
    for (const options of [{ reducedMotion: "reduce" }, { javaScriptEnabled: false }]) {
      const page = await newPage(options);
      try {
        await page.goto(base, { waitUntil: "networkidle" });
        assert.equal(await page.locator(".capability-stack > .capability-card").count(), 4);
        assert.equal(await page.locator(".workflow-track[data-stack-ready]").count(), 0);
        assert.equal(await page.locator(".capability-stack > .capability-card").first().evaluate(el => getComputedStyle(el).position), "relative");
        if (options.reducedMotion) {
          await page.locator(".service-overview-visual").scrollIntoViewIfNeeded();
          await page.waitForFunction(() => document.querySelector(".service-overview-visual video").readyState >= 2);
          assert.equal(await page.locator(".service-overview-visual video").evaluate(v => v.paused), true);
        }
      } finally { await page.close(); }
    }
  });
  for (const [slot, file, selector] of [["creative-showreel", "card5.mp4", ".project-showreel"], ["services-overview-loop", "creative-loop.mp4", ".service-overview-visual video"]]) {
    await check(`${slot}: expired signed URL, local fallback, error and retry`, async () => {
      const page = await newPage();
      let failLocal = true;
      try {
        await page.route("**/api/site-visuals", route => route.fulfill({ json: { success: true, data: { [slot]: { url: `https://media.example.test/storage/v1/object/sign/portfolio-media/${file}?token=expired` } } } }));
        await page.route("https://media.example.test/**", route => route.fulfill({ status: 403, body: "Expired" }));
        await page.route(`**/${file}`, route => failLocal ? route.fulfill({ status: 404, body: "Test unavailable" }) : route.continue());
        await page.goto(base, { waitUntil: "networkidle" });
        if (slot === "creative-showreel") { await enterWorkflow(page); await scrollProgress(page, .99); }
        else await page.locator(".service-overview-visual").scrollIntoViewIfNeeded();
        await page.waitForFunction(selector => document.querySelector(selector)?.dataset.playbackState === "error", selector);
        failLocal = false;
        await page.getByRole("button", { name: "Retry video" }).click();
        await page.waitForFunction(selector => { const v = document.querySelector(selector); return v.readyState >= 2 && !v.paused && v.dataset.playbackState === "ready"; }, selector);
        assert.equal(await page.locator(selector).evaluate(v => new URL(v.currentSrc).pathname), "/" + file);
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await page.waitForFunction(selector => document.querySelector(selector).paused, selector);
      } finally { await page.close(); }
    });
  }
  for (const [slot, file, selector] of [["creative-showreel", "card5.mp4", ".project-showreel"], ["services-overview-loop", "creative-loop.mp4", ".service-overview-visual video"]]) {
    await check(`${slot}: signed URL renewal preserves playback position`, async () => {
      const page = await newPage();
      let token = "first";
      try {
        await page.route("**/api/site-visuals", route => route.fulfill({ json: { success: true, data: { [slot]: { url: `https://media.example.test/storage/v1/object/sign/portfolio-media/${file}?token=${token}` } } } }));
        await page.route("https://media.example.test/**", async route => { const response = await route.fetch({ url: base + "/" + file }); await route.fulfill({ response }); });
        await page.goto(base, { waitUntil: "networkidle" });
        if (slot === "creative-showreel") { await enterWorkflow(page); await scrollProgress(page, .99); }
        else await page.locator(".service-overview-visual").scrollIntoViewIfNeeded();
        await page.waitForFunction(selector => { const v = document.querySelector(selector); return v.readyState >= 2 && !v.paused; }, selector);
        await page.locator(selector).evaluate(v => { v.currentTime = 2; });
        token = "second";
        await page.evaluate(() => window.dispatchEvent(new Event("sparklab-site-visuals")));
        await page.waitForFunction(selector => { const v = document.querySelector(selector); return v.currentSrc.includes("token=second") && v.readyState >= 2 && v.currentTime >= 1.8 && !v.paused; }, selector);
      } finally { await page.close(); }
    });
  }
  await check("theme changes and process colors apply without changing page structure", async () => {
    const page = await newPage();
    let design = "og";
    try {
      await page.route("**/api/settings", route => route.fulfill({ json: { success: true, data: { ...colors, primaryColor: design === "og" ? colors.primaryColor : "#793bd5", design, processColors: { research: { background: "#ffffff", text: "#242321" } } } } }));
      await page.goto(base, { waitUntil: "networkidle" });
      // The initial HTML uses the server theme; explicitly signal a published fixture change.
      await page.evaluate(() => window.dispatchEvent(new Event("sparklab-site-theme")));
      await page.waitForFunction(() => document.documentElement.hasAttribute("data-og-theme"));
      design = "modern";
      await page.evaluate(() => window.dispatchEvent(new Event("sparklab-site-theme")));
      await page.waitForFunction(() => !document.documentElement.hasAttribute("data-og-theme") && document.documentElement.style.getPropertyValue("--theme-orange") === "#793bd5");
      assert.equal(await page.locator(".capability-stack > .capability-card").count(), 4);
      assert.equal(await page.locator('[data-process-card="research"]').evaluate(el => el.style.getPropertyValue("--process-background")), "#ffffff");
      design = "og";
      await page.evaluate(() => window.dispatchEvent(new Event("sparklab-site-theme")));
      await page.waitForFunction(() => document.documentElement.hasAttribute("data-og-theme"));
      assert.equal(await page.locator('[data-process-card="research"] .capability-surface').evaluate(el => getComputedStyle(el).backgroundColor), "rgb(255, 255, 255)");
    } finally { await page.close(); }
  });
  await check("unauthenticated admin pages and APIs reject management", async () => {
    const page = await newPage();
    try {
      for (const path of ["/admin", "/admin/media", "/admin/booking", "/admin/cards", "/admin/appearance", "/admin/process-cards", "/admin/catalog", "/admin/projects", "/admin/categories", "/admin/settings"]) {
        await page.goto(base + path, { waitUntil: "domcontentloaded" });
        assert.equal(new URL(page.url()).pathname, "/admin-login");
      }
      assert.equal((await page.request.get(base + "/api/admin/catalog")).status(), 401);
      for (const path of ["/api/admin/catalog", "/api/admin/visuals"]) assert.equal((await page.request.post(base + path, { data: {} })).status(), 401);
      const invalid = await page.request.post(base + "/api/contact", { data: {} });
      assert.equal(invalid.status(), 400);
      const oversized = await page.request.post(base + "/api/contact", { data: { message: "x".repeat(33000) } });
      assert.equal(oversized.status(), 413);
    } finally { await page.close(); }
  });
  await check("no uncaught browser errors", async () => assert.deepEqual([...new Set(errors)], []));
} finally {
  await browser.close();
  await writeFile(new URL("browser-results.json", artifacts), JSON.stringify({ browser: "headless Edge", base, fixtureScope: "Public theme/media responses are browser fixtures; no Supabase writes or emails", results }, null, 2));
}
if (results.some(result => !result.passed)) process.exitCode = 1;

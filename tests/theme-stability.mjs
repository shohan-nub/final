import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://localhost:3000";
const key = "sparklab-local-theme-v1";
const stale = { primaryColor: "#d96b32", secondaryColor: "#b9562d", backgroundColor: "#fffcf8", textColor: "#242321", accentColor: "#fff0e5", mutedTextColor: "#77716b", surfaceColor: "#f0ede8", design: "og" };
const presets = [
  ["Ocean Blue", "#d96b32", "modern"], ["Midnight Dark", "#8ca3ff", "modern"],
  ["Minimal Light", "#383d47", "modern"], ["Modern Purple", "#793bd5", "modern"],
  ["Emerald Green", "#16835f", "modern"], ["OG Theme", "#d96b32", "og"], ["Sunset Orange", "#da5630", "modern"],
];
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();
const errors = [];
page.on("pageerror", error => errors.push(error.message));
try {
  const response = await context.request.get(base + "/api/settings");
  assert.equal(response.status(), 200);
  const published = (await response.json()).data;
  const html = await (await context.request.get(base + "/")).text();
  assert.ok(html.match(/<html\b[^>]*>/)?.[0].includes(`--theme-orange:${published.primaryColor}`), "initial HTML must contain published primary color");
  await page.addInitScript(({ key, stale }) => {
    localStorage.setItem(key, JSON.stringify(stale));
    window.themeWrites = [];
    const set = CSSStyleDeclaration.prototype.setProperty;
    CSSStyleDeclaration.prototype.setProperty = function(name, value, ...rest) {
      if (this === document.documentElement?.style && name === "--theme-orange") window.themeWrites.push(value);
      return set.call(this, name, value, ...rest);
    };
  }, { key, stale });
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(16000);
  for (let reload = 0; reload < 3; reload++) {
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue("--theme-orange")), published.primaryColor);
    assert.ok((await page.evaluate(() => window.themeWrites)).every(value => value === published.primaryColor), "stale local theme was applied");
    await page.reload({ waitUntil: "networkidle" });
  }
  console.log("PASS initial HTML, 16 seconds with stale localStorage, and three reloads");
  const clean = await browser.newContext({ javaScriptEnabled: false });
  const noJs = await clean.newPage();
  await noJs.goto(base);
  assert.equal(await noJs.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--theme-orange").trim()), published.primaryColor);
  await clean.close();
  console.log("PASS clean context with JavaScript disabled");
  let fixture = published, failed = false;
  await page.route("**/api/settings", route => failed ? route.fulfill({ status: 503, json: { success: false } }) : route.fulfill({ json: { success: true, data: fixture } }));
  for (const [name, primaryColor, design] of presets) {
    fixture = { ...published, primaryColor, design };
    await page.evaluate(() => window.dispatchEvent(new Event("sparklab-site-theme")));
    await page.waitForFunction(([color, og]) => document.documentElement.style.getPropertyValue("--theme-orange") === color && document.documentElement.hasAttribute("data-og-theme") === og, [primaryColor, design === "og"]);
    console.log("PASS mocked published preset", name);
  }
  failed = true;
  const last = await page.evaluate(() => document.documentElement.getAttribute("style"));
  await page.evaluate(() => window.dispatchEvent(new Event("sparklab-site-theme")));
  await page.waitForTimeout(1000);
  assert.equal(await page.evaluate(() => document.documentElement.getAttribute("style")), last, "failed settings read must retain last published theme");
  assert.deepEqual(errors, []);
  console.log("PASS failed read retains current theme and no uncaught page errors");
} finally { await context.close(); await browser.close(); }

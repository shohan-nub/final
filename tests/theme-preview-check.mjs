// Renders every Admin theme preset on the real homepage through the public site's
// existing preview channel (the same postMessage the Admin live preview uses).
// Nothing is published: no Admin access, no server action, no database write.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import ts from "typescript";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const dir = resolve("test-artifacts/theme-preview");
await mkdir(dir, { recursive: true });

// Load the preset list without a bundler: inline the two small modules it needs.
const load = async path => ts.transpileModule(await readFile(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const themeSource = await load("src/lib/portfolio/theme.ts");
const themeUrl = "data:text/javascript;base64," + Buffer.from(themeSource).toString("base64");
const presetSource = (await load("src/components/admin/themes.ts")).replaceAll("@/lib/portfolio/theme", themeUrl);
const { themes } = await import("data:text/javascript;base64," + Buffer.from(presetSource).toString("base64"));

const lum = rgb => { const v = rgb.map(c => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

const sizes = (process.env.THEME_SIZES || "1366x768,390x844").split(",").map(s => s.split("x").map(Number));
const only = process.env.THEME_ONLY ? process.env.THEME_ONLY.split(",") : null;
const browser = await chromium.launch({ channel: "chrome" });
const results = [];
try {
  for (const [width, height] of sizes) {
    const mobile = width < 1024;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    // A same-origin parent, exactly like the Admin page that hosts the preview frame.
    await page.goto(base + "/about", { waitUntil: "load" });
    for (const theme of themes) {
      if (only && !only.includes(theme.name)) continue;
      const design = theme.design ?? "modern";
      await page.evaluate(({ width, height }) => {
        document.getElementById("theme-frame")?.remove();
        const frame = Object.assign(document.createElement("iframe"), { id: "theme-frame", src: "/#appearance-preview" });
        Object.assign(frame.style, { position: "fixed", inset: "0", width: width + "px", height: height + "px", border: "0", zIndex: 99999, background: "#fff" });
        document.body.append(frame);
      }, { width, height });
      const frame = await (await page.waitForSelector("#theme-frame")).contentFrame();
      await frame.waitForLoadState("load");
      // Send the preference the same way Appearance.tsx does, until the frame applies it.
      const preference = { ...theme.colors, design };
      await page.waitForFunction(preference => {
        const target = document.getElementById("theme-frame");
        target.contentWindow.postMessage({ type: "sparklab-appearance-preview", preference }, location.origin);
        const root = target.contentDocument?.documentElement;
        return root && root.style.getPropertyValue("--theme-bg").toLowerCase() === preference.backgroundColor
          && root.hasAttribute("data-og-theme") === (preference.design === "og");
      }, preference, { polling: 250, timeout: 20000 });
      await frame.waitForTimeout(900);
      const probe = await frame.evaluate(() => {
        // color-mix() values serialize as color(srgb r g b / a) with 0-1 channels.
        const parse = value => {
          const m = value.match(/[\d.]+/g); if (!m) return null;
          const scale = value.startsWith("color(") ? 255 : 1;
          return { rgb: m.slice(0, 3).map(n => Number(n) * scale), alpha: m.length > 3 ? Number(m[3]) : 1 };
        };
        const rgb = value => parse(value)?.rgb ?? null;
        const background = el => { for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.alpha > .9) return c.rgb; } return rgb(getComputedStyle(document.body).backgroundColor); };
        const pick = (selector, label) => { const el = document.querySelector(selector); if (!el) return null; return { label, fg: rgb(getComputedStyle(el).color), bg: background(el), size: parseFloat(getComputedStyle(el).fontSize), weight: Number(getComputedStyle(el).fontWeight) }; };
        const root = document.documentElement;
        return {
          dark: root.hasAttribute("data-dark-site-theme"), custom: root.hasAttribute("data-custom-site-theme"),
          overflow: document.documentElement.scrollWidth - innerWidth,
          samples: [
            pick(".hero-description", "hero description"),
            pick(".hero-action-primary", "primary hero button"),
            pick(".hero-action-secondary", "secondary hero button"),
            pick(".site-navigation .nav-cta", "nav CTA"),
            pick(".site-navigation .main-nav a", "nav link"),
            pick(".service-overview-card p", "service card text"),
            pick(".consultation-cta", "consultation CTA"),
            pick(".capability-copy h3", "process card heading"),
            pick("#destinations h2", "SEO heading"),
            pick("#destinations [class*=intro]", "SEO intro"),
          ].filter(Boolean),
        };
      });
      const checks = probe.samples.filter(s => s.fg && s.bg).map(s => {
        const large = s.size >= 24 || (s.size >= 18.66 && s.weight >= 700);
        const value = ratio(s.fg, s.bg);
        return { label: s.label, ratio: Number(value.toFixed(2)), minimum: large ? 3 : 4.5, ok: value >= (large ? 3 : 4.5) };
      });
      const expectedDark = (() => { const h = theme.colors.backgroundColor; return lum([1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))) < .18; })();
      const row = { viewport: `${width}x${height}`, theme: theme.name, dark: probe.dark, expectedDark, overflow: probe.overflow, checks, failed: checks.filter(c => !c.ok).map(c => `${c.label} ${c.ratio}`) };
      row.ok = row.dark === expectedDark && probe.overflow <= 0 && (theme.collection !== "colorful" || row.failed.length === 0);
      results.push(row);
      await page.locator("#theme-frame").screenshot({ path: join(dir, `${width}x${height}-${theme.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png`) });
      console.log(row.ok ? "PASS" : "FAIL", row.viewport, theme.name.padEnd(18), row.dark ? "dark " : "light", "overflow", row.overflow, row.failed.length ? "low contrast: " + row.failed.join(", ") : "contrast ok (" + checks.length + " samples)");
      if (!row.ok) process.exitCode = 1;
    }
    assert.deepEqual(errors, [], "page errors");
    await context.close();
  }
} finally {
  await browser.close();
  await writeFile(join(dir, "results.json"), JSON.stringify(results, null, 2));
}

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import test from "node:test";
import ts from "typescript";

// Same resolver as the other unit tests: "@/..." aliases and extensionless .ts imports.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    if (specifier.startsWith("@/")) return nextResolve(new URL("../src/" + specifier.slice(2) + ".ts", import.meta.url).href, context);
    if (specifier.startsWith(".") && !extname(specifier) && context.parentURL?.endsWith(".ts")) return nextResolve(specifier + ".ts", context);
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.endsWith(".ts")) return nextLoad(url, context);
    const source = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText;
    return { format: "module", source, shortCircuit: true };
  },
});

const { themes, colorfulThemes, defaultColors } = await import("../src/components/admin/themes.ts");
const { colorKeys, hasReadableThemeText, isDarkBackground, ogThemeColors, parseThemePreference, validHex } = await import("../src/lib/portfolio/theme.ts");

const luminance = hex => {
  const [r, g, b] = [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
  return .2126 * r + .7152 * g + .0722 * b;
};
const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
// Mirrors the public CSS: color-mix(in srgb, a p%, b).
const mix = (a, b, p) => "#" + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * p + parseInt(b.slice(i, i + 2), 16) * (1 - p)).toString(16).padStart(2, "0")).join("");

const expectedNew = ["Aurora Violet", "Oceanic Teal", "Sunset Coral", "Emerald Luxe", "Midnight Sapphire", "Rose Quartz", "Amber Atelier", "Arctic Cyan", "Forest & Clay", "Electric Indigo"];
const existing = {
  "Ocean Blue": defaultColors,
  "Midnight Dark": ["#8ca3ff", "#bccaff", "#131726", "#f4f5ff", "#263248", "#a6b1cb", "#202638"],
  "Minimal Light": ["#383d47", "#292d34", "#ffffff", "#1c2027", "#e9edf2", "#626b78", "#f3f5f7"],
  "Modern Purple": ["#793bd5", "#6130a9", "#fdfaff", "#241734", "#ede2fa", "#6d5e7e", "#f4edf9"],
  "Emerald Green": ["#16835f", "#126a50", "#f7fcf9", "#153026", "#dff4e8", "#536c60", "#edf6f0"],
  "OG Theme": ogThemeColors,
  "Sunset Orange": ["#da5630", "#a63827", "#fff8f3", "#382219", "#ffe0ca", "#805c4d", "#f9eae0"],
};
const order = ["primaryColor", "secondaryColor", "backgroundColor", "textColor", "accentColor", "mutedTextColor", "surfaceColor"];

test("all seven existing presets are unchanged and listed first", () => {
  assert.deepEqual(themes.slice(0, 7).map(theme => theme.name), Object.keys(existing));
  for (const [name, colors] of Object.entries(existing)) {
    const theme = themes.find(item => item.name === name);
    const expected = Array.isArray(colors) ? Object.fromEntries(order.map((key, i) => [key, colors[i]])) : colors;
    assert.deepEqual(theme.colors, expected, name);
    assert.equal(theme.design, name === "OG Theme" ? "og" : undefined, name);
  }
});

test("the ten colorful presets are present, unique and complete", () => {
  assert.deepEqual(colorfulThemes.map(theme => theme.name), expectedNew);
  assert.equal(themes.length, 17);
  assert.equal(new Set(themes.map(theme => theme.name)).size, themes.length);
  // Ocean Blue and OG Theme share colors and differ by design, as before.
  const palettes = themes.map(theme => (theme.design ?? "modern") + order.map(key => theme.colors[key]).join());
  assert.equal(new Set(palettes).size, palettes.length, "no two presets share a palette and design");
  for (const theme of colorfulThemes) {
    assert.equal(theme.collection, "colorful");
    assert.ok(theme.mood, theme.name);
    assert.deepEqual(Object.keys(theme.colors).sort(), [...colorKeys].sort(), theme.name);
    for (const key of colorKeys) assert.ok(validHex(theme.colors[key]) && theme.colors[key] === theme.colors[key].toLowerCase(), `${theme.name} ${key}`);
    // Publishes through the existing validator as a "modern" appearance.
    assert.deepEqual(parseThemePreference({ ...theme.colors, design: theme.design ?? "modern" }), { colors: theme.colors, design: "modern" });
  }
});

test("colorful presets keep text, buttons and accents readable", () => {
  for (const { name, colors: c } of colorfulThemes) {
    assert.ok(hasReadableThemeText(c), `${name}: text and muted text on background and surface`);
    const onSecondary = isDarkBackground(c.secondaryColor) ? "#ffffff" : "#000000";
    const accentText = mix(c.secondaryColor, c.textColor, .85);
    const panel = mix(c.surfaceColor, c.backgroundColor, .64);
    const checks = [
      ["button text on secondary", contrast(onSecondary, c.secondaryColor), 4.5],
      ["text on accent (hover) background", contrast(c.textColor, c.accentColor), 4.5],
      ["accent text on background", contrast(accentText, c.backgroundColor), 4.5],
      ["accent text on accent background", contrast(accentText, c.accentColor), 4.5],
      ["text on panel", contrast(c.textColor, panel), 4.5],
      ["primary accent on background (large text)", contrast(c.primaryColor, c.backgroundColor), 3],
    ];
    for (const [label, ratio, minimum] of checks) assert.ok(ratio >= minimum, `${name}: ${label} ${ratio.toFixed(2)} < ${minimum}`);
  }
});

test("the collection mixes light and dark themes", () => {
  const dark = colorfulThemes.filter(theme => isDarkBackground(theme.colors.backgroundColor)).map(theme => theme.name);
  assert.deepEqual(dark, ["Emerald Luxe", "Midnight Sapphire", "Electric Indigo"]);
});

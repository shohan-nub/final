// Pixel diff of before/after screenshots from tests/seo-screens.mjs.
// Reports identical pages, and for changed pages the % of differing pixels and the
// vertical bands (in CSS px) where they differ, so content edits can be told apart
// from unintended colour/layout changes.
// Usage: node tests/screen-diff.mjs r2-before r2-after
import { readdir } from "node:fs/promises";
import sharp from "sharp";

const [before = "r2-before", after = "r2-after"] = process.argv.slice(2);
const dirA = `test-artifacts/seo/screens-${before}`;
const dirB = `test-artifacts/seo/screens-${after}`;
const files = (await readdir(dirA)).filter(f => f.endsWith(".png"));
for (const file of files.sort()) {
  let b;
  try { b = await sharp(`${dirB}/${file}`).raw().toBuffer({ resolveWithObject: true }); } catch { console.log(`${file.padEnd(36)} missing after`); continue; }
  const a = await sharp(`${dirA}/${file}`).raw().toBuffer({ resolveWithObject: true });
  const w = Math.min(a.info.width, b.info.width), h = Math.min(a.info.height, b.info.height), ch = a.info.channels;
  let diff = 0; const rows = [];
  for (let y = 0; y < h; y++) {
    let rowDiff = false;
    for (let x = 0; x < w; x++) {
      const i = (y * a.info.width + x) * ch, j = (y * b.info.width + x) * ch;
      if (Math.abs(a.data[i] - b.data[j]) + Math.abs(a.data[i + 1] - b.data[j + 1]) + Math.abs(a.data[i + 2] - b.data[j + 2]) > 24) { diff++; rowDiff = true; }
    }
    if (rowDiff) rows.push(y);
  }
  const bands = [];
  for (const y of rows) { const last = bands.at(-1); if (last && y - last[1] <= 8) last[1] = y; else bands.push([y, y]); }
  const heightNote = a.info.height === b.info.height ? "" : ` height ${a.info.height}→${b.info.height}`;
  const pct = (diff / (w * h) * 100).toFixed(2);
  console.log(`${file.padEnd(36)} ${diff === 0 && !heightNote ? "IDENTICAL" : `${pct}% px${heightNote}; first change at y=${bands[0]?.[0] ?? "-"}; bands: ${bands.slice(0, 6).map(([s, e]) => `${s}-${e}`).join(" ")}${bands.length > 6 ? " …" : ""}`}`);
}

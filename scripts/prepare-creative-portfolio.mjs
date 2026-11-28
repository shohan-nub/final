// Prepare local derivatives from the original supplied gallery artwork.
// Originals live in design/gallery-originals (not deployed). Client work is confidential,
// so derivatives get generic file names and the manifest never records original names.
import sharp from "sharp";
import { access, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const folder = "public/creative-portfolio-gallery";
const assets = [
  ["work-09", "aihifi.jpg.jpeg", 1600],
  ["work-08", "AirFi Logo.jpg.jpeg"],
  ["work-10", "Echo logo design-02.jpg.jpeg"],
  ["work-02", "Huse Logo Design.jpg.jpeg"],
  ["work-03", "I will design modern minimalist saas tech app logo and brand identity with branding kit_Artboard 1-04.jpg.jpeg"],
  ["work-11", "I will design modern minimalist saas tech app logo and brand identity with branding kit-01.jpg.jpeg"],
  ["work-04", "nexr logo.jpg.jpeg"],
  ["work-12", "Payland Logo.jpg.jpeg"],
  ["work-13", "Q logo.jpg.jpeg"],
  ["work-06", "rivora.jpg.jpeg", 1600],
  ["work-05", "Sentra Logo.jpg.jpeg"],
  ["work-07", "Sleep Plug.jpg.jpeg", 1600],
  ["work-03-detail", "Soltek Logo.jpg.jpeg", 1600],
  ["work-14", "Soltex Logo Design 2.jpg.jpeg"],
  ["work-01", "Screenshot 2026-11-18 174048.png"],
  ["work-15", "Screenshot 2026-11-18 174109.png"],
];

const input = filename => join("design/gallery-originals", filename);
const checks = await Promise.allSettled(assets.map(([, source]) => access(input(source))));
const missing = assets.filter((_, index) => checks[index].status === "rejected");
if (missing.length) {
  throw new Error("Missing gallery originals:\n" + missing.map(([, source]) => input(source)).join("\n"));
}

await mkdir(folder, { recursive: true });
const manifest = [];
for (const [id, source, maxWidth = 2400] of assets) {
  const file = id + ".webp";
  const { width, height } = await sharp(input(source))
    .autoOrient()
    .resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality: 92, smartSubsample: true, effort: 5 })
    .toFile(join(folder, file));
  manifest.push({ id, file, width, height });
}
await writeFile(join(folder, "sources.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log("Prepared " + manifest.length + " local portfolio previews.");

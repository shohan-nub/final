// Writes the static dotted land layer of the hero map from src/app/world-land.json.
// The land never animates, so it ships as a cacheable image instead of inline SVG:
// the browser rasterizes it once, and the HTML no longer carries the 52 KB path twice.
import { readFile, writeFile } from "node:fs/promises";

const land = JSON.parse(await readFile(new URL("../src/app/world-land.json", import.meta.url), "utf8"));
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 500" width="1000" height="500">`
  + `<defs><pattern id="d" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.25" fill="#6e6861"/></pattern></defs>`
  + `<path fill="url(#d)" fill-rule="evenodd" d="${land}"/></svg>\n`;
await writeFile(new URL("../public/hero-world-land.svg", import.meta.url), svg);
console.log("public/hero-world-land.svg", Buffer.byteLength(svg), "bytes");

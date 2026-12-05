import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
const configuration = new URL('../src/app/components/seo-geo-services.json', import.meta.url);
const original = await readFile(configuration, 'utf8');
const services = JSON.parse(original);
const hashes = new Set();
for (const service of services) {
  const { image } = service;
  const data = await readFile(new URL(`../public/seo-geo-showcase/${image}`, import.meta.url));
  const { format, width, height } = await sharp(data).metadata();
  if (format !== 'webp' || width !== height || width < 1200) throw Error(`${image}: expected a high-resolution square WebP`);
  const hash = createHash('sha256').update(data).digest('hex');
  if (hashes.has(hash)) throw Error(`${image}: duplicate artwork`);
  hashes.add(hash);
  // Verification must never rewrite the owner's frozen content/version queries.
  if (service.imageVersion !== hash.slice(0, 12)) throw Error(`${image}: frozen imageVersion does not match the artwork`);
}
if (hashes.size !== 7) throw Error('Expected seven distinct SEO/GEO images');
console.log('SEO/GEO: all seven distinct square WebP photographs verified.');

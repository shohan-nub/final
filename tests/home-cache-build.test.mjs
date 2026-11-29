// Run after `npm run build`: verify Next's emitted cache configuration, not elapsed wall time.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { validateAndNormalizeCacheLifeProfile } = require("next/dist/server/use-cache/cache-life-profile");
const { INFINITE_CACHE } = require("next/dist/lib/constants");

test("homepage tells independent caches to recheck the Next.js origin", async () => {
  const { default: config } = await import("../next.config.mjs");
  const rule = (await config.headers()).find(item => item.source === "/");
  assert.match(rule.headers.find(header => header.key.toLowerCase() === "cache-control").value, /\bno-store\b/);
});

test("homepage build has no timed server regeneration and keeps settings tags", async () => {
  const manifest = JSON.parse(await readFile(".next/prerender-manifest.json", "utf8"));
  const route = manifest.routes["/"];
  assert.equal(route.compute, "static");
  assert.equal(route.response, "complete");
  assert.equal(route.initialRevalidateSeconds, false);
  const metadata = JSON.parse(await readFile(".next/server/app/index.meta", "utf8"));
  const tags = metadata.headers["x-next-cache-tags"].split(",");
  for (const tag of ["public-theme", "public-process-colors", "public-email"]) assert.ok(tags.includes(tag));
  const normalized = validateAndNormalizeCacheLifeProfile({ stale: Infinity, revalidate: Infinity, expire: Infinity }, { kind: "inline" });
  assert.equal(normalized.revalidate, INFINITE_CACHE);
  assert.equal(normalized.expire, INFINITE_CACHE);
});

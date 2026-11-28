import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import ts from "typescript";

// Model Next's tagged cache with deterministic storage and repository doubles.
// This checks application boundaries; it is not a substitute for a deployed Next cache test.
globalThis.__recordCacheTest = { cache: new Map(), reads: {}, versions: { projects: 1, categories: 1, media: 1 }, signs: 0, now: 0, profiles: [] };
const stub = source => ({ url: "data:text/javascript," + encodeURIComponent(source), shortCircuit: true });
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return stub("");
    if (specifier === "next/cache.js") return stub(`export function unstable_cache(fn,keys,options){const s=globalThis.__recordCacheTest;s.profiles.push({keys,options});return async (...args)=>{const k=JSON.stringify([keys,args]),entry=s.cache.get(k);if(!entry||(options.revalidate!==false&&s.now-entry.created>=options.revalidate))s.cache.set(k,{value:await fn(...args),tags:options.tags,created:s.now});return s.cache.get(k).value}}`);
    if (specifier === "@/lib/supabase/server") return stub("export const createPublicDataClient=()=>({});export const createStorageSigner=()=>({});");
    if (specifier === "./category") return stub(`export class CategoryRepository{async listWithPublishedProjects(){const s=globalThis.__recordCacheTest;s.reads.categories=(s.reads.categories||0)+1;return [{name:'category-'+s.versions.categories}]}async findBySlug(slug){return {slug}}}`);
    if (specifier === "./project") return stub(`export class ProjectRepository{async listPublished(id){const s=globalThis.__recordCacheTest;s.reads.projects=(s.reads.projects||0)+1;return [{id,version:s.versions.projects}]}async findPublishedBySlug(slug){return {slug}}async listPublishedVisuals(slugs){return slugs.map(slug=>({slug}))}}`);
    if (specifier === "./media") return stub(`export class MediaRepository{async listByProject(id){const s=globalThis.__recordCacheTest;s.reads.media=(s.reads.media||0)+1;return [{id,version:s.versions.media}]}async signPaths(){const s=globalThis.__recordCacheTest;return ++s.signs}}`);
    if (specifier === "../cache-tags") return next(new URL("../src/lib/portfolio/cache-tags.ts", import.meta.url).href, context);
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.endsWith(".ts")) return next(url, context);
    return { format: "module", source: ts.transpileModule(readFileSync(new URL(url), "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText, shortCircuit: true };
  },
});
const { CachedPublicCategoryRepository, CachedPublicProjectRepository, CachedPublicMediaRepository } = await import("../src/lib/portfolio/repositories/public-record-cache.ts");
const tags = await import("../src/lib/portfolio/cache-tags.ts");
const state = globalThis.__recordCacheTest;
function invalidate(operation) {
  const invalidated = tags.catalogInvalidationTags(operation);
  for (const [key, entry] of state.cache) if (entry.tags.some(tag => invalidated.includes(tag))) state.cache.delete(key);
  return invalidated;
}
test("public metadata hits cache; writes expire related entries and signing remains fresh", async () => {
  const projects = new CachedPublicProjectRepository(), categories = new CachedPublicCategoryRepository(), media = new CachedPublicMediaRepository();
  await projects.listPublished(); await projects.listPublished();
  await categories.listWithPublishedProjects(); await categories.listWithPublishedProjects();
  await media.listByProject("one"); await media.listByProject("one");
  assert.deepEqual(state.reads, { projects: 1, categories: 1, media: 1 });
  assert.ok(state.profiles.every(profile => profile.options.revalidate === false));
  for (const seconds of [600, 21600, 86400]) {
    state.now = seconds;
    await projects.listPublished(); await categories.listWithPublishedProjects(); await media.listByProject("one");
    assert.deepEqual(state.reads, { projects: 1, categories: 1, media: 1 });
  }
  assert.equal(await media.signPaths(), 1); assert.equal(await media.signPaths(), 2);
  state.versions.media++; invalidate("update-media");
  assert.equal((await media.listByProject("one"))[0].version, 2);
  await projects.listPublished(); await categories.listWithPublishedProjects();
  assert.deepEqual(state.reads, { projects: 1, categories: 1, media: 2 });
  state.versions.projects++; state.versions.categories++; invalidate("publish-project");
  assert.equal((await projects.listPublished())[0].version, 2);
  assert.equal((await categories.listWithPublishedProjects())[0].name, "category-2");
  await media.listByProject("one");
  assert.deepEqual(state.reads, { projects: 2, categories: 2, media: 2 });
  state.versions.categories++; invalidate("update-category");
  await projects.listPublished(); await categories.listWithPublishedProjects();
  assert.deepEqual(state.reads, { projects: 3, categories: 3, media: 2 });
  assert.deepEqual(invalidate("sign-media"), []);
  assert.deepEqual(invalidate("update-email"), [tags.publicEmailTag]);
});

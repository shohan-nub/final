import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import test from "node:test";
import ts from "typescript";

// Resolve the App Router's server-only marker and extensionless imports in Node's test runner.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    if (specifier.startsWith("@/")) return nextResolve(new URL("../src/" + specifier.slice(2) + ".ts", import.meta.url).href, context);
    if (specifier.startsWith(".") && !extname(specifier) && context.parentURL?.endsWith(".ts")) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".json") && url.startsWith(new URL("../", import.meta.url).href) && !url.includes("/node_modules/")) {
      return { format: "module", source: "export default " + readFileSync(new URL(url), "utf8"), shortCircuit: true };
    }
    if (!url.endsWith(".ts")) return nextLoad(url, context);
    const source = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText;
    return { format: "module", source, shortCircuit: true };
  },
});

const { CategoryService } = await import("../src/lib/portfolio/services/category.ts");
const { MediaService } = await import("../src/lib/portfolio/services/media.ts");
const { ProjectService } = await import("../src/lib/portfolio/services/project.ts");
const { SettingsService } = await import("../src/lib/portfolio/services/settings.ts");
const { ProjectRepository } = await import("../src/lib/portfolio/repositories/project.ts");
const { RepositoryError, StorageRepositoryError } = await import("../src/lib/portfolio/repositories/result.ts");
const { localThemeReadEnabled, localThemeRequestAllowed } = await import("../src/lib/portfolio/repositories/local-theme.ts");
const { LocalVisualService, PublicVisualService } = await import("../src/lib/portfolio/services/visual-assets.ts");
const { visualSlots } = await import("../src/lib/portfolio/visual-slots.ts");

const projectId = "10000000-0000-0000-0000-000000000001";
const categoryId = "20000000-0000-0000-0000-000000000001";
const mediaId = "30000000-0000-0000-0000-000000000001";
const coverPath = "projects/" + projectId + "/cover/old.webp";
const galleryPath = "projects/" + projectId + "/gallery/first.png";
const png = () => new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" });
const mp4 = () => new Blob([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109])], { type: "video/mp4" });

test("browser theme persistence accepts only complete hex palettes and identifies low contrast", async () => {
  const { defaultThemeColors, hasReadableThemeText, isThemeLoopback, parseThemeColors } =
    await import("../src/lib/portfolio/theme.ts");
  assert.deepEqual(parseThemeColors(defaultThemeColors), defaultThemeColors);
  assert.equal(parseThemeColors({ backgroundColor: "#ffffff" }), null);
  assert.equal(parseThemeColors({ ...defaultThemeColors, textColor: "#fff\n" }), null);
  assert.deepEqual(parseThemeColors({ ...defaultThemeColors, primaryColor: "#ABCDEF", publicEmail: "unused" }),
    { ...defaultThemeColors, primaryColor: "#abcdef" });
  assert.equal(hasReadableThemeText({ ...defaultThemeColors, textColor: defaultThemeColors.backgroundColor }), false);
  assert.equal(hasReadableThemeText({
    ...defaultThemeColors, backgroundColor: "#111820", surfaceColor: "#242c37",
    textColor: "#f8eee8", mutedTextColor: "#b9c1cf",
  }), true);
  assert.equal(isThemeLoopback("localhost"), true);
  assert.equal(isThemeLoopback("[::1]"), true);
  assert.equal(isThemeLoopback("localhost.example.com"), false);
});

test("OG design is explicit even when its palette matches Ocean Blue", async () => {
  const { defaultThemeColors, ogThemeColors, parseThemePreference } = await import("../src/lib/portfolio/theme.ts");
  assert.deepEqual(ogThemeColors, defaultThemeColors);
  assert.deepEqual(parseThemePreference(defaultThemeColors), { colors: defaultThemeColors, design: "modern" });
  assert.deepEqual(parseThemePreference({ ...ogThemeColors, design: "og", accentColor: "#ABCDEF" }),
    { colors: { ...ogThemeColors, accentColor: "#abcdef" }, design: "og" });
  assert.equal(parseThemePreference({ ...ogThemeColors, design: "invalid" }).design, "modern");
  assert.equal(parseThemePreference({ design: "og" }), null);
});

test("local theme publishing requires explicit development mode, a local database and a same-origin loopback request", t => {
  const localUrl = "postgresql://sparklab_theme_editor@127.0.0.1:5432/sparklab_theme_preview";
  const origin = "http://127.0.0.1:3000";
  const local = new Headers({ host: "127.0.0.1:3000", origin, "x-forwarded-for": "127.0.0.1" });
  const previous = Object.fromEntries(["NODE_ENV", "SPARKLAB_LOCAL_THEME_DATABASE_URL", "SPARKLAB_LOCAL_THEME_PREVIEW"]
    .map(key => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.SPARKLAB_LOCAL_THEME_DATABASE_URL = localUrl;
  process.env.SPARKLAB_LOCAL_THEME_PREVIEW = "1";
  process.env.NODE_ENV = "production";
  assert.equal(localThemeRequestAllowed(local, true), false);

  process.env.NODE_ENV = "development";
  delete process.env.SPARKLAB_LOCAL_THEME_PREVIEW;
  assert.equal(localThemeReadEnabled(), false);
  process.env.SPARKLAB_LOCAL_THEME_PREVIEW = "1";
  assert.equal(localThemeRequestAllowed(local, true), true);
  const publicOrigin = new Headers(local);
  publicOrigin.set("origin", "https://example.test");
  assert.equal(localThemeRequestAllowed(publicOrigin, true), false);
  const forwarded = new Headers(local);
  forwarded.set("x-forwarded-for", "192.0.2.3");
  assert.equal(localThemeRequestAllowed(forwarded, true), false);

  for (const candidate of [localUrl.replace("127.0.0.1", "example.test"), localUrl + "?host=example.test",
    localUrl.replace("sparklab_theme_editor", "postgres"), localUrl.replace("sparklab_theme_preview", "postgres")]) {
    process.env.SPARKLAB_LOCAL_THEME_DATABASE_URL = candidate;
    assert.equal(localThemeReadEnabled(), false);
  }
});

test("verified bucket assets resolve by fixed slot and keep project originals opt-in", async () => {
  const { verifiedVisualPaths } = await import("../src/lib/portfolio/repositories/verified-visual-paths.ts");
  assert.equal(new Set(visualSlots.map(slot => slot.id)).size, visualSlots.length);
  assert.deepEqual(["work", "seo", "booking", "video"].map(section => visualSlots.filter(slot => slot.section === section).length), [14, 7, 1, 2]);
  const { storageSlotId } = await import("../src/lib/portfolio/repositories/storage-slot-ids.ts");
  assert.deepEqual(Object.keys(verifiedVisualPaths).sort(), visualSlots.map(slot => storageSlotId(slot.id)).sort());
  assert.equal(verifiedVisualPaths["booking-portrait"], "Confident Studio Portrait with Orange Emblem .png");
  const urls = { getVerifiedUrls: async () => new Map([
    ["visibility-seo-strategy", "https://example.test/seo.webp"],
    ["work-01", "https://example.test/original.png"],
    ["work-03-detail", "https://example.test/excluded.webp"],
  ]) };
  const service = new PublicVisualService(urls, async slugs => {
    assert.equal(slugs.length, 14);
    // Project rows are still stored under the original slugs; the service maps them.
    assert.ok(slugs.includes(storageSlotId("work-01")));
    return [{ slug: storageSlotId("work-01"), liveUrl: null }];
  }, async () => ({ "work-01": { bucket: true, alt: "Saved alt with a client name" } }));
  const result = await service.get({ admin: true });
  assert.equal(result["work-03-detail"], undefined);
  assert.equal(result["work-01"].url, "https://example.test/original.png");
  assert.equal(result["work-01"].bucketChoice, "https://example.test/original.png");
  assert.equal(result["work-01"].alt, "Saved alt with a client name");
  // Visitors: no saved alt, no Storage-original link, cover through the neutral site URL.
  const visitor = await service.get();
  assert.deepEqual(visitor["work-01"], { url: "/api/site-visuals/file/work-01/original", href: null, customized: true });
  assert.ok(!JSON.stringify(visitor).includes("example.test/original") && !/iluf|huse|soltek/i.test(JSON.stringify(visitor)));
  assert.equal(result["visibility-seo-strategy"].url, "https://example.test/seo.webp");
  const unavailable = await new PublicVisualService({ getVerifiedUrls: async () => { throw Error("offline"); } }, async () => []).get();
  assert.equal(unavailable["visibility-seo-strategy"].url, undefined);
});

test("public work covers advertise only signed objects and retain the bundled fallback on missing files", async t => {
  const { managedVisualPath } = await import("../src/lib/portfolio/repositories/published-visuals.ts");
  const object = "a0000000-0000-4000-8000-000000000001.jpg";
  const path = managedVisualPath("work-01", object);
  const stored = async () => ({ "work-01": { object } });
  const storage = {
    getVerifiedUrls: async () => new Map(),
    signPublished: async paths => {
      assert.deepEqual(paths, [path]);
      return new Map(); // Storage's per-object signing failure (missing file).
    },
  };
  const missing = new PublicVisualService(storage, async () => [], stored);
  assert.equal((await missing.get())["work-01"].url, undefined);
  assert.equal(await missing.coverFile("work-01", object), null);
  const unavailableOriginal = new PublicVisualService(storage, async () => [], async () => ({ "work-01": { bucket: true } }));
  assert.equal((await unavailableOriginal.get())["work-01"].url, undefined);
  const valid = new PublicVisualService({ ...storage, signPublished: async () => new Map([[path, "https://example.test/private.jpg"]]) }, async () => [], stored);
  assert.equal((await valid.get())["work-01"].url, `/api/site-visuals/file/work-01/${object}`);
  t.mock.method(globalThis, "fetch", async url => {
    assert.equal(url, "https://example.test/private.jpg");
    return new Response("image bytes", { headers: { "content-type": "image/jpeg" } });
  });
  assert.equal((await valid.coverFile("work-01", object)).status, 200);
  assert.equal(await valid.coverFile("work-01", "b0000000-0000-4000-8000-000000000001.jpg"), null);
  assert.equal(await valid.coverFile("unknown-slot", object), null);
});

test("local replacements validate their slot, accept a blank link, and preserve separately saved covers", async () => {
  const entries = {};
  const local = new LocalVisualService({
    get: async id => entries[id] ?? {},
    save: async (id, value, upload) => {
      entries[id] = upload ? { ...value, object: "a0000000-0000-4000-8000-000000000001." + upload.extension } : value;
      return entries[id];
    },
  });
  const form = new FormData();
  form.set("intent", "save");
  form.set("slot", "unlisted");
  await assert.rejects(local.save(form), { code: "INVALID_INPUT" });
  form.set("slot", "work-01");
  form.set("alt", "Replacement cover");
  form.set("href", "javascript:alert(0)");
  await assert.rejects(local.save(form), { code: "INVALID_INPUT" });
  form.set("href", "");
  form.set("file", png(), "file.png");
  const first = await local.save(form);
  assert.match(first.url, /file\/work-01\//);
  assert.equal(first.href, null);
  form.delete("file");
  form.set("alt", "Updated alt");
  const updated = await local.save(form);
  assert.equal(updated.url, first.url);
  assert.equal(updated.alt, "Updated alt");
  form.set("source", "bucket");
  await local.save(form);
  assert.equal(entries["work-01"].bucket, true);
  assert.equal(entries["work-01"].object, undefined);
  form.set("slot", "booking-portrait");
  await assert.rejects(local.save(form), { code: "INVALID_INPUT" });
  form.set("slot", "work-01");
  form.set("intent", "restore");
  assert.deepEqual(await local.save(form), {});
  assert.deepEqual(entries["work-01"], {});
});

const project = {
  id: projectId, slug: "case-study", title: "Case Study", category_id: categoryId,
  description: null, technologies: [], cover_path: coverPath, cover_alt: "A cover",
  live_url: null, github_url: null, sort_order: 0, published_at: null,
};

const media = {
  id: mediaId, project_id: projectId, kind: "image", storage_path: galleryPath, external_url: null,
  alt_text: "Original", caption: null, sort_order: 0,
};

test("project drafts validate fields, slug, URLs and category before writing", async () => {
  const categories = new CategoryService({ findById: async id => id === categoryId ? { id, name: "Web", slug: "web" } : null });
  const service = new ProjectService({
    slugExists: async slug => slug === "used",
    create: async values => ({ ...project, ...values }),
  }, categories, {});
  await assert.rejects(service.create({ slug: "valid", title: " " }), { code: "INVALID_INPUT" });
  await assert.rejects(service.create({ slug: "Invalid Slug", title: "Example" }), { code: "INVALID_INPUT" });
  await assert.rejects(service.create({ slug: "used", title: "Example" }), { code: "DUPLICATE" });
  await assert.rejects(service.create({ slug: "valid", title: "Example", liveUrl: "http://example.com" }), { code: "INVALID_INPUT" });
  await assert.rejects(service.create({ slug: "valid", title: "Example", githubUrl: "https://github.com.evil.test" }), { code: "INVALID_INPUT" });
  await assert.rejects(service.create({ slug: "valid", title: "Example", categoryId: mediaId }), { code: "FOREIGN_KEY_CONFLICT" });
  const result = await service.create({ slug: "valid", title: " Example ", categoryId, technologies: [" Next.js ", "Next.js"] });
  assert.equal(result.title, "Example");
  assert.deepEqual(result.technologies, ["Next.js"]);
  assert.equal(result.publishedAt, null);
});

test("publishing uses the observed state, retains existing timestamps and handles conflicts", async () => {
  let current = { ...project };
  let checked = 0;
  const service = new ProjectService({
    findById: async () => current,
    setPublication: async (id, publishedAt, expected) => {
      assert.equal(id, projectId);
      assert.equal(expected.cover_path, coverPath);
      if (current.published_at !== expected.published_at) return null;
      current = { ...current, published_at: publishedAt };
      return current;
    },
  }, {}, { requireProjectCover: async () => { checked++; } });

  const published = await service.publish(projectId);
  assert.ok(Date.parse(published.publishedAt));
  assert.equal((await service.publish(projectId)).publishedAt, published.publishedAt);
  assert.equal(checked, 1);
  assert.equal((await service.unpublish(projectId)).publishedAt, null);

  const conflicting = new ProjectService({
    findById: async () => current,
    setPublication: async () => null,
  }, {}, { requireProjectCover: async () => {} });
  await assert.rejects(conflicting.publish(projectId), { code: "CONFLICT" });
});

test("project repository guards publication and cover removal in the update query", async () => {
  const calls = [];
  const query = {
    update: value => { calls.push(["update", value]); return query; },
    eq: (field, value) => { calls.push(["eq", field, value]); return query; },
    is: (field, value) => { calls.push(["is", field, value]); return query; },
    select: () => query,
    maybeSingle: async () => ({ data: project, error: null }),
  };
  const repo = new ProjectRepository({ from: () => query });
  const published = "2026-01-01T00:00:00Z";
  await repo.setPublication(projectId, published, project);
  assert.deepEqual(calls, [
    ["update", { published_at: published }], ["eq", "id", projectId],
    ["is", "published_at", null], ["eq", "cover_path", coverPath], ["eq", "cover_alt", project.cover_alt],
  ]);
  calls.length = 0;
  await repo.setCover(projectId, null, null, coverPath);
  assert.deepEqual(calls, [
    ["update", { cover_path: null, cover_alt: null }], ["eq", "id", projectId],
    ["eq", "cover_path", coverPath], ["is", "published_at", null],
  ]);
});

test("category uniqueness and pre-existing relationships give typed conflicts", async () => {
  let hasProjects = true;
  const categories = new CategoryService({
    slugExists: async () => false,
    nameExists: async (name, exceptId) => name.toLowerCase() === "brand" && !exceptId,
    update: async (id, values) => ({ id, slug: "brand", ...values }),
    hasProjects: async () => hasProjects,
    delete: async () => { throw new RepositoryError("internal details", "23503"); },
  });
  await assert.rejects(categories.create({ name: " Brand ", slug: "brand-new" }), { code: "DUPLICATE" });
  assert.equal((await categories.update(categoryId, { name: "BRAND" })).name, "BRAND");
  await assert.rejects(categories.delete(categoryId), { code: "FOREIGN_KEY_CONFLICT" });
  hasProjects = false;
  await assert.rejects(categories.delete(categoryId), { code: "FOREIGN_KEY_CONFLICT" });
});

test("site settings validate colors and email and preserve other fields", async () => {
  const row = {
    primary_color: "#000000", secondary_color: "#000000", background_color: "#000000",
    text_color: "#000000", accent_color: "#000000", muted_text_color: "#000000",
    surface_color: "#000000", public_email: "old@example.org",
  };
  const settings = new SettingsService({ getSingleton: async () => row, updateSingleton: async values => ({ ...row, ...values }) });
  assert.equal((await settings.getCurrentSettings()).publicEmail, row.public_email);
  await assert.rejects(settings.updateColors({ primaryColor: "red" }), { code: "INVALID_INPUT" });
  assert.equal((await settings.updateColors({ primaryColor: "#A1B2C3" })).primaryColor, "#a1b2c3");
  await assert.rejects(settings.updatePublicEmail("a..b@-example.org"), { code: "INVALID_INPUT" });
  assert.equal((await settings.updatePublicEmail(" New@example.org ")).publicEmail, "New@example.org");
  assert.equal((await settings.updatePublicEmail(null)).publicEmail, null);
});

test("publishing a theme writes exactly seven valid colors in one update and preserves email", async () => {
  const input = {
    primaryColor: "#ABCDEF", secondaryColor: "#123456", backgroundColor: "#ffffff",
    textColor: "#242321", accentColor: "#f2f7ff", mutedTextColor: "#64748b", surfaceColor: "#edf2f5",
  };
  const writes = [];
  const settings = new SettingsService({ updateSingleton: async values => {
    writes.push(values);
    return { ...values, public_email: "keep@example.org" };
  } });
  await assert.rejects(settings.publishColors({ primaryColor: "#112233" }), { code: "INVALID_INPUT" });
  await assert.rejects(settings.publishColors({ ...input, publicEmail: "other@example.org" }), { code: "INVALID_INPUT" });
  await assert.rejects(settings.publishColors({ ...input, accentColor: undefined }), { code: "INVALID_INPUT" });
  await assert.rejects(settings.publishColors({ ...input, accentColor: "#123" }), { code: "INVALID_INPUT" });
  await assert.rejects(settings.publishColors({ ...input, accentColor: "#112233\n" }), { code: "INVALID_INPUT" });
  assert.equal(writes.length, 0);
  assert.deepEqual(await settings.publishColors(input), {
    ...input, primaryColor: "#abcdef", publicEmail: "keep@example.org",
  });
  assert.deepEqual(writes, [{
    primary_color: "#abcdef", secondary_color: "#123456", background_color: "#ffffff",
    text_color: "#242321", accent_color: "#f2f7ff", muted_text_color: "#64748b", surface_color: "#edf2f5",
  }]);
});

test("uploads validate size, signature and association, then use distinct private Storage paths", async () => {
  const paths = [];
  const service = new MediaService({
    uploadObject: async path => { paths.push(path); },
    create: async values => ({ ...media, ...values }),
  }, { findById: async id => id === projectId ? project : null });
  await assert.rejects(service.uploadImage(projectId, { file: new Blob(["fake"], { type: "image/png" }), altText: "Fake" }), { code: "INVALID_INPUT" });
  await assert.rejects(service.uploadImage(projectId, { file: png() }), { code: "INVALID_INPUT" });
  await assert.rejects(service.uploadImage(projectId, { file: new Blob([new Uint8Array(2_000_001)], { type: "image/png" }), altText: "Too large" }), { code: "INVALID_INPUT" });
  await assert.rejects(service.uploadVideo(projectId, { file: png() }), { code: "INVALID_INPUT" });
  await assert.rejects(service.uploadImage(categoryId, { file: png(), altText: "Missing project" }), { code: "NOT_FOUND" });
  assert.equal(paths.length, 0);
  assert.equal((await service.uploadImage(projectId, { file: png(), altText: "Screenshot" })).altText, "Screenshot");
  assert.equal((await service.uploadVideo(projectId, { file: mp4(), sortOrder: 20 })).sortOrder, 20);
  assert.match(paths[0], /\/gallery\/[0-9a-f-]+\.png$/);
  assert.match(paths[1], /\/demo\/[0-9a-f-]+\.mp4$/);
});

test("failed attachment cleans up definitive failures and defers ambiguous writes", async () => {
  const removed = [];
  let errorCode = "23503";
  const service = new MediaService({
    uploadObject: async () => {},
    create: async () => { throw new RepositoryError("private operation detail", errorCode); },
    isPathReferenced: async () => false,
    removeObject: async path => { removed.push(path); },
  }, { findById: async () => project });
  await assert.rejects(service.uploadImage(projectId, { file: png(), altText: "Graphic" }),
    error => error.code === "FOREIGN_KEY_CONFLICT" && error.cleanup.status === "complete");
  assert.equal(removed.length, 1);
  errorCode = "";
  let pendingPath;
  await assert.rejects(service.uploadImage(projectId, { file: png(), altText: "Graphic" }), error => {
    pendingPath = error.cleanup.paths[0];
    return error.code === "DATABASE_FAILURE" && error.cleanup.status === "pending" && !error.message.includes("private");
  });
  assert.equal(removed.length, 1);
  assert.equal((await service.retryCleanup(projectId, [pendingPath])).status, "complete");
  assert.equal(removed.length, 2);
});

test("cover replacement, deletion and signed URLs preserve asset ownership", async () => {
  const calls = [];
  let current = { ...project };
  let row = { ...media };
  const service = new MediaService({
    uploadObject: async (path) => { calls.push(["upload", path]); },
    objectExists: async path => path === current.cover_path,
    isPathReferenced: async (_id, path) => path === current.cover_path,
    removeObject: async path => { calls.push(["remove", path]); },
    findById: async (owner, id) => owner === projectId && id === mediaId ? row : null,
    update: async (_owner, _id, values) => (row = { ...row, ...values }),
    signPath: async (path, expiry) => { calls.push(["sign", path, expiry]); return "signed"; },
  }, {
    findById: async () => current,
    setCover: async (_id, path, alt, previous) => {
      if (previous !== current.cover_path) return null;
      calls.push(["attach", path]);
      current = { ...current, cover_path: path, cover_alt: alt };
      return current;
    },
  });

  const replacement = await service.assignProjectCover(projectId, png(), "New cover");
  assert.deepEqual(calls.slice(0, 3), [["upload", replacement.cover.path], ["attach", replacement.cover.path], ["remove", coverPath]]);
  await service.requireProjectCover(projectId, replacement.cover.path, "New cover");
  assert.equal(await service.generateSignedUrl(projectId, { mediaId }), "signed");
  assert.deepEqual(calls.at(-1), ["sign", galleryPath, 300]);
  await assert.rejects(service.generateSignedUrl(categoryId, { mediaId }), { code: "NOT_FOUND" });
  assert.equal((await service.updateMediaMetadata(projectId, mediaId, { caption: "New caption" })).caption, "New caption");
  assert.equal((await service.reorderProjectMedia(projectId, mediaId, 9)).sortOrder, 9);
  await assert.rejects(service.updateMediaMetadata(projectId, mediaId, { altText: null }), { code: "INVALID_INPUT" });
  current.published_at = "2026-01-01T00:00:00Z";
  await assert.rejects(service.removeProjectCover(projectId), { code: "CONFLICT" });
  current.published_at = null;
  assert.equal((await service.removeProjectCover(projectId)).cleanup.status, "complete");
});

test("after metadata deletion, failed Storage cleanup is retryable and skips live references", async () => {
  let deleted = false;
  let fail = true;
  const service = new MediaService({
    delete: async () => { deleted = true; return media; },
    isPathReferenced: async () => false,
    removeObject: async () => {
      assert.equal(deleted, true);
      if (fail) throw new StorageRepositoryError("secret details");
    },
  }, {});
  const { cleanup } = await service.deleteMedia(projectId, mediaId);
  assert.equal(cleanup.code, "STORAGE_FAILURE");
  assert.deepEqual(cleanup.paths, [galleryPath]);
  fail = false;
  assert.equal((await service.retryCleanup(projectId, cleanup.paths)).status, "complete");
  await assert.rejects(service.retryCleanup(categoryId, cleanup.paths), { code: "INVALID_INPUT" });

  const referenced = new MediaService({
    isPathReferenced: async () => true,
    removeObject: async () => assert.fail("a referenced file must never be deleted"),
  }, {});
  assert.equal((await referenced.retryCleanup(projectId, [galleryPath])).status, "complete");
});

test("project deletion cleans up folder objects after the database delete and can request a rescan", async () => {
  let current = project;
  let fail = true;
  const deleted = [];
  const projects = {
    findById: async () => current,
    delete: async () => { current = null; return project; },
  };
  const mediaService = new MediaService({
    listObjectNames: async prefix => {
      assert.equal(current, null);
      if (prefix.endsWith("/demo") && fail) throw new StorageRepositoryError("listing");
      return prefix.endsWith("/cover") ? ["old.webp", "../invalid.webp"] : [];
    },
    isPathReferenced: async () => false,
    removeObject: async path => deleted.push(path),
  }, projects);
  const projectsService = new ProjectService(projects, {}, mediaService);
  assert.equal((await projectsService.delete(projectId)).cleanup.rescanProject, true);
  assert.deepEqual(deleted, [coverPath]);
  fail = false;
  assert.equal((await mediaService.cleanupDeletedProject(projectId)).status, "complete");
});

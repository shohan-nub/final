// Explicit opt-in: creates disposable users/content, restores settings, removes only test data.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import ts from "typescript";

assert.equal(process.env.SPARKLAB_RUN_PRODUCTION_VERIFICATION, "1", "Explicit Production test opt-in required");
assert.equal(new URL(process.env.SUPABASE_URL).hostname, "nfpvusozzjugclzbrbtw.supabase.co");
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    if (specifier.startsWith("@/")) return next(new URL("../src/" + specifier.slice(2) + ".ts", import.meta.url).href, context);
    if (specifier.startsWith(".") && !extname(specifier) && context.parentURL?.endsWith(".ts")) return next(specifier + ".ts", context);
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.endsWith(".json") && !url.includes("/node_modules/")) return { format: "module", source: "export default " + readFileSync(new URL(url), "utf8"), shortCircuit: true };
    if (!url.endsWith(".ts")) return next(url, context);
    return { format: "module", source: ts.transpileModule(readFileSync(new URL(url), "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText, shortCircuit: true };
  },
});
const { themes } = await import("../src/components/admin/themes.ts");
const { colorColumns } = await import("../src/lib/portfolio/theme.ts");
const { SettingsRepository } = await import("../src/lib/portfolio/repositories/settings.ts");
const { SettingsService } = await import("../src/lib/portfolio/services/settings.ts");
const { PublishedVisualRepository } = await import("../src/lib/portfolio/repositories/published-visuals.ts");
const url = process.env.SUPABASE_URL;
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3217";
const client = key => createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
const server = client(process.env.SUPABASE_SECRET_KEY);
const anon = client(process.env.SUPABASE_PUBLISHABLE_KEY);
const users = [], clients = [], projects = [], categories = [], objects = [];
const results = [], cleanupErrors = [];
const run = Date.now().toString(36);
const fields = "primary_color,secondary_color,background_color,text_color,accent_color,muted_text_color,surface_color,public_email,theme_design,process_colors,visual_overrides";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");
let browser, originalSettings, lastSettings;
function ok(result, label) {
  assert.equal(result.error?.code ?? null, null, label + (result.error?.code ? " [" + result.error.code + "]" : ""));
  return result.data;
}
async function settings() { return ok(await clients[0].from("site_settings").select(fields).eq("id", 1).single(), "Read settings"); }
function pass(name) { results.push({ name, passed: true }); console.log("PASS", name); }
try {
  const auth = await fetch(new URL("/auth/v1/settings", url), { headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY } }).then(r => r.json());
  assert.equal(auth.disable_signup, true); assert.equal(auth.external.email, true); assert.equal(auth.external.anonymous_users, false);
  browser = await chromium.launch({ headless: true, ...(process.platform === "win32" ? { channel: "msedge" } : {}) });
  for (let i = 0; i < 2; i++) {
    const email = `sparklab-repair-${run}-${i}@example.test`, password = randomBytes(32).toString("hex") + "Aa1!";
    const created = ok(await server.auth.admin.createUser({ email, password, email_confirm: true }), "Provision disposable user");
    users.push(created.user.id);
    const own = client(process.env.SUPABASE_PUBLISHABLE_KEY);
    ok(await own.auth.signInWithPassword({ email, password }), "Password login under closed signup"); clients.push(own);
    assert.equal(ok(await own.from("admin_profiles").select("user_id").eq("user_id", created.user.id), "Verify no profile").length, 0);
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(base + "/admin-login");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(base + "/admin", { timeout: 30000 });
    assert.equal((await page.request.get(base + "/api/admin/catalog")).status(), 200);
    await page.goto(base + "/admin/appearance");
    await page.getByRole("heading", { name: "Appearance", exact: true }).waitFor();
    await context.close();
    pass(`Manually provisioned user ${i + 1}: password login, no profile, Admin UI and cookie-authenticated API`);
  }
  originalSettings = await settings();
  lastSettings = structuredClone(originalSettings);
  for (let i = 0; i < clients.length; i++) {
    const own = clients[i], other = clients[1-i];
    const category = ok(await own.from("project_categories").insert({ name:`Repair ${run} ${i}`,slug:`repair-${run}-${i}` }).select("id").single(), "Create category"); categories.push(category.id);
    const project = ok(await own.from("projects").insert({ slug:`repair-${run}-${i}`,title:"Disposable repair verification",category_id:category.id }).select("id").single(), "Create draft"); projects.push(project.id);
    assert.equal(ok(await anon.from("projects").select("id").eq("id", project.id), "Public draft visibility").length, 0);
    const path = `projects/${project.id}/cover/${randomUUID()}.png`; objects.push(path);
    ok(await own.storage.from("portfolio-media").upload(path, png, { contentType:"image/png", upsert:false }), "Own JWT upload");
    ok(await other.storage.from("portfolio-media").upload(path, png, { contentType:"image/png", upsert:true }), "Other JWT generated-media replacement");
    const signed = ok(await other.storage.from("portfolio-media").createSignedUrl(path, 60), "Own JWT signed URL");
    const image = await fetch(signed.signedUrl); assert.equal(image.status, 200); await image.body?.cancel();
    const media = ok(await own.from("project_media").insert({ project_id:project.id,kind:"image",storage_path:path,alt_text:"Disposable test image" }).select("id").single(), "Create media");
    ok(await other.from("project_media").update({ caption:"Shared management works" }).eq("id", media.id).select("id").single(), "Other JWT updates media");
    ok(await own.from("projects").update({ cover_path:path,cover_alt:"Disposable cover",published_at:new Date().toISOString() }).eq("id", project.id).select("id").single(), "Publish under own JWT");
    assert.equal(ok(await anon.from("projects").select("id").eq("id", project.id), "Published public visibility").length, 1);
    ok(await own.from("project_categories").update({name:`Updated repair ${run} ${i}`}).eq("id", category.id).select("id").single(), "Update category");
    ok(await other.from("project_media").delete().eq("id", media.id).select("id").single(), "Delete test media");
    ok(await other.from("projects").delete().eq("id", project.id).select("id").single(), "Delete test project"); projects.splice(projects.indexOf(project.id),1);
    ok(await own.from("project_categories").delete().eq("id", category.id).select("id").single(), "Delete test category"); categories.splice(categories.indexOf(category.id),1);
    ok(await other.storage.from("portfolio-media").remove([path]), "Delete generated test object"); objects.splice(objects.indexOf(path),1);
    const service = new SettingsService(new SettingsRepository(own));
    await service.publishProcessColors({ research:{background:"#ffffff",text:"#111111"} });
    lastSettings = await settings(); assert.equal(lastSettings.process_colors.research.background, "#ffffff");
    pass(`User ${i + 1} JWT: category/project/media CRUD, publication visibility, shared Storage upload/upsert/delete/signing and Process Card persistence`);
  }
  for (const theme of themes) {
    await new SettingsService(new SettingsRepository(clients[0])).publishAppearance({ ...theme.colors,design:theme.design ?? "modern" });
    lastSettings = await settings(); assert.equal(lastSettings.theme_design, theme.design ?? "modern");
    for (const [key,column] of Object.entries(colorColumns)) assert.equal(lastSettings[column], theme.colors[key]);
  }
  pass("All seven actual theme presets, including OG, persist through the application service under a user JWT");
  assert.equal(originalSettings.visual_overrides["booking-portrait"], undefined, "Do not replace an existing published visual during testing");
  const visuals = new PublishedVisualRepository(clients[0]);
  const first = await visuals.save("booking-portrait", {alt:"Disposable repair test"}, {file:new Blob([png],{type:"image/png"}),extension:"png"});
  objects.push(`site-visuals/booking-portrait/${first.object}`); lastSettings=await settings();
  const second = await new PublishedVisualRepository(clients[1]).save("booking-portrait", {alt:"Replacement test"}, {file:new Blob([png],{type:"image/png"}),extension:"png"}, first);
  objects.push(`site-visuals/booking-portrait/${second.object}`); lastSettings=await settings();
  assert.equal(lastSettings.visual_overrides["booking-portrait"].object,second.object);
  await visuals.save("booking-portrait",{},undefined,second); lastSettings=await settings();
  assert.deepEqual(lastSettings.visual_overrides,originalSettings.visual_overrides);
  pass("Actual visual repository upload, cross-user replacement, manifest persistence and generated-object cleanup");
  assert.equal((await anon.from("project_categories").insert({name:"Forbidden",slug:`forbidden-${run}`})).error?.code,"42501");
  assert.equal((await clients[0].from("site_settings").delete().eq("id",1)).error?.code,"42501");
  assert.equal((await anon.rpc("consume_contact_rate_limit",{p_email:"a".repeat(64),p_identity:null})).error?.code,"42501");
  assert.equal((await clients[0].rpc("consume_contact_rate_limit",{p_email:"a".repeat(64),p_identity:null})).error?.code,"42501");
  assert.equal((await server.rpc("consume_contact_rate_limit",{p_email:"invalid",p_identity:null})).error?.code,"22023");
  pass("Anonymous management and ordinary JWT limiter execution denied; server-only RPC is reachable without sending email or consuming quota");
} catch (error) {
  // Keep assertions and generated identifiers out of logs if a library embeds request context.
  results.push({name:"Production integration sequence",passed:false,errorType:error.name});
  console.error("FAIL Production integration sequence:",error.name);
  process.exitCode=1;
} finally {
  await browser?.close();
  async function clean(label, operation) { try { await operation(); } catch { cleanupErrors.push(label); process.exitCode=1; } }
  if (originalSettings && clients[0]) await clean("restore original settings",async()=>{
    let update=clients[0].from("site_settings").update(originalSettings).eq("id",1);
    for (const [key,value] of Object.entries(lastSettings)) update=value===null?update.is(key,null):update.eq(key,typeof value==="object"?JSON.stringify(value):value);
    ok(await update.select("id").single(),"Restore exact original settings with concurrent-edit guard");
    assert.deepEqual(await settings(),originalSettings);
  });
  for (const id of projects) await clean("delete disposable project",async()=>ok(await clients[0].from("projects").delete().eq("id",id),"Cleanup test project"));
  for (const id of categories) await clean("delete disposable category",async()=>ok(await clients[0].from("project_categories").delete().eq("id",id),"Cleanup test category"));
  if(objects.length) await clean("remove generated test objects",async()=>ok(await server.storage.from("portfolio-media").remove(objects),"Cleanup generated test objects"));
  for (const own of clients) await clean("sign out disposable session",async()=>ok(await own.auth.signOut({scope:"local"}),"Sign out test session"));
  for (const id of users) await clean("delete disposable test user",async()=>ok(await server.auth.admin.deleteUser(id),"Delete only test-provisioned user"));
  if (process.env.SPARKLAB_SERVER_LOG) {
    const bytes = await readFile(process.env.SPARKLAB_SERVER_LOG);
    const log = bytes.toString(bytes[0]===0xff && bytes[1]===0xfe?"utf16le":"utf8");
    const passed = !/unstable value|Error: Route|blocking-prerender-current-time/.test(log);
    results.push({name:"Authenticated requests emit no Next.js prerender diagnostics",passed});
    console.log((passed?"PASS":"FAIL")+" no Next.js prerender diagnostics");
    if (!passed) process.exitCode=1;
  }
  await mkdir("test-artifacts",{recursive:true});
  await writeFile("test-artifacts/production-repair-results.json",JSON.stringify({scope:"Real Production password logins, own JWTs, Next.js UI/API, temporary CRUD and Storage tests; no email delivery",results,cleanupErrors,testUserIds:users,remainingTrackedProjects:projects,remainingTrackedCategories:categories},null,2));
  console.log(cleanupErrors.length?"FAIL test cleanup requires review":"PASS disposable test cleanup and exact original settings restoration");
}

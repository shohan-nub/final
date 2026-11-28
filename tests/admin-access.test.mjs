import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import ts from "typescript";

globalThis.__adminAccessTest = { calls: [] };
const stub = source => ({ url: "data:text/javascript," + encodeURIComponent(source), shortCircuit: true });
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/admin-access") return nextResolve(new URL("../src/lib/admin-access.ts", import.meta.url).href, context);
    if (specifier === "next/cache") return stub("export const updateTag=()=>{}; export const revalidateTag=()=>{};");
    if (specifier === "next/navigation") return stub("export const notFound=()=>{throw Error('NOT_FOUND')}; export const redirect=()=>{throw Error('REDIRECT')};");
    if (specifier === "@/lib/supabase/session") return stub("export const createRequestClient=async()=>{globalThis.__adminAccessTest.calls.push('auth');}; export const getAdminSession=async()=>{globalThis.__adminAccessTest.calls.push('session');return null};");
    if (specifier === "@/lib/portfolio/public-cache") return stub("export const publicThemeTag='theme',publicProcessColorsTag='process',publicEmailTag='email',publicVisualsTag='visual';");
    if (specifier === "@/lib/portfolio/cache-tags") return stub("export const catalogInvalidationTags=()=>[];");
    if (specifier === "@/lib/portfolio/services") return stub("export const createPortfolioManagementServices=async()=>{globalThis.__adminAccessTest.calls.push('management');return {settings:{publishAppearance:async()=>({}),publishProcessColors:async()=>({})}}};");
    if (specifier === "@/lib/portfolio/services/management-errors") return stub("export const toManagementError=()=>({message:'error'}); export class ManagementError extends Error {};");
    if (specifier === "@/lib/portfolio/admin-http") return stub("export const adminJson=(body,status=200)=>({body,status}); export const adminFailure=()=>({status:500}); export const isAdminWriteOrigin=()=>true; export const readAdminForm=async()=>new FormData();");
    if (specifier === "@/lib/portfolio/services/catalog") return stub("export const runCatalogOperation=async()=>({});");
    if (specifier === "@/lib/portfolio/services/visual-assets") return stub("export const createVisualManagementService=async()=>{globalThis.__adminAccessTest.calls.push('visuals');return null}; export class LocalVisualService {};");
    if (specifier === "@/lib/portfolio/local-preview") return stub("export const localPreviewRequestAllowed=()=>true;");
    if (specifier === "@/lib/portfolio/services/media-upload") return stub("export const mediaSizeLimit=()=>1000;");
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.startsWith(new URL("../src/", import.meta.url).href) || !url.endsWith(".ts")) return nextLoad(url, context);
    return { format: "module", source: ts.transpileModule(readFileSync(new URL(url), "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText, shortCircuit: true };
  },
});
const { isAdminAccessEnabled } = await import("../src/lib/admin-access.ts");
const { signIn, signOut } = await import("../src/app/admin-login/actions.ts");
const { publishTheme, publishProcessColors } = await import("../src/app/admin/appearance/actions.ts");
const catalog = await import("../src/app/api/admin/catalog/route.ts");
const visuals = await import("../src/app/api/admin/visuals/route.ts");
const preview = await import("../src/app/api/site-visuals/preview/route.ts");
const request = new Request("http://localhost/api", { method: "POST" });

test("flag fails closed and recognizes explicit true", () => {
  for (const value of [undefined, "false", "", "yes"]) { if (value === undefined) delete process.env.ADMIN_ACCESS_ENABLED; else process.env.ADMIN_ACCESS_ENABLED = value; assert.equal(isAdminAccessEnabled(), false); }
  process.env.ADMIN_ACCESS_ENABLED = "true"; assert.equal(isAdminAccessEnabled(), true);
});
test("disabled actions and handlers stop before authentication or management", async () => {
  process.env.ADMIN_ACCESS_ENABLED = "false"; globalThis.__adminAccessTest.calls.length = 0;
  assert.match(await signIn("", new FormData()), /temporarily unavailable/i);
  await assert.rejects(signOut(), /NOT_FOUND/);
  for (const action of [publishTheme, publishProcessColors]) assert.match((await action({})).message, /temporarily unavailable/i);
  assert.equal((await catalog.GET(request)).status, 503);
  assert.equal((await catalog.POST(request)).status, 503);
  assert.equal((await visuals.POST(request)).status, 503);
  assert.equal((await preview.POST(request)).status, 503);
  assert.deepEqual(globalThis.__adminAccessTest.calls, []);
});
test("enabled actions reach their existing management service", async () => {
  process.env.ADMIN_ACCESS_ENABLED = "true"; globalThis.__adminAccessTest.calls.length = 0;
  assert.equal((await publishTheme({})).success, true);
  assert.deepEqual(globalThis.__adminAccessTest.calls, ["management"]);
});

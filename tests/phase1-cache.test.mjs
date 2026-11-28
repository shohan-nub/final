import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import ts from "typescript";

const events = [];
globalThis.__phase1 = { events, fail: false, authenticated: true, operation: '' };
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/admin-access") return { url: "data:text/javascript,export const isAdminAccessEnabled=()=>true,adminUnavailableMessage='unavailable'", shortCircuit: true };
    if (specifier === "next/cache") return { url: "data:text/javascript,export const updateTag = tag => globalThis.__phase1.events.push('tag:' + tag); export const revalidateTag = (tag,profile) => globalThis.__phase1.events.push('tag:' + tag + ':' + profile.expire)", shortCircuit: true };
    if (specifier === "@/lib/portfolio/public-cache") return { url: "data:text/javascript,export const publicThemeTag='theme',publicProcessColorsTag='process',publicVisualsTag='visual',publicEmailTag='email'", shortCircuit: true };
    if (specifier === "@/lib/portfolio/cache-tags") return nextResolve(new URL("../src/lib/portfolio/cache-tags.ts", import.meta.url).href, context);
    if (specifier === "@/lib/portfolio/services/catalog") return { url: "data:text/javascript,export const runCatalogOperation=async()=>{globalThis.__phase1.events.push('write:catalog');if(globalThis.__phase1.fail)throw Error('failed');return {}}", shortCircuit: true };
    if (specifier === "@/lib/portfolio/services") return { url: "data:text/javascript,export const createPortfolioManagementServices = async () => globalThis.__phase1.authenticated ? { settings: { publishAppearance: async () => { globalThis.__phase1.events.push('write:theme'); if(globalThis.__phase1.fail) throw Error('failed'); return {design:'og'} }, publishProcessColors: async () => { globalThis.__phase1.events.push('write:process'); if(globalThis.__phase1.fail) throw Error('failed'); return {} } } } : null", shortCircuit: true };
    if (specifier === "@/lib/portfolio/services/management-errors") return { url: "data:text/javascript,export const toManagementError = () => ({ message: 'failed' })", shortCircuit: true };
    if (specifier === "@/lib/portfolio/admin-http") return { url: "data:text/javascript,export const adminJson = (body,status=200) => ({body,status}); export const adminFailure = () => ({status:500}); export const isAdminWriteOrigin = () => true; export const readAdminForm = async () => {const f=new FormData();f.set('operation',globalThis.__phase1.operation);return f}", shortCircuit: true };
    if (specifier === "@/lib/portfolio/services/visual-assets") return { url: "data:text/javascript,export const createVisualManagementService = async () => globalThis.__phase1.authenticated ? { save: async () => { globalThis.__phase1.events.push('write:visual'); if(globalThis.__phase1.fail) throw Error('failed') } } : null", shortCircuit: true };
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.endsWith('/src/app/admin/appearance/actions.ts') && !url.endsWith('/src/app/api/admin/visuals/route.ts') && !url.endsWith('/src/app/api/admin/catalog/route.ts') && !url.endsWith('/src/lib/portfolio/cache-tags.ts')) return nextLoad(url, context);
    return { format: 'module', source: ts.transpileModule(readFileSync(new URL(url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText, shortCircuit: true };
  },
});

const { POST: saveCatalog } = await import('../src/app/api/admin/catalog/route.ts');
for (const [operation, expected] of [
  ['publish-project', ['public-projects', 'public-categories']],
  ['update-category', ['public-categories']],
  ['update-media', ['public-project-media']],
  ['assign-cover', ['public-projects']],
  ['update-email', ['public-email']],
  ['sign-media', []],
]) {
  test(`catalog ${operation}: invalidate only after successful write`, async () => {
    globalThis.__phase1.operation = operation; globalThis.__phase1.authenticated = true; globalThis.__phase1.fail = false; events.length = 0;
    assert.equal((await saveCatalog(new Request('https://example.test', { method: 'POST' }))).status, 200);
    assert.deepEqual(events, ['write:catalog', ...expected.map(tag => `tag:${tag}:0`)]);
    globalThis.__phase1.fail = true; events.length = 0;
    assert.equal((await saveCatalog(new Request('https://example.test', { method: 'POST' }))).status, 500);
    assert.deepEqual(events, ['write:catalog']);
  });
}
const { publishTheme, publishProcessColors } = await import('../src/app/admin/appearance/actions.ts');
for (const [name, action, tag] of [['theme', publishTheme, 'theme'], ['process colors', publishProcessColors, 'process']]) {
  test(`${name}: invalidate only after a successful write`, async () => {
    events.length = 0; globalThis.__phase1.fail = false; globalThis.__phase1.authenticated = true;
    assert.equal((await action({})).success, true);
    assert.deepEqual(events, [`write:${tag}`, `tag:${tag}`]);
    events.length = 0; globalThis.__phase1.fail = true;
    assert.equal((await action({})).success, false);
    assert.deepEqual(events, [`write:${tag}`]);
    events.length = 0; globalThis.__phase1.authenticated = false;
    assert.equal((await action({})).success, false);
    assert.deepEqual(events, []);
  });
}

const { POST: saveVisual } = await import('../src/app/api/admin/visuals/route.ts');
test('visuals route: immediately expire the visual tag only after a successful write', async () => {
  events.length = 0; globalThis.__phase1.fail = false; globalThis.__phase1.authenticated = true;
  assert.equal((await saveVisual(new Request('https://example.test', { method: 'POST' }))).status, 200);
  assert.deepEqual(events, ['write:visual', 'tag:visual:0']);
  events.length = 0; globalThis.__phase1.fail = true;
  assert.equal((await saveVisual(new Request('https://example.test', { method: 'POST' }))).status, 500);
  assert.deepEqual(events, ['write:visual']);
});

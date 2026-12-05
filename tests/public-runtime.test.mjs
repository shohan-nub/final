import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import test from "node:test";
import ts from "typescript";

const nativeNext = new URL("../node_modules/next/server.js", import.meta.url).href;
globalThis.__mail = { mode: "sent", messages: [] };
globalThis.__inquiries = [];
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@/lib/backend/inquiries") return { url: "data:text/javascript," + encodeURIComponent("export async function saveInquiry(input){if(globalThis.__inquiryStorageFails)throw Error('private database detail');if(globalThis.__duplicateInquiry)return {id:'duplicate',duplicate:true,delivered:globalThis.__duplicateInquiry==='sent'};globalThis.__inquiries.push({...input,id:String(globalThis.__inquiries.length+1)});return {id:String(globalThis.__inquiries.length),duplicate:false,delivered:false}};export async function markInquiryDelivery(id,outcome){globalThis.__inquiries.find(i=>i.id===id).outcome=outcome}"), shortCircuit: true };
    if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    if (specifier === "next/server") return { url: "data:text/javascript," + encodeURIComponent(`export { NextResponse, NextRequest } from ${JSON.stringify(nativeNext)}; export const connection=async()=>{};`), shortCircuit: true };
    if (specifier === "next/cache.js") return { url: "data:text/javascript,export const cacheLife=()=>{};export const cacheTag=()=>{};", shortCircuit: true };
    if (specifier === "nodemailer") return { url: "data:text/javascript," + encodeURIComponent("export default {createTransport:()=>({sendMail:async message=>{globalThis.__mail.messages.push(message);if(globalThis.__mail.mode==='auth')throw Object.assign(Error('private provider detail'),{code:'EAUTH'});if(globalThis.__mail.mode==='failed')throw Error('private provider detail');return {accepted:['test@example.com'],rejected:[]};}})};"), shortCircuit: true };
    if (specifier === "resend") return { url: "data:text/javascript," + encodeURIComponent("export class Resend {emails={send:async message=>{globalThis.__mail.messages.push(message);return {data:{id:'mock-provider-acceptance'},error:null}}};}"), shortCircuit: true };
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

// No unit test may send a real email or make a network request.
globalThis.fetch = async () => { throw Error("Unexpected network access in unit test"); };
for (const name of Object.keys(process.env)) if (/^(SUPABASE_|SMTP_|RESEND_|CONTACT_)/.test(name)) delete process.env[name];
const guards = await import("../src/app/api/contact/request-guards.ts");
const { POST } = await import("../src/app/api/contact/route.ts");
const { proxy, config } = await import("../src/proxy.ts");
const { NextRequest } = await import("next/server");
const { repositorySettings } = await import("../src/lib/portfolio/local-content.ts");
const { defaultThemeColors } = await import("../src/lib/portfolio/theme.ts");
const { getPublishedSettings } = await import("../src/lib/portfolio/public-cache.ts");

test("repository settings preserve the existing seven layout defaults without credentials", async () => {
  const settings = await getPublishedSettings();
  for (const [name, value] of Object.entries(defaultThemeColors)) assert.equal(settings[name], value);
  assert.deepEqual(settings, repositorySettings);
  assert.deepEqual(settings.processColors, {});
});

test("homepage Markdown negotiation and discovery headers remain independent of authentication", async () => {
  assert.deepEqual(config.matcher, ["/"]);
  for (const accept of ["text/markdown", "text/html, text/markdown;q=0.7", "TEXT/MARKDOWN;Q=1"]) {
    const response = await proxy(new NextRequest("https://example.test/", { headers: { accept } }));
    assert.match(response.headers.get("content-type"), /text\/markdown/);
    assert.match(await response.text(), /SparkLab/);
    assert.match(response.headers.get("link"), /index\.md/);
    assert.match(response.headers.get("link"), /llms\.txt/);
    assert.equal(response.headers.get("vary"), "Accept");
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  for (const accept of ["text/html", "text/markdown;q=0", "text/markdown;q=invalid"]) {
    const response = await proxy(new NextRequest("https://example.test/", { headers: { accept } }));
    assert.equal(response.headers.get("x-middleware-next"), "1");
    assert.match(response.headers.get("vary"), /Accept/);
  }
});

test("contact body limits, content type, malformed JSON and honeypot reject before transport", async () => {
  const before = globalThis.__mail.messages.length;
  for (const [body, headers, expected] of [
    ['{}', { "content-type": "text/plain" }, 415],
    ['{', { "content-type": "application/json" }, 400],
    ['{}', { "content-type": "application/json", "content-length": "40000" }, 413],
    [JSON.stringify({ website: "bot" }), { "content-type": "application/json" }, 400],
    [JSON.stringify({ name: "a" }), { "content-type": "application/json" }, 400],
  ]) assert.equal((await POST(new Request("https://example.test/api/contact", { method: "POST", headers, body }))).status, expected);
  assert.equal(globalThis.__mail.messages.length, before);
});

test("contact limiter keeps per-email/IP and global caps without database configuration", () => {
  const start = Date.now() + 600000;
  for (let i = 0; i < 5; i++) assert.equal(guards.consumeLocalContactLimit("same", "ip-a", start), true);
  assert.equal(guards.consumeLocalContactLimit("same", "ip-a", start), false);
  assert.equal(guards.consumeLocalContactLimit("other", "ip-a", start), false);
  assert.equal(guards.consumeLocalContactLimit("same", "ip-a", start + 60000), true);
  for (let i = 0; i < 50; i++) assert.equal(guards.consumeLocalContactLimit("unique-" + i, null, start + 120000), true);
  assert.equal(guards.consumeLocalContactLimit("one-more", null, start + 120000), false);
  assert.equal(guards.trustedContactAddress(new Headers({ "x-forwarded-for": "1.2.3.4" })), null);
});

test("contact SMTP success, provider failures, escaping and rate limit use the real route with mocked transport", async () => {
  Object.assign(process.env, { SMTP_HOST: "smtp.example.test", SMTP_PORT: "465", SMTP_SECURE: "true", SMTP_USER: "sender@example.test", SMTP_PASS: "mock-only-password", CONTACT_TO_EMAIL: "recipient@example.test" });
  let counter = 0;
  const request = email => new Request("https://example.test/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "project-inquiry", name: "<Test Person>", email, subject: "Test project", service: "website-design", message: "<script>private inquiry</script>" }) });
  const sent = await POST(request("accepted@example.test"));
  assert.equal(sent.status, 200);
  assert.deepEqual(await sent.json(), { success: true });
  assert.equal(globalThis.__inquiries.at(-1).outcome, "sent");
  const message = globalThis.__mail.messages.at(-1);
  assert.equal(message.to, "recipient@example.test");
  assert.equal(message.replyTo.address, "accepted@example.test");
  assert.ok(message.html.includes("&lt;script&gt;"));
  assert.ok(!message.html.includes("<script>"));
  const originalError = console.error;
  console.error = () => {};
  try {
    for (const [mode, status] of [["auth", 503], ["failed", 502]]) {
      globalThis.__mail.mode = mode;
      const response = await POST(request("failure" + counter++ + "@example.test"));
      assert.equal(response.status, status);
      assert.equal(globalThis.__inquiries.at(-1).outcome, "failed");
      assert.ok(!(await response.text()).includes("private provider detail"));
    }
  } finally { console.error = originalError; globalThis.__mail.mode = "sent"; }
  const before = globalThis.__mail.messages.length;
  for (let i = 0; i < 5; i++) assert.equal((await POST(request("limited@example.test"))).status, 200);
  assert.equal((await POST(request("limited@example.test"))).status, 429);
  assert.equal(globalThis.__mail.messages.length, before + 5);
});

test("contact storage failure rejects before email and does not expose database details", async () => {
  globalThis.__inquiryStorageFails = true;
  const before = globalThis.__mail.messages.length;
  try {
    const response = await POST(new Request("https://example.test/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Local Test", email: "storage-failure@example.test", subject: "Storage failure test", message: "Mocked storage only." }) }));
    assert.equal(response.status, 503);
    assert.ok(!(await response.text()).includes("private database detail"));
    assert.equal(globalThis.__mail.messages.length, before);
  } finally { globalThis.__inquiryStorageFails = false; }
});

test("duplicate inquiries do not send again or report undelivered persistence as success", async () => {
  const before=globalThis.__mail.messages.length;
  try {
    for(const [state,status] of [["sent",200],["not-sent",409]]){
      globalThis.__duplicateInquiry=state;
      const response=await POST(new Request("https://example.test/api/contact",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"Local Test",email:"duplicate-"+state+"@example.test",subject:"Duplicate check",message:"Mocked duplicate check."})}));
      assert.equal(response.status,status);
    }
    assert.equal(globalThis.__mail.messages.length,before);
  } finally { delete globalThis.__duplicateInquiry; }
});

test("contact retains the Resend alternative and honest unconfigured response", async () => {
  const request = email => new Request("https://example.test/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Local Test", email, subject: "Regression only", message: "No email is sent." }) });
  delete process.env.SMTP_PASS;
  process.env.RESEND_API_KEY = "mock-only-key";
  process.env.CONTACT_FROM_EMAIL = "sender@example.test";
  const sent = await POST(request("alternative@example.test"));
  assert.equal(sent.status, 200);
  assert.equal(globalThis.__mail.messages.at(-1).replyTo, "alternative@example.test");
  delete process.env.RESEND_API_KEY;
  const originalError = console.error;
  console.error = () => {};
  try { assert.equal((await POST(request("unconfigured@example.test"))).status, 503); }
  finally { console.error = originalError; }
});

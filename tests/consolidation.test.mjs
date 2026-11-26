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


const { readInquiryJson, InquiryRequestError, maxInquiryBytes, contactRecipient, trustedContactAddress,
  contactRateKeys, consumeLocalContactLimit, allowContactInquiry } = await import("../src/app/api/contact/request-guards.ts");

const jsonRequest = body => new Request("https://example.test/api/contact", {
  method: "POST", headers: { "content-type": "application/json" }, body,
});

test("contact parsing bounds actual streamed bytes without relying on content-length", async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(maxInquiryBytes)); controller.enqueue(new Uint8Array(1)); },
    cancel() { cancelled = true; },
  });
  const request = new Request("https://example.test", {
    method: "POST", headers: { "content-type": "application/json" }, body: stream, duplex: "half",
  });
  await assert.rejects(readInquiryJson(request), { status: 413 });
  assert.equal(cancelled, true);
  assert.deepEqual(await readInquiryJson(jsonRequest('{"name":"A"}')), { name: "A" });
  await assert.rejects(readInquiryJson(jsonRequest("invalid")), { status: 400 });
  await assert.rejects(readInquiryJson(new Request("https://example.test", { method: "POST", body: "{}" })), { status: 415 });
  await assert.rejects(readInquiryJson(new Request("https://example.test", {
    method: "POST", headers: { "content-type": "application/json" }, body: new Uint8Array([255]),
  })), { status: 400 });
});

test("recipient configuration preserves the original default and accepts only one address", () => {
  assert.equal(contactRecipient(""), "heysparklab@gmail.com");
  assert.equal(contactRecipient("  inbox@example.test  "), "inbox@example.test");
  assert.throws(() => contactRecipient("a@example.test,b@example.test"), InquiryRequestError);
  assert.throws(() => contactRecipient("a@example.test\r\nBcc: other@example.test"), InquiryRequestError);
});

test("forwarded IPs are ignored unless an explicitly trusted edge header is configured", () => {
  const headers = new Headers({ "x-forwarded-for": "192.0.2.1", "x-real-ip": "192.0.2.2" });
  assert.equal(trustedContactAddress(headers, ""), null);
  assert.equal(trustedContactAddress(headers, "x-forwarded-for"), null);
  assert.equal(trustedContactAddress(headers, "x-real-ip"), "192.0.2.2");
  headers.set("x-real-ip", "192.0.2.2, 192.0.2.3");
  assert.equal(trustedContactAddress(headers, "x-real-ip"), null);
});

test("rate identities are private, normalized, and the development limiter shares email budgets across IPs", () => {
  const a = contactRateKeys(" Person@Example.test ", "192.0.2.1", "test-key");
  const b = contactRateKeys("person@example.test", "192.0.2.2", "test-key");
  assert.equal(a.email, b.email);
  assert.match(a.email, /^[0-9a-f]{64}$/);
  assert.notEqual(a.identity, b.identity);
  for (let i = 0; i < 5; i++) assert.equal(consumeLocalContactLimit(a.email, null, 60_000), true);
  assert.equal(consumeLocalContactLimit(b.email, b.identity, 60_000), false);
  assert.equal(consumeLocalContactLimit(a.email, null, 120_000), true);
});

test("production contact requests use the shared RPC and fail closed without a usable limiter", async t => {
  const saved = { ...process.env };
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
    for (const key of ["NODE_ENV", "SUPABASE_URL", "SUPABASE_SECRET_KEY"]) {
      if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    }
  });
  process.env.NODE_ENV = "production";
  process.env.SUPABASE_URL = "https://project.example.test";
  process.env.SUPABASE_SECRET_KEY = "unit-test-server-key";
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls++;
    assert.equal(new URL(url).pathname, "/rest/v1/rpc/consume_contact_rate_limit");
    assert.equal(options.method, "POST");
    assert.match(JSON.parse(options.body).p_email, /^[0-9a-f]{64}$/);
    assert.equal(JSON.parse(options.body).p_identity, null);
    return Response.json(false);
  };
  assert.equal(await allowContactInquiry(jsonRequest("{}"), "person@example.test"), false);
  assert.equal(calls, 1);
  globalThis.fetch = async () => new Response(null, { status: 503 });
  await assert.rejects(allowContactInquiry(jsonRequest("{}"), "person@example.test"), { status: 503 });
  delete process.env.SUPABASE_SECRET_KEY;
  await assert.rejects(allowContactInquiry(jsonRequest("{}"), "person@example.test"), { status: 503 });
});

// Diagnoses the longest main-thread tasks during page load on an emulated phone
// (375x812, 4x CPU throttle): records a Chrome trace and lists what each long task contains.
// Usage: node tests/load-longtask-trace.mjs [/path]
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const path = process.argv[2] || "/";
const browser = await chromium.launch({ channel: "chrome", args: process.env.TRACE_GPU === "0" ? ["--disable-gpu"] : [] });
const context = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
// TRACE_CSS injects experimental CSS before any page script (for A/B tests without a rebuild).
if (process.env.TRACE_CSS) await page.addInitScript(css => { document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = css; document.head.append(s); }); new MutationObserver((_, o) => { if (document.head) { const s = document.createElement("style"); s.textContent = css; document.head.append(s); o.disconnect(); } }).observe(document, { childList: true, subtree: true }); }, process.env.TRACE_CSS);
// TRACE_BLOCK aborts matching requests (regex), to find which resource causes a task.
if (process.env.TRACE_BLOCK) await page.route(new RegExp(process.env.TRACE_BLOCK), route => route.abort());
const cdp = await context.newCDPSession(page);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.TRACE_CPU || 4) });
const chunks = [];
cdp.on("Tracing.dataCollected", ({ value }) => chunks.push(...value));
const done = new Promise(resolve => cdp.once("Tracing.tracingComplete", resolve));
const startTrace = () => cdp.send("Tracing.start", { categories: "devtools.timeline,disabled-by-default-devtools.timeline,toplevel,v8.execute,blink,cc,gpu,disabled-by-default-devtools.timeline.frame", transferMode: "ReportEvents" });
// TRACE_SCROLL=1 traces a full-page wheel scroll after load instead of the load itself.
if (process.env.TRACE_SCROLL) {
  await page.goto(base + path, { waitUntil: "load" });
  await page.waitForTimeout(3000);
  await startTrace();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 120) { await page.mouse.wheel(0, 120); await page.waitForTimeout(16); }
  await page.waitForTimeout(800);
} else {
  await startTrace();
  await page.goto(base + path, { waitUntil: "load" });
  await page.waitForTimeout(6000);
}
await cdp.send("Tracing.end");
await done;
await browser.close();

const threads = new Map();
for (const e of chunks) if (e.ph === "M" && e.name === "thread_name") threads.set(e.pid + ":" + e.tid, e.args.name);
const main = [...threads].filter(([, n]) => n === "CrRendererMain").map(([k]) => k);
const byThread = key => chunks.filter(e => e.pid + ":" + e.tid === key && e.ph === "X");
const mainKey = main.sort((a, b) => byThread(b).length - byThread(a).length)[0];
const events = byThread(mainKey);
const t0 = Math.min(...events.map(e => e.ts));
const paints = chunks.filter(e => ["firstPaint", "firstContentfulPaint", "largestContentfulPaint::Candidate"].includes(e.name)).map(e => `${e.name}@${Math.round((e.ts - t0) / 1000)}`);
console.log("paint marks:", paints.slice(0, 5).join(" "));
const tasks = events.filter(e => e.name === "RunTask" && e.dur > Number(process.env.TRACE_MIN_MS || 50) * 1000).sort((a, b) => b.dur - a.dur).slice(0, Number(process.env.TRACE_TOP || 6));
for (const task of tasks) {
  const inside = events.filter(e => e !== task && e.ts >= task.ts && e.ts + e.dur <= task.ts + task.dur);
  const totals = new Map();
  for (const e of inside) totals.set(e.name, (totals.get(e.name) || 0) + e.dur);
  const top = [...totals].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([n, d]) => `${n}=${Math.round(d / 1000)}ms`);
  const scripts = inside.filter(e => e.name === "FunctionCall" || e.name === "EvaluateScript").map(e => `${(e.args?.data?.url || "").split("/").pop()}:${e.args?.data?.functionName || ""}=${Math.round(e.dur / 1000)}`).slice(0, 6);
  console.log(`task @${Math.round((task.ts - t0) / 1000)}ms ${Math.round(task.dur / 1000)}ms\n  ${top.join(", ")}\n  scripts: ${scripts.join(", ")}`);
}

// What the other threads do while the longest task runs (e.g. a main thread blocked on the compositor).
if (process.env.TRACE_THREADS) {
  const task = tasks[0];
  for (const [key, name] of threads) {
    if (key === mainKey) continue;
    const inside = chunks.filter(e => e.pid + ":" + e.tid === key && e.ph === "X" && e.ts < task.ts + task.dur && e.ts + (e.dur || 0) > task.ts);
    if (!inside.length) continue;
    const totals = new Map();
    for (const e of inside) totals.set(e.name, (totals.get(e.name) || 0) + (e.dur || 0));
    const top = [...totals].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([n, d]) => `${n}=${Math.round(d / 1000)}ms`);
    console.log(`  [${name}] ${top.join(", ")}`);
  }
}

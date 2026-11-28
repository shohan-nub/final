// Main-thread and raster breakdown while scrolling through the home workflow section only
// (375x812, 4x CPU). Prints time per trace event category plus style-recalc element counts.
// Usage: node tests/workflow-scroll-breakdown.mjs [css-to-inject]
import { chromium } from "playwright";
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const css = process.argv[2] || "";
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
if (css) await page.addInitScript(css => { const add = () => { const s = document.createElement("style"); s.textContent = css; document.documentElement.append(s); }; if (document.documentElement) add(); else document.addEventListener("readystatechange", add, { once: true }); }, css);
const cdp = await context.newCDPSession(page);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.goto(base + "/", { waitUntil: "load" });
await page.waitForTimeout(2500);
const { top, bottom } = await page.evaluate(() => { const r = document.querySelector("#experiences").getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY }; });
await page.evaluate(y => scrollTo(0, y), top - 900); await page.waitForTimeout(2500);
const chunks = []; cdp.on("Tracing.dataCollected", ({ value }) => chunks.push(...value));
const done = new Promise(r => cdp.once("Tracing.tracingComplete", r));
await cdp.send("Tracing.start", { categories: "devtools.timeline,disabled-by-default-devtools.timeline,toplevel,v8.execute,blink,cc,gpu", transferMode: "ReportEvents" });
let y = top - 900; while (y < bottom) { await page.mouse.wheel(0, 120); y += 120; await page.waitForTimeout(16); }
await page.waitForTimeout(800);
await cdp.send("Tracing.end"); await done; await browser.close();
const threads = new Map(); for (const e of chunks) if (e.ph === "M" && e.name === "thread_name") threads.set(e.pid + ":" + e.tid, e.args.name);
const count = k => chunks.filter(e => e.pid + ":" + e.tid === k).length;
const mainKey = [...threads].filter(([, n]) => n === "CrRendererMain").map(([k]) => k).sort((a, b) => count(b) - count(a))[0];
const sum = (filter) => { const m = new Map(); for (const e of chunks) if (e.ph === "X" && filter(e)) m.set(e.name, (m.get(e.name) || 0) + e.dur / 1000); return m; };
const main = sum(e => e.pid + ":" + e.tid === mainKey);
const pick = ["RunTask", "UpdateLayoutTree", "Layout", "PrePaint", "Paint", "Layerize", "FunctionCall", "FireAnimationFrame", "EventDispatch", "HitTest", "LayoutView::HitTest", "ParseHTML", "Decode Image", "MinorGC", "MajorGC", "ScheduleStyleRecalculation"];
console.log("main thread ms:", pick.filter(n => main.get(n)).map(n => `${n}=${Math.round(main.get(n))}`).join(" "));
const workers = sum(e => /CompositorTileWorker|Compositor$|CrGpuMain|VizCompositor/.test(threads.get(e.pid + ":" + e.tid) || ""));
console.log("raster/gpu ms:", ["RasterTask", "ImageDecodeTask", "GpuRasterBuffer::Playback", "GPUTask", "Graphics.Pipeline", "DrawAndSwap", "Display::DrawAndSwap"].filter(n => workers.get(n)).map(n => `${n}=${Math.round(workers.get(n))}`).join(" "));
const recalcs = chunks.filter(e => e.pid + ":" + e.tid === mainKey && e.name === "UpdateLayoutTree" && e.ph === "X");
const counts = recalcs.map(e => e.args?.elementCount ?? e.args?.data?.elementCount ?? 0).filter(Boolean).sort((a, b) => b - a);
console.log(`style recalcs: ${recalcs.length}, elements (max/median): ${counts[0] ?? "-"} / ${counts[Math.floor(counts.length / 2)] ?? "-"}`);
const scripts = new Map(); for (const e of chunks) if (e.pid + ":" + e.tid === mainKey && e.name === "FunctionCall" && e.ph === "X") { const d = e.args?.data || {}; const k = (d.url || "").split("/").pop() + ":" + (d.functionName || "?"); scripts.set(k, (scripts.get(k) || 0) + e.dur / 1000); }
console.log("top scripts:", [...scripts].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k}=${Math.round(v)}`).join(" "));
const frames = chunks.filter(e => e.name === "PipelineReporter" && e.ph === "b").length;
const dropped = chunks.filter(e => e.name === "PipelineReporter" && e.ph === "b" && /DROPPED|STATE_DROPPED/.test(JSON.stringify(e.args))).length;
console.log(`pipeline frames: ${frames}, dropped: ${dropped}`);
const reactCalls = chunks.filter(e => e.pid + ":" + e.tid === mainKey && e.name === "FunctionCall" && e.ph === "X" && /9826/.test(e.args?.data?.url || "")).map(e => e.dur / 1000).sort((a, b) => b - a);
console.log(`React scheduler calls: ${reactCalls.length}, >50ms: ${reactCalls.filter(d => d > 50).length} totalling ${Math.round(reactCalls.filter(d => d > 50).reduce((a, b) => a + b, 0))} ms, top: ${reactCalls.slice(0, 8).map(Math.round).join(", ")}`);
const rafs = chunks.filter(e => e.pid + ":" + e.tid === mainKey && e.name === "FireAnimationFrame" && e.ph === "X");
console.log(`rAF callbacks: ${rafs.length}, total ${Math.round(rafs.reduce((a, e) => a + e.dur / 1000, 0))} ms`);

// Local Chrome profiling for the pinned five-card workflow section.
// Usage: TEST_BASE_URL=http://127.0.0.1:3240 WORKFLOW_PERF_PHASE=before node tests/workflow-perf-trace.mjs
// Results are emulated-device diagnostics (CPU throttling, headless GPU), not physical-device numbers.
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const phase = process.env.WORKFLOW_PERF_PHASE || "after";
const runs = Number(process.env.WORKFLOW_PERF_RUNS || 3);
const throttle = Number(process.env.WORKFLOW_PERF_CPU || 4);
const dir = resolve("test-artifacts/workflow-perf", phase);
const all = [
  [768, 1024], [820, 1180], [1024, 768], [1180, 820],
  [1280, 720], [1366, 768], [1440, 900],
  [360, 800], [390, 844], [430, 932],
];
const only = process.env.WORKFLOW_PERF_VIEWPORTS?.split(",");
const sizes = all.filter(([w, h]) => !only || only.includes(w + "x" + h));
const categories = [
  "devtools.timeline", "disabled-by-default-devtools.timeline", "v8.execute", "toplevel", "blink.user_timing",
].join(",");
await mkdir(dir, { recursive: true });

const round = value => Math.round(value * 10) / 10;

function analyseTrace(parsed, window) {
  const events = parsed.traceEvents || [];
  const names = new Map();
  for (const e of events) if (e.ph === "M" && e.name === "thread_name" && e.args?.name === "CrRendererMain") names.set(e.pid + ":" + e.tid, true);
  const counts = new Map();
  for (const e of events) { const key = e.pid + ":" + e.tid; if (names.has(key)) counts.set(key, (counts.get(key) || 0) + 1); }
  const main = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const list = events.filter(e => e.pid + ":" + e.tid === main && e.ph === "X" && e.dur >= 0 && e.ts >= window.start && e.ts <= window.end);
  const sum = name => list.filter(e => e.name === name).reduce((total, e) => total + e.dur, 0) / 1000;
  const nested = list.filter(e => e.name === "RunTask" || e.name === "ThreadControllerImpl::RunTask");
  // Chrome nests scheduler tasks; keep only the outermost so time is not counted twice.
  const tasks = nested.filter(t => !nested.some(o => o !== t && t.ts >= o.ts && t.ts + t.dur <= o.ts + o.dur && o.dur > t.dur));
  const scripts = list.filter(e => ["FunctionCall", "EvaluateScript", "TimerFire", "FireAnimationFrame", "EventDispatch", "v8.callFunction", "V8.Execute"].includes(e.name));
  const inside = e => scripts.some(s => e.ts >= s.ts && e.ts + e.dur <= s.ts + s.dur);
  const layouts = list.filter(e => e.name === "Layout");
  const styles = list.filter(e => e.name === "UpdateLayoutTree");
  const forcedLayouts = layouts.filter(inside);
  const forcedStyles = styles.filter(inside);
  const bySource = new Map();
  for (const e of list.filter(e => e.name === "FunctionCall")) {
    const data = e.args?.data ?? {};
    const url = (data.url || "").replace(/^.*\/_next\/static\/chunks\//, "") || "(native)";
    const key = url + " " + (data.functionName || "");
    bySource.set(key, (bySource.get(key) || 0) + e.dur / 1000);
  }
  return {
    mainThreadBusyMs: round(tasks.reduce((t, e) => t + e.dur, 0) / 1000),
    longTasks: tasks.filter(e => e.dur > 50000).length,
    longTaskMs: round(tasks.filter(e => e.dur > 50000).reduce((t, e) => t + e.dur - 50000, 0) / 1000),
    // Only outermost script events, so nested calls are not double counted.
    scriptMs: round(scripts.filter(s => !scripts.some(o => o !== s && s.ts >= o.ts && s.ts + s.dur <= o.ts + o.dur && o.dur > s.dur))
      .reduce((t, e) => t + e.dur, 0) / 1000),
    styleRecalcMs: round(sum("UpdateLayoutTree")), styleRecalcCount: styles.length,
    layoutMs: round(sum("Layout")), layoutCount: layouts.length,
    forcedLayoutCount: forcedLayouts.length, forcedLayoutMs: round(forcedLayouts.reduce((t, e) => t + e.dur, 0) / 1000),
    forcedStyleCount: forcedStyles.length, forcedStyleMs: round(forcedStyles.reduce((t, e) => t + e.dur, 0) / 1000),
    paintMs: round(sum("Paint")), prePaintMs: round(sum("PrePaint")), layerizeMs: round(sum("Layerize") + sum("UpdateLayer") + sum("CompositeLayers")),
    hitTestMs: round(sum("HitTest")),
    topScripts: [...bySource.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => [k, round(v)]),
  };
}

async function sweep(page, duration) {
  // Forward through the pinned range, hold on the showreel, then reverse back to the first card.
  return page.evaluate(async duration => {
    const track = document.querySelector(".workflow-track");
    const top = track.getBoundingClientRect().top + scrollY;
    const range = track.offsetHeight - track.firstElementChild.offsetHeight;
    const intervals = [];
    const sequence = [];
    const long = [];
    const observer = new PerformanceObserver(list => list.getEntries().forEach(e => long.push(e.duration)));
    try { observer.observe({ type: "longtask", buffered: false }); } catch { /* unsupported */ }
    const begin = performance.now();
    let last = begin;
    const total = duration * 2 + 600;
    for (;;) {
      const now = await new Promise(requestAnimationFrame);
      intervals.push(now - last);
      last = now;
      const t = now - begin;
      if (t > total) break;
      const f = t < duration ? t / duration : t < duration + 600 ? 1 : 1 - (t - duration - 600) / duration;
      scrollTo({ top: top + range * Math.max(0, Math.min(1, f)), behavior: "instant" });
      const active = document.querySelector(".workflow-track [data-workflow-active]");
      const id = active ? active.dataset.processCard ?? "video" : "none";
      if (sequence[sequence.length - 1] !== id) sequence.push(id);
    }
    observer.disconnect();
    intervals.shift();
    const sorted = [...intervals].sort((a, b) => a - b);
    return {
      range, frames: intervals.length, elapsedMs: Math.round(performance.now() - begin),
      p50: sorted[Math.floor(sorted.length * .5)], p95: sorted[Math.floor(sorted.length * .95)], max: sorted[sorted.length - 1],
      over50: intervals.filter(x => x > 50).length, over100: intervals.filter(x => x > 100).length,
      longTasks: long.length, sequence,
    };
  }, duration);
}

const browser = await chromium.launch({ channel: "chrome" });
const results = [];
try {
  for (const [width, height] of sizes) {
    const label = width + "x" + height;
    const touch = width <= 1180;
    for (let run = 1; run <= runs; run++) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      const row = { viewport: label, run, errors };
      try {
        await page.goto(base, { waitUntil: "load" });
        await page.locator(".workflow-track").evaluate(el => scrollTo({ top: el.getBoundingClientRect().top + scrollY, behavior: "instant" }));
        await page.locator(".workflow-track[data-stack-ready]").waitFor({ timeout: 20000 });
        // Warm pass: mounts every deferred visual and attaches the video before measuring.
        await sweep(page, 1500);
        await page.waitForTimeout(1200);
        const cdp = await context.newCDPSession(page);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
        await browser.startTracing(page, { categories: categories.split(",") });
        row.sweep = await sweep(page, 3000);
        const trace = (await browser.stopTracing()).toString("utf8");
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
        // The trace only spans the sweep, so its own task extent is the measurement window.
        const parsed = JSON.parse(trace);
        const marks = parsed.traceEvents.filter(e => e.ph === "X" && e.name === "RunTask");
        const window = { start: Math.min(...marks.map(e => e.ts)), end: Math.max(...marks.map(e => e.ts + e.dur)) };
        row.trace = analyseTrace(parsed, window);
        if (process.env.WORKFLOW_PERF_PARK) {
          // Idle cost of each settled card: decorative Motion Brew work with no scrolling.
          row.park = {};
          await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
          const settled = (process.env.WORKFLOW_PERF_STOPS || "0.02,0.2,0.42,0.64,0.99").split(",").map(Number);
          for (const [index, stop] of settled.entries()) {
            await page.evaluate(stop => { const t = document.querySelector(".workflow-track"); scrollTo({ top: t.getBoundingClientRect().top + scrollY + (t.offsetHeight - t.firstElementChild.offsetHeight) * stop, behavior: "instant" }); }, stop);
            await page.waitForTimeout(1500);
            await browser.startTracing(page, { categories: categories.split(",") });
            const frames = await page.evaluate(async () => {
              const out = []; let last = performance.now(); const end = last + 2000;
              while (last < end) { const now = await new Promise(requestAnimationFrame); out.push(now - last); last = now; }
              out.shift(); out.sort((a, b) => a - b);
              return { frames: out.length, p95: out[Math.floor(out.length * .95)] };
            });
            const parsed = JSON.parse((await browser.stopTracing()).toString("utf8"));
            const marks = parsed.traceEvents.filter(e => e.ph === "X" && e.name === "RunTask");
            const t = analyseTrace(parsed, { start: Math.min(...marks.map(e => e.ts)), end: Math.max(...marks.map(e => e.ts + e.dur)) });
            const active = await page.evaluate(() => document.querySelector(".workflow-track [data-workflow-active]")?.dataset.processCard ?? "video");
            row.park[index + ":" + active] = { ...frames, busyMs: t.mainThreadBusyMs, scriptMs: t.scriptMs, styleMs: t.styleRecalcMs, paintMs: t.paintMs, topScripts: t.topScripts.slice(0, 4) };
          }
          await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
          console.log("park", label, JSON.stringify(Object.fromEntries(Object.entries(row.park).map(([k, v]) => [k, [v.frames, round(v.p95), v.busyMs]]))));
        }
        row.scrollDistance = await page.locator(".workflow-track").evaluate(el => el.offsetHeight - el.firstElementChild.offsetHeight);
        row.video = await page.locator(".project-showreel").evaluate(v => ({ src: !!v.currentSrc, paused: v.paused, readyState: v.readyState }));
        if (run === 1) await writeFile(join(dir, label + ".trace.json"), trace);
        console.log(phase, label, "run", run, "p95", round(row.sweep.p95), "busy", row.trace.mainThreadBusyMs, "style", row.trace.styleRecalcMs, "layout", row.trace.layoutMs, "forced", row.trace.forcedLayoutCount);
      } catch (error) {
        row.error = error.message;
        console.log("ERROR", label, run, error.message);
      } finally {
        results.push(row);
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
  const summary = {};
  for (const row of results.filter(r => r.sweep)) {
    const s = (summary[row.viewport] ??= { runs: [] });
    s.runs.push(row);
  }
  for (const [label, s] of Object.entries(summary)) {
    const median = pick => { const v = s.runs.map(pick).sort((a, b) => a - b); return round(v[Math.floor(v.length / 2)]); };
    summary[label] = {
      scrollDistance: s.runs[0].scrollDistance,
      p50: median(r => r.sweep.p50), p95: median(r => r.sweep.p95), max: median(r => r.sweep.max),
      frames: median(r => r.sweep.frames), over50: median(r => r.sweep.over50), over100: median(r => r.sweep.over100),
      longTasks: median(r => r.trace.longTasks), longTaskMs: median(r => r.trace.longTaskMs),
      mainThreadBusyMs: median(r => r.trace.mainThreadBusyMs), scriptMs: median(r => r.trace.scriptMs),
      styleRecalcMs: median(r => r.trace.styleRecalcMs), layoutMs: median(r => r.trace.layoutMs),
      forcedLayoutCount: median(r => r.trace.forcedLayoutCount), forcedLayoutMs: median(r => r.trace.forcedLayoutMs),
      paintMs: median(r => r.trace.paintMs), sequence: s.runs[0].sweep.sequence.join(">"),
    };
  }
  await writeFile(join(dir, "results.json"), JSON.stringify({ phase, throttle, runs, results, summary }, null, 2));
  console.table(summary);
}

import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3233";
const dir = new URL("../test-artifacts/five-card/" + (process.env.WORKFLOW_ARTIFACT_RUN || "final") + "/", import.meta.url);
const sizes = [
  [1280, 720], [1366, 768], [1440, 900], [1536, 864], [1920, 1080],
  [768, 1024], [820, 1180], [1024, 768], [1180, 820],
  [320, 700], [360, 800], [375, 812], [390, 844], [430, 932],
];
const active = ".workflow-track [data-workflow-active]";
const stages = ["research", "strategy", "design", "launch", "video"];
const stops = [.01, .205, .41, .615, .99];
const browser = await chromium.launch({ channel: "chrome" });
const results = [];
await mkdir(dir, { recursive: true });

async function position(page, progress) {
  await page.evaluate(progress => {
    const track = document.querySelector(".workflow-track");
    const section = track.firstElementChild;
    scrollTo({
      top: scrollY + track.getBoundingClientRect().top + (track.offsetHeight - section.offsetHeight) * progress,
      behavior: "instant",
    });
  }, progress);
}

async function settle(page, stage) {
  await page.waitForFunction(({ active, stage }) => {
    const panel = document.querySelector(active);
    return panel && (panel.dataset.processCard ?? "video") === stage;
  }, { active, stage });
  await page.waitForTimeout(160);
}

async function videoFrames(page) {
  return page.locator(".project-showreel").evaluate(video => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Showreel stopped producing frames")), 8000);
    video.requestVideoFrameCallback((_, first) => {
      video.requestVideoFrameCallback((_, second) => {
        clearTimeout(timer);
        resolve({ first: first.mediaTime, second: second.mediaTime });
      });
    });
  }));
}

try {
  for (const [width, height] of sizes) {
    const label = width + "x" + height;
    if (process.env.WORKFLOW_VIEWPORT && process.env.WORKFLOW_VIEWPORT !== label) continue;
    const touch = width <= 1180;
    const context = await browser.newContext({
      viewport: { width, height }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch,
    });
    const page = await context.newPage();
    const result = { viewport: label, stages: [], errors: [] };
    page.on("pageerror", error => result.errors.push(error.message));
    try {
      assert.equal((await page.goto(base, { waitUntil: "domcontentloaded" })).status(), 200);
      assert.equal(await page.locator(".project-showreel").getAttribute("src"), null);
      await page.locator(".workflow-track").evaluate(el => scrollTo({
        top: el.getBoundingClientRect().top + scrollY,
        behavior: "instant",
      }));
      await page.locator(".workflow-track[data-stack-ready]").waitFor();
      result.scrollDistance = await page.locator(".workflow-track").evaluate(el => el.offsetHeight - el.firstElementChild.offsetHeight);
      assert.ok(result.scrollDistance / height < 1.7);
      for (const [index, stage] of stages.entries()) {
        if (index === 4) {
          // Stopping mid-entrance snaps forward, so sample the entry frames before the snap.
          await position(page, .78);
          const entryWidth = await page.evaluate(async () => {
            const reel = document.querySelector(".workflow-showreel");
            let min = Infinity;
            const end = performance.now() + 260;
            while (performance.now() < end) { await new Promise(requestAnimationFrame); min = Math.min(min, reel.getBoundingClientRect().width); }
            return min;
          });
          await settle(page, "video");
          const card = await page.locator(".capability-stack").boundingBox();
          assert.ok(Math.abs(entryWidth - card.width) < width * .05, "showreel should enter at card width");
          await page.screenshot({ path: new URL(label + "-video-entry.png", dir).pathname.replace(/^\/([A-Za-z]:)/, "$1") });
        }
        await position(page, stops[index]);
        await settle(page, stage);
        const panel = page.locator(active);
        const rect = await panel.boundingBox();
        assert.ok(rect.width > 0 && rect.height > 0 && rect.x >= -1 && rect.x + rect.width <= width + 1);
        assert.ok(rect.y >= -1 && rect.y + rect.height <= height + 1, stage + " is clipped vertically");
        if (index < 4) {
          const copy = panel.locator(".capability-copy");
          assert.ok(await copy.evaluate(el => el.scrollHeight <= el.clientHeight + 2), stage + " copy clipped");
          await panel.locator("[data-workflow-visual]").waitFor({ state: "visible" });
        } else {
          assert.ok(rect.width >= width - 2 && rect.height >= height - 2);
          const video = page.locator(".project-showreel");
          await page.waitForFunction(() => {
            const media = document.querySelector(".project-showreel");
            return media?.readyState >= 2 && media.muted && media.playsInline && !media.paused;
          });
          result.video = await videoFrames(page);
          assert.notEqual(result.video.first, result.video.second);
          result.source = await video.evaluate(el => new URL(el.currentSrc).pathname);
          const activate = async label => {
            const button = page.getByRole("button", { name: label, exact: true });
            if (touch) await button.tap();
            else await button.click();
          };
          await activate("Enable showreel sound");
          assert.equal(await video.evaluate(el => el.muted), false);
          await activate("Mute showreel sound");
          await activate("Pause showreel");
          assert.equal(await video.evaluate(el => el.paused), true);
          await activate("Play showreel");
          await videoFrames(page);
        }
        result.stages.push({ stage, rect });
        await page.screenshot({ path: new URL(label + "-" + stage + ".png", dir).pathname.replace(/^\/([A-Za-z]:)/, "$1") });
      }
      for (const [index, stage] of [...stages.entries()].reverse()) {
        await position(page, stops[index]);
        await settle(page, stage);
      }
      await position(page, .99);
      await settle(page, "video");
      await position(page, .01);
      await settle(page, "research");
      assert.equal(await page.locator(".project-showreel").evaluate(el => el.paused), true);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.deepEqual(result.errors, []);
      result.passed = true;
      console.log("PASS", label, result.scrollDistance + "px", result.source);
    } catch (error) {
      result.passed = false;
      result.error = error.message;
      process.exitCode = 1;
      console.log("FAIL", label, error.message);
    } finally {
      results.push(result);
      await context.close();
      const name = process.env.WORKFLOW_VIEWPORT ? "retry-" + label + ".json" : "results.json";
      await writeFile(new URL(name, dir), JSON.stringify(results, null, 2));
    }
  }
} finally {
  await browser.close();
}

import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3250";
const projectResponse = await fetch(base + "/api/projects");
if (!projectResponse.ok) throw Error("Published portfolio is unavailable.");
const publishedProjects = (await projectResponse.json()).data;
const publishedCount = publishedProjects.length;
const origin = new URL(base).origin;
const dir = "test-artifacts/backend-removal";
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.platform === "win32" ? { channel: "msedge" } : {}) });
const results = [];
const errors = [];
const unexpectedRequests = [];
const names = ["get_business_info", "get_services", "get_portfolio_projects", "get_contact_info", "get_development_process"];
async function check(name, run) {
  if (process.env.PUBLIC_BROWSER_FILTER && !new RegExp(process.env.PUBLIC_BROWSER_FILTER).test(name)) return;
  try { await run(); results.push({ name, passed: true }); console.log("PASS", name); }
  catch (error) { results.push({ name, passed: false, error: error.message }); console.log("FAIL", name, error.message); }
}
async function context(options = {}, webmcp = true) {
  const ctx = await browser.newContext(options);
  await ctx.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === origin || ["data:", "blob:"].includes(url.protocol)) return route.continue();
    unexpectedRequests.push(url.origin + url.pathname);
    return route.abort();
  });
  if (webmcp) await ctx.addInitScript(() => {
    window.__publicTools = {};
    Object.defineProperty(document, "modelContext", { configurable: true, value: {
      registerTool(tool, options) {
        window.__publicTools[tool.name] = tool;
        options?.signal?.addEventListener("abort", () => { if (window.__publicTools[tool.name] === tool) delete window.__publicTools[tool.name]; });
      },
    } });
  });
  ctx.on("page", page => page.on("pageerror", e => errors.push(e.message)));
  return ctx;
}
try {
  const ctx = await context({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  for (const path of ["/", "/about", "/services", "/services/ai-automation", "/services/web-development", "/services/mobile-apps", "/services/custom-software", "/approach", "/portfolio", "/faq", "/contact", "/privacy-policy", "/terms"]) {
    await check("browser public page " + path, async () => {
      const r = await page.goto(base + path, { waitUntil: "networkidle" });assert.equal(r.status(), 200);
      assert.ok(await page.locator("main h1, main ~ h1, h1").count());
      await page.waitForFunction(() => Object.keys(window.__publicTools).length === 5);
      assert.deepEqual(await page.evaluate(() => Object.keys(window.__publicTools).sort()), [...names].sort());
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    });
  }
  await check("all five browser WebMCP tools execute and reject unexpected input", async () => {
    const output = await page.evaluate(async () => {
      const rows = [];
      for (const tool of Object.values(window.__publicTools)) rows.push({ name: tool.name, result: await tool.execute({}) });
      return { rows, invalid: await window.__publicTools.get_business_info.execute({ unexpected: true }) };
    });
    assert.equal(output.rows.length, 5);for (const row of output.rows) {assert.ok(!row.result.isError);assert.ok(row.result.content.length);}
    assert.equal(output.invalid.isError, true);
  });
  await check("Services uses exactly eight successfully loaded local audited logos", async () => {
    await page.goto(base + "/services", { waitUntil: "networkidle" });await page.locator("#technology-stack").scrollIntoViewIfNeeded();
    await page.waitForFunction(() => [...document.querySelectorAll('#technology-stack img[src^="/service-technology-logos/"]')].filter(i => i.complete && i.naturalWidth > 0).length === 8);
    const logos = await page.locator('#technology-stack img[src^="/service-technology-logos/"]').evaluateAll(images => images.map(i => new URL(i.currentSrc).pathname));
    assert.equal(logos.length, 8);assert.ok(logos.includes("/service-technology-logos/resend-icon.svg"));
  });
  await check("repository colors, gallery, carousel and media render at four responsive widths", async () => {
    for (const width of [320, 390, 820, 1440]) {
      const responsive = await context({ viewport: { width, height: width === 820 ? 1180 : 900 }, reducedMotion: "reduce" });
      const p = await responsive.newPage();
      await p.goto(base, { waitUntil: "networkidle" });
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, "overflow at " + width);
      assert.equal(await p.locator("[data-process-card]").count(), 4);
      assert.deepEqual(await p.locator("[data-project]").evaluateAll(nodes => nodes.map(node => node.dataset.project)), publishedProjects.map(project => project.id));
      assert.equal(await p.locator("video").count(), 2);
      assert.equal(await p.evaluate(() => document.documentElement.style.getPropertyValue("--theme-orange")), "#ff781e");
      await p.locator("#creative-portfolio").scrollIntoViewIfNeeded();
      await p.waitForFunction(count => [...document.querySelectorAll('[data-project] img')].filter(i => i.complete && i.naturalWidth > 0).length >= count, publishedCount);
      await p.locator("[aria-label='Digital visibility capabilities']").scrollIntoViewIfNeeded();
      const carousel = p.locator("[aria-roledescription='carousel']");
      assert.equal(await carousel.locator("[aria-roledescription='slide']").count(), 7);
      const before = await carousel.locator('button[aria-current="true"]').getAttribute("aria-label");
      await carousel.locator("[tabindex='0']").focus();await p.keyboard.press("ArrowRight");
      await p.waitForFunction(previous => document.querySelector('[aria-roledescription="carousel"] button[aria-current="true"]')?.getAttribute("aria-label") !== previous, before);
      await p.locator(".service-overview-visual").scrollIntoViewIfNeeded();
      await p.waitForFunction(() => document.querySelector(".service-overview-visual video")?.readyState >= 2);
      assert.equal(await p.locator(".service-overview-visual video").evaluate(v => new URL(v.currentSrc).pathname), "/creative-loop.mp4");
      await p.screenshot({ path: dir + "/repository-home-" + width + ".png", fullPage: true });
      await responsive.close();
      console.log("  viewport verified", width);
    }
  });
  await check("normal-motion workflow and showreel playback/sound controls", async () => {
    await page.goto(base, { waitUntil: "networkidle" });
    await page.locator(".workflow-track").scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector(".workflow-track")?.hasAttribute("data-stack-ready"));
    await page.evaluate(() => {const t = document.querySelector(".workflow-track");scrollTo({top:t.getBoundingClientRect().top+scrollY+(t.offsetHeight-innerHeight)*.99,behavior:"instant"});});
    await page.waitForFunction(() => {const v=document.querySelector(".project-showreel");return v?.readyState>=2&&!v.paused;});
    assert.equal(await page.locator(".project-showreel").evaluate(v => new URL(v.currentSrc).pathname), "/card5.mp4");
    await page.getByRole("button", { name: "Enable showreel sound" }).click();assert.equal(await page.locator(".project-showreel").evaluate(v => v.muted), false);
    await page.getByRole("button", { name: "Mute showreel sound" }).click();assert.equal(await page.locator(".project-showreel").evaluate(v => v.muted), true);
    await page.getByRole("button", { name: "Pause showreel" }).click();assert.equal(await page.locator(".project-showreel").evaluate(v => v.paused), true);
    await page.getByRole("button", { name: "Play showreel", exact: true }).click();
  });
  await check("contact browser success and failure feedback without sending email", async () => {
    await page.goto(base + "/contact?service=website-design", { waitUntil: "networkidle" });let success=true;
    await page.route("**/api/contact", route => route.fulfill({ status: success?200:502, json: success?{success:true}:{error:"Mock provider unavailable"} }));
    const fill=async()=>{await page.locator('[name="name"]').fill("Local Test");await page.locator('[name="email"]').fill("local-test@example.test");await page.locator('[name="subject"]').fill("Local regression only");await page.locator('[name="service"]').selectOption("website-design");await page.locator('[name="message"]').fill("Mocked delivery: no email is sent.");};
    await fill();await page.locator('form button[type="submit"]').click();await page.getByText("Your project inquiry was sent. Thanks for getting in touch.").waitFor();
    success=false;await fill();await page.locator('form button[type="submit"]').click();await page.getByText("Mock provider unavailable").waitFor();
  });
  await check("Cal popup and direct-link fallback without booking a reservation", async () => {
    const booking=await context({viewport:{width:1440,height:1000}});const p=await booking.newPage();
    await p.route("https://app.cal.com/embed/embed.js", route=>route.fulfill({contentType:"application/javascript",body:'window.Cal.instance={};for(const key of Object.keys(window.Cal.ns)){const fn=function(action){if(action==="modal"){const modal=document.createElement("cal-modal-box");modal.style.visibility="visible";document.body.append(modal);}if(action==="closeModal")document.querySelector("cal-modal-box")?.remove();};fn.instance={};window.Cal.ns[key]=fn;}' }));
    await p.goto(base+"/contact",{waitUntil:"networkidle"});
    const trigger=p.locator('a[href*="cal.com"][aria-haspopup="dialog"]').first();assert.ok(await trigger.count());await trigger.click();await p.locator("cal-modal-box").waitFor({state:"attached"});assert.equal(await p.locator("cal-modal-box").evaluate(el=>el.style.visibility),"visible");assert.equal(await p.locator("body").getAttribute("data-cal-modal-open"),"");await booking.close();
    const fallback=await context();const f=await fallback.newPage();await f.goto(base+"/contact",{waitUntil:"networkidle"});await f.locator('a[href*="cal.com"][aria-haspopup="dialog"]').first().click();await f.getByRole("link",{name:"Open booking directly"}).waitFor();await fallback.close();
  });
  await check("public content remains present without JavaScript or WebMCP support", async()=>{
    const nojs=await context({javaScriptEnabled:false},false);const p=await nojs.newPage();await p.goto(base);assert.equal(await p.locator("[data-process-card]:visible").count(),4);assert.equal(await p.locator("[data-project]:visible").count(),publishedCount);assert.ok(await p.locator("h1:visible").count());await nojs.close();
    const unsupported=await context({},false);const q=await unsupported.newPage();await q.goto(base+"/about",{waitUntil:"networkidle"});assert.ok(await q.locator("h1").count());await unsupported.close();
  });
  await check("mobile menu navigation retains public route transitions", async()=>{
    const mobile=await context({viewport:{width:390,height:844}});const p=await mobile.newPage();await p.goto(base,{waitUntil:"networkidle"});const toggle=p.getByRole("button",{name:/^Menu/});await toggle.click();assert.equal(await toggle.getAttribute("aria-expanded"),"true");await p.getByRole("navigation",{name:"Main navigation"}).getByRole("link",{name:"Services",exact:true}).click();await p.waitForURL("**/services");assert.equal(await p.getByRole("button",{name:/^Menu/}).getAttribute("aria-expanded"),"false");await mobile.close();
  });
  await ctx.close();
  await check("no uncaught browser errors or backend/CDN media requests", async()=>{
    assert.deepEqual(errors,[]);
    assert.deepEqual(unexpectedRequests.filter(url=>!url.startsWith("https://app.cal.com/")),[]);
  });
} finally {
  await browser.close();
  await writeFile(dir+"/"+(process.env.PUBLIC_BROWSER_REPORT||"browser-results.json"),JSON.stringify({results,errors,unexpectedRequests},null,2)+"\n");
}
if(results.some(r=>!r.passed))process.exitCode=1;

// Read-only Admin check: sign in with the test account, open every Admin page, confirm it
// renders and is noindex (meta + X-Robots-Tag), then sign out. Nothing is edited or saved.
// Credentials come from .env.local (SPARKLAB_TEST_EMAIL / SPARKLAB_TEST_PASSWORD) and are never printed.
// Usage: node --env-file=.env.local tests/admin-seo-check.mjs
import { chromium } from "playwright";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3240";
const email = process.env.SPARKLAB_TEST_EMAIL;
const password = process.env.SPARKLAB_TEST_PASSWORD;
if (!email || !password) throw new Error("SPARKLAB_TEST_EMAIL / SPARKLAB_TEST_PASSWORD are not set");
const redact = text => String(text).split(email).join("[email]").split(password).join("[password]");
const pages = ["/admin", "/admin/appearance", "/admin/projects", "/admin/categories", "/admin/media", "/admin/cards", "/admin/process-cards", "/admin/booking", "/admin/catalog", "/admin/settings"];
// /admin/settings intentionally redirects to /admin/appearance.
const landing = path => path === "/admin/settings" ? "/admin/appearance" : path;

const browser = await chromium.launch({ channel: "chrome" });
let failed = false;
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(redact(error.message)));

  const login = await page.goto(base + "/admin-login", { waitUntil: "load" });
  const loginNoindex = /noindex/.test(login.headers()["x-robots-tag"] ?? "") && await page.locator('meta[name="robots"][content*="noindex"]').count() > 0;
  console.log(`${loginNoindex ? "PASS" : "FAIL"} /admin-login ${login.status()} noindex (meta + header)`);
  failed ||= !loginNoindex;

  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(url => url.pathname.startsWith("/admin") && url.pathname !== "/admin-login", { timeout: 30000 });
  console.log("PASS signed in with the test account");

  for (const path of pages) {
    const response = await page.goto(base + path, { waitUntil: "load" });
    await page.waitForTimeout(600);
    const header = response.headers()["x-robots-tag"] ?? "";
    const meta = await page.locator('meta[name="robots"]').first().getAttribute("content").catch(() => null);
    const heading = (await page.locator("h1").first().textContent().catch(() => ""))?.trim();
    const ok = response.status() === 200 && page.url().startsWith(base + landing(path)) && /noindex/.test(header) && /noindex/.test(meta ?? "") && !!heading;
    failed ||= !ok;
    console.log(`${ok ? "PASS" : "FAIL"} ${path.padEnd(22)} ${response.status()} h1="${heading}" meta=${meta} header=${header}`);
  }

  await page.goto(base + "/admin/appearance", { waitUntil: "load" });
  const presets = await page.locator("button[aria-pressed]").filter({ has: page.locator("span") }).count();
  console.log(`${presets >= 17 ? "PASS" : "FAIL"} Appearance lists ${presets} theme presets (expected 17)`);
  failed ||= presets < 17;

  // Signed-in admins still get the editing fields (Storage originals) from the visuals API;
  // visitors get the name-free version (checked with a cookie-less request).
  const adminVisuals = await page.evaluate(() => fetch("/api/site-visuals").then(r => r.json()));
  const visitorVisuals = await (await fetch(base + "/api/site-visuals")).json();
  const adminHasEditing = Object.values(adminVisuals.data ?? {}).some(v => v.bucketChoice);
  const visitorClean = !Object.values(visitorVisuals.data ?? {}).some(v => v.bucketChoice);
  console.log(`${adminHasEditing && visitorClean ? "PASS" : "FAIL"} visuals API: admin gets editing fields (${adminHasEditing}), visitor does not (${visitorClean})`);
  failed ||= !(adminHasEditing && visitorClean);

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(url => url.pathname === "/admin-login", { timeout: 20000 }).catch(() => {});
  const blocked = await page.goto(base + "/admin", { waitUntil: "load" });
  const signedOut = new URL(page.url()).pathname === "/admin-login";
  console.log(`${signedOut ? "PASS" : "FAIL"} signed out; /admin redirects to sign-in (${blocked.status()})`);
  failed ||= !signedOut;
  if (errors.length) { failed = true; console.log("FAIL page errors:", errors.slice(0, 5).join(" | ")); }
  await context.close();
} catch (error) {
  failed = true;
  console.log("FAIL", redact(error.message).split("\n")[0]);
} finally {
  await browser.close();
}
process.exitCode = failed ? 1 : 0;

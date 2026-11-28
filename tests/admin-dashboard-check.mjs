// Authenticated, read-only UI checks. Never saves themes or modifies existing records.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3240';
const dir = 'test-artifacts/admin-dashboard';
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const results = [];
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(base + '/admin-login');
  await page.locator('[name=email]').fill(process.env.SPARKLAB_TEST_EMAIL);
  await page.locator('[name=password]').fill(process.env.SPARKLAB_TEST_PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(base + '/admin');
  for (const width of (process.env.ADMIN_UI_DETAILS_ONLY ? [] : [375, 768, 1366, 1440])) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + '/admin');
    await page.getByRole('heading', { name: 'Manage your website' }).waitFor();
    assert.equal(await page.locator('main a:visible').count(), 14);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    if (width <= 820) {
      const open = page.getByRole('button', { name: 'Open navigation', exact: true });
      await open.click();
      await page.getByRole('button', { name: 'Close navigation', exact: true }).waitFor({ state: 'visible' });
      await page.keyboard.press('Escape');
      assert.equal(await open.getAttribute('aria-expanded'), 'false');
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Open navigation');
    }
    await page.screenshot({ path: `${dir}/overview-${width}.png`, fullPage: true });
    for (const path of ['/admin/catalog', '/admin/categories', '/admin/projects', '/admin/media', '/admin/appearance']) {
      await page.goto(base + path);
      await page.locator('h1:visible').first().waitFor();
      await page.waitForTimeout(400);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${path} overflow at ${width}`);
    }
    results.push({ width, overflow: false, drawer: width <= 820 ? 'Escape and focus return passed' : 'desktop navigation visible' });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base + '/admin/catalog');
  await page.locator('[name=title]:visible').waitFor();
  assert.equal(await page.locator('[name=title]:visible').getAttribute('required'), '');
  await page.locator('[name=title]:visible').fill('Unsaved UI check');
  await page.locator('[name=slug]:visible').fill('unsaved-ui-check');
  assert.equal(await page.locator('[name=title]:visible').inputValue(), 'Unsaved UI check');
  await page.goto(base + '/admin/categories');
  await page.getByRole('button', { name: 'Create category', exact: true }).waitFor();
  await page.locator('[name=name]').first().fill('Unsaved category');
  results.push({ forms: 'project and category fields accept input; no save submitted' });
  await page.goto(base + '/admin/appearance');
  const presets = page.locator('section[aria-labelledby="theme-presets"] button[aria-pressed]:visible');
  assert.equal(await presets.count(), 17);
  await presets.nth(1).click();
  assert.equal(await presets.nth(1).getAttribute('aria-pressed'), 'true');
  results.push({ themes: '17 presets; selection updates draft without publishing' });
  await page.goto(base + '/admin/projects');
  await page.getByRole('button', { name: /^Edit / }).first().click();
  await page.locator('input[type=file]').setInputFiles({ name: 'ui-preview.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=', 'base64') });
  await page.getByText('Replacement preview', { exact: true }).waitFor();
  await page.locator('dialog img[src^="blob:"]').waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  results.push({ media: 'image file selection and local preview passed; canceled without upload/save' });
  await writeFile(`${dir}/results.json`, JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results));
} finally { await browser.close(); }

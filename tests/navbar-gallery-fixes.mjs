import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3252';
const before = process.env.FIX_PHASE === 'before';
const dir = 'test-artifacts/navbar-gallery-fixes';
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const results = [];
try {
  const baseline = before ? [] : JSON.parse(await readFile(`${dir}/before.json`, 'utf8'));
  for (const width of [375, 768, 1366, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const imageFailures = [];
    page.on('response', r => { if (r.status() >= 400 && (r.request().resourceType() === 'image' || new URL(r.url()).pathname.startsWith('/api/site-visuals/file/work-'))) imageFailures.push(new URL(r.url()).pathname); });
    await page.goto(base);
    const nav = page.locator('.site-navigation:visible');
    const metrics = await nav.evaluate(el => {
      const content = selector => {
        const node = el.querySelector(selector), s = getComputedStyle(node), r = node.getBoundingClientRect();
        return { width: r.width, height: r.height, fontSize: s.fontSize, fontWeight: s.fontWeight, fontFamily: s.fontFamily, letterSpacing: s.letterSpacing, color: s.color, paddingLeft: s.paddingLeft, paddingRight: s.paddingRight, gap: s.gap };
      };
      return { height: el.getBoundingClientRect().height, logo: content('.navbar-brand-logo'), links: content('.main-nav a'), button: content('.nav-cta') };
    });
    if (!before) {
      const old = baseline.find(row => row.width === width).metrics;
      for (const key of ['logo', 'links', 'button']) assert.deepEqual(metrics[key], old[key], `${key} changed at ${width}`);
      assert.equal(metrics.height, width <= 640 ? 50 : 58);
      assert.ok(await nav.evaluate(el => [...el.children].filter(n => getComputedStyle(n).display !== 'none').every(n => {
        const a = n.getBoundingClientRect(), b = el.getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom;
      })));
      if (width <= 640) {
        const menu = nav.getByRole('button', { name: /Menu/ });
        await menu.click(); await nav.getByRole('link', { name: 'Services', exact: true }).waitFor({ state: 'visible' });
        await page.keyboard.press('Escape'); assert.equal(await menu.getAttribute('aria-expanded'), 'false');
      }
      await page.locator('#creative-portfolio').scrollIntoViewIfNeeded();
      await page.locator('[data-gallery-renderer="enhanced"]').waitFor();
      for (const article of await page.locator('#creative-portfolio [data-project]').all()) await article.scrollIntoViewIfNeeded();
      await page.waitForFunction(() => [...document.querySelectorAll('#creative-portfolio img')].every(img => img.complete && img.naturalWidth > 0));
      assert.equal(await page.locator('#creative-portfolio [data-project]').count(), 14);
      const depth = page.locator('[data-project="work-02"] button[aria-pressed]');
      await depth.click(); assert.equal(await depth.getAttribute('aria-pressed'), 'true');
      await depth.click(); assert.equal(await depth.getAttribute('aria-pressed'), 'false');
      const fold = page.locator('[data-project="work-03"]');
      await fold.getByRole('button', { name: 'Next picture', exact: true }).click();
      await fold.getByRole('img', { name: 'Logo on a monochrome architectural photograph', exact: true }).waitFor();
      await fold.getByRole('button', { name: 'Previous picture', exact: true }).click();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.deepEqual(imageFailures, []);
      assert.deepEqual(errors, []);
      await page.screenshot({ path: `${dir}/gallery-${width}.png` });
    }
    results.push({ width, metrics, imageFailures, errors });
    await context.close();
    console.log('PASS', before ? 'baseline' : 'navbar and gallery', width);
  }
  if (!before) {
    const sources = JSON.parse(await readFile('public/creative-portfolio-gallery/sources.json', 'utf8'));
    for (const { file } of sources) {
      const r = await fetch(base + '/creative-portfolio-gallery/' + file);
      assert.equal(r.status, 200, file); assert.ok(r.headers.get('content-type').startsWith('image/'));
    }
    const r = await fetch(base + '/api/site-visuals'); const { data } = await r.json();
    assert.equal(data['work-01'].url, undefined, 'missing upload must not be advertised');
    for (const [id, value] of Object.entries(data).filter(([id]) => id.startsWith('work-'))) {
      if (value.url) assert.equal((await fetch(base + value.url)).status, 200, id);
    }
    const stale = await fetch(base + '/api/site-visuals/file/work-01/ac97b535-d9b9-41c6-a92d-16ee08a65bab.jpg');
    assert.equal(stale.status, 404, 'genuinely missing objects must retain a real 404');
    console.log('PASS all', sources.length, 'bundled assets, public override URLs, and honest missing-object 404');
  }
  await writeFile(`${dir}/${before ? 'before' : 'after'}.json`, JSON.stringify(results, null, 2));
} finally { await browser.close(); }

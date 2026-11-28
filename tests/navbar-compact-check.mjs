import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3251';
const dir = 'test-artifacts/navbar-compact';
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const results = [];
try {
  for (const width of (process.env.NAV_RESIZE_ONLY ? [] : process.env.NAV_WIDTHS ? process.env.NAV_WIDTHS.split(',').map(Number) : [360, 375, 390, 430, 768, 820, 1024, 1280, 1366, 1440])) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 1024 });
    const page = await context.newPage();
    const errors = [];
    const consoleErrors = [];
    const resourceErrors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    page.on('response', response => { if (response.status() >= 400) resourceErrors.push({ status: response.status(), path: new URL(response.url()).pathname }); });
    await page.goto(base);
    const nav = page.locator('.site-navigation:visible');
    await nav.getByRole('link', { name: 'SparkLab home', exact: true }).waitFor();
    assert.equal(await nav.evaluate(el => el.getBoundingClientRect().height), width <= 640 ? 50 : 58);
    assert.ok(await nav.evaluate(el => [...el.children].filter(child => getComputedStyle(child).display !== 'none').every(child => {
      const r = child.getBoundingClientRect(), n = el.getBoundingClientRect();
      return r.top >= n.top && r.bottom <= n.bottom && r.left >= n.left && r.right <= n.right;
    })), `alignment at ${width}`);
    const menu = nav.getByRole('button', { name: /Menu/ });
    if (width <= 640) {
      await menu.click();
      await nav.getByRole('link', { name: 'About Us', exact: true }).waitFor({ state: 'visible' });
      await page.keyboard.press('Escape');
      assert.equal(await menu.getAttribute('aria-expanded'), 'false');
      assert.equal(await menu.evaluate(el => document.activeElement === el), true);
      await menu.click();
      await nav.getByRole('link', { name: 'Services', exact: true }).click();
      await page.waitForURL(base + '/services');
      assert.equal(await page.locator('.mobile-menu:visible').getAttribute('aria-expanded'), 'false');
    } else {
      await nav.getByRole('link', { name: 'Services', exact: true }).hover();
      await nav.getByRole('link', { name: 'Services', exact: true }).click();
      await page.waitForURL(base + '/services');
    }
    if (width <= 640) await page.locator('.mobile-menu:visible').click();
    await page.locator('.site-navigation:visible').getByRole('link', { name: 'About Us', exact: true }).click();
    await page.waitForURL(base + '/about');
    await page.locator('.nav-cta:visible').click();
    await page.waitForURL(base + '/contact');
    await page.locator('.wordmark:visible').click();
    await page.waitForURL(base + '/');
    if (width <= 640) {
      await page.locator('.mobile-menu:visible').click();
      await page.locator('.main-nav').getByRole('link', { name: 'Studio', exact: true }).click();
      assert.equal(await page.locator('.mobile-menu:visible').getAttribute('aria-expanded'), 'false');
      await page.locator('.mobile-menu:visible').click();
      await page.locator('.nav-cta:visible').focus();
      await page.locator('.hero-action-secondary:visible').focus();
      assert.equal(await page.locator('.mobile-menu:visible').getAttribute('aria-expanded'), 'false');
    } else await page.locator('.main-nav').getByRole('link', { name: 'Studio', exact: true }).click();
    await page.screenshot({ path: `${dir}/${width}.png` });
    assert.deepEqual(errors, []);
    results.push({ width, height: width <= 640 ? 50 : 58, links: 'pass', menu: width <= 640 ? 'toggle, Escape, link-close, blur-close passed' : 'desktop', errors, consoleErrors, resourceErrors });
    await context.close();
    console.log('PASS navbar', width);
  }
  if (results.length) await writeFile(`${dir}/results.json`, JSON.stringify(results, null, 2));
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(base);
  await page.locator('.workflow-track').scrollIntoViewIfNeeded();
  await page.locator('.workflow-track[data-stack-ready]').waitFor();
  for (const [width, height] of [[1440, 900], [375, 812], [820, 1180], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(650);
    await page.locator('.workflow-track').evaluate(track => scrollTo({ top: track.getBoundingClientRect().top + scrollY + (track.offsetHeight - track.firstElementChild.offsetHeight) * .99, behavior: 'instant' }));
    await page.waitForFunction(() => {
      const r = document.querySelector('.workflow-showreel')?.getBoundingClientRect();
      return r && Math.abs(r.width - innerWidth) < 2 && Math.abs(r.height - innerHeight) < 2;
    }, undefined, { timeout: 5000 }).catch(async error => {
      const state = await page.locator('.workflow-showreel').evaluate(el => ({ rect: el.getBoundingClientRect().toJSON(), transform: el.style.transform, active: el.hasAttribute('data-workflow-active'), scrollY }));
      console.log('Resize failure', width, JSON.stringify(state));
      await page.screenshot({ path: `${dir}/resize-failure-${width}.png` });
      throw error;
    });
    const reel = await page.locator('.workflow-showreel').boundingBox();
    assert.ok(Math.abs(reel.width - width) < 2 && Math.abs(reel.height - height) < 2, `resized stage ${width}`);
  }
  await page.reload();
  await page.locator('.workflow-track[data-stack-ready]').waitFor();
  assert.equal(await page.locator('.workflow-track[data-stack-failed]').count(), 0);
  results.push({ check: 'ScrollTrigger resize and reload', passed: true });
  await context.close();
  await writeFile(`${dir}/${process.env.NAV_RESIZE_ONLY ? 'resize-results' : 'results'}.json`, JSON.stringify(results, null, 2));
} finally { await browser.close(); }

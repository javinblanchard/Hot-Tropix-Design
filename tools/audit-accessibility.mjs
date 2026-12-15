import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import os from 'node:os';

const require = createRequire(path.resolve(path.dirname(process.execPath), '../node_modules/playwright/package.json'));
const { chromium } = require('playwright');
const root = process.cwd();
const axe = await (await fetch('https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.3/axe.min.js')).text();
const server = http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const filename = path.join(root, pathname === '/' ? 'index.html' : pathname);
    const data = await fs.readFile(filename);
    const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4' };
    res.setHeader('Content-Type', mime[path.extname(filename)] || 'application/octet-stream');
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(8092, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  const page = await browser.newPage();
  // Avoid analytics, third-party widgets and accidental contact submissions.
  await page.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:8092') ? route.continue() : route.abort());
  const errors = [];
  const missing = new Set();
  page.on('response', response => { if (response.status() === 404) missing.add(response.url()); });
  page.on('pageerror', error => { errors.push(error.message); console.log('PAGE ERROR', error.message); });
  const results = [];
  for (const width of process.env.AUDIT_QUICK ? [] : [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const file of (await fs.readdir(root)).filter(file => file.endsWith('.html'))) {
      await page.goto(`http://127.0.0.1:8092/${file}`, { waitUntil: 'load' });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addScriptTag({ content: axe });
      const result = await page.evaluate(async () => {
        const result = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
        return { violations: result.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => ({ target: n.target, summary: n.failureSummary })) })), incomplete: result.incomplete.map(v => v.id) };
      });
      results.push({ file, width, ...result });
      console.log(file, width, JSON.stringify(result.violations));
      if (file !== '404.html') {
        assert.equal(await page.locator('main').count(), 1);
        await page.locator('.ht-skip-link').focus();
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'main-content');
      }
      const faq = page.locator('.ak-accordion-title button').first();
      if (await faq.count()) {
        await faq.focus();
        const before = await faq.getAttribute('aria-expanded');
        await page.keyboard.press('Enter');
        assert.notEqual(await faq.getAttribute('aria-expanded'), before);
        const panel = page.locator('#' + await faq.getAttribute('aria-controls'));
        assert.equal(await panel.isVisible(), before !== 'true');
      }
      if (width === 390 && await page.locator('.ak-munu_toggle').count()) {
        await page.locator('.ak-munu_toggle').click();
        assert.equal(await page.locator('main').evaluate(el => el.inert), true);
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.ak-munu_toggle').getAttribute('aria-expanded'), 'false');
        assert.equal(await page.locator('main').evaluate(el => el.inert), false);
      }
      if (file === 'index.html') {
        assert.equal(await page.locator('video').evaluate(el => el.paused), true);
        await page.locator('.ht-filter[data-filter="lettering"]').click();
        assert.equal(await page.locator('.ht-filter[data-filter="lettering"]').getAttribute('aria-pressed'), 'true');
        const photo = page.locator('.ht-gallery-item:visible').first();
        await photo.focus();
        await page.keyboard.press('Enter');
        await page.locator('dialog[open]').waitFor();
        await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => !!document.activeElement.closest('dialog')), true);
        await page.keyboard.press('Escape');
        assert.equal(await photo.evaluate(el => el === document.activeElement), true);
      }
    }
  }
  await page.goto('http://127.0.0.1:8092/');
  assert.equal(await page.locator('behold-widget').count(), 0);
  assert.equal(await page.locator('#instagram a[href*="/reel/"]').count(), 6);
  assert.equal(await page.locator('#instagram img').count(), 5);
  await page.locator('#instagram').scrollIntoViewIfNeeded();
  await page.locator('#instagram img').evaluateAll(images => images.forEach(image => { image.loading = 'eager'; }));
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#instagram img')).every(image => image.complete && image.naturalWidth > 0));
  await page.route('https://formspree.io/**', route => route.fulfill({status: 500, contentType: 'application/json', body: '{"errors":[{"message":"Test submission failed"}]}' }));
  await page.locator('#name').fill('Accessibility test');
  await page.locator('#email').fill('test@example.com');
  await page.locator('#phone').fill('614-555-0100');
  await page.locator('#subject').fill('Mock submission');
  await page.locator('#message').fill('This request is intercepted locally.');
  await page.locator('#submit').click();
  await page.locator('.error-message').filter({hasText: 'Test submission failed'}).waitFor();
  assert.equal(await page.locator('.error-message').getAttribute('role'), 'alert');
  await page.route('https://formspree.io/**', route => route.fulfill({status: 200, contentType: 'application/json', body: '{}' }));
  await page.locator('#submit').click();
  await page.locator('.sent-message').waitFor({state: 'visible'});
  assert.equal(await page.locator('.sent-message').getAttribute('role'), 'status');
  assert.equal(await page.locator('#name').inputValue(), '');
  const screenshots = await fs.mkdtemp(path.join(os.tmpdir(), 'hot-tropix-a11y-'));
  await page.goto('http://127.0.0.1:8092/');
  await page.setViewportSize({width: 390, height: 900});
  await page.locator('.ht-motion-toggle').waitFor();
  await page.waitForFunction(() => {
    const button = document.querySelector('.ht-motion-toggle');
    const rect = button.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return button.contains(hit);
  });
  await page.screenshot({path: path.join(screenshots, 'mobile.png')});
  await page.setViewportSize({width: 1440, height: 900});
  await page.locator('.menu-item-has-children > a').first().focus();
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.menu-item-has-children ul')).visibility === 'visible');
  await page.locator('#Gallery').scrollIntoViewIfNeeded();
  await page.screenshot({path: path.join(screenshots, 'desktop-gallery.png')});
  console.log('Screenshots:', screenshots);
  console.log('Missing local resources:', JSON.stringify([...missing]));
  console.log('Mocked form error and success checks passed');
  console.log('SCRIPT ERRORS', JSON.stringify(errors));
  assert.equal(errors.length, 0);
  if (results.length) await fs.writeFile('tools/accessibility-results.json', JSON.stringify(results, null, 2));
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}

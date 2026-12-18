import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(path.resolve(path.dirname(process.execPath), '../node_modules/playwright/package.json'));
const { chromium } = require('playwright');
const root = process.cwd();
const server = http.createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) throw Error('Invalid path');
    res.setHeader('Content-Type', {'.html':'text/html','.js':'application/javascript','.css':'text/css'}[path.extname(file)] || 'application/octet-stream');
    res.end(await fs.readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({headless:true, executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
const ads = /googletagmanager|googleadservices|doubleclick|google\.com/;
let checks = 0;
async function context(options = {}) {
  const ctx = await browser.newContext({ reducedMotion:'reduce', ...options });
  ctx.adRequests = [];
  ctx.externalRequests = [];
  ctx.errors = [];
  ctx.on('page', page => page.on('pageerror', error => ctx.errors.push(error.message)));
  await ctx.route('**/*', route => {
    const url = route.request().url();
    if (!url.startsWith(base)) ctx.externalRequests.push(url);
    if (ads.test(url)) {
      ctx.adRequests.push(url);
      // Exercise loading/queueing without sending data to Google.
      return route.fulfill({contentType:'application/javascript',body:'window.googleTagTestLoaded = true;'});
    }
    if (url.startsWith('https://formspree.io/')) return route.fulfill({contentType:'application/json',body:'{"ok":true}'});
    if (!url.startsWith(base)) return route.abort();
    return route.continue();
  });
  return ctx;
}
async function visit(ctx, file = 'index.html') {
  const page = await ctx.newPage();
  await page.goto(`${base}/${file}`, {waitUntil:'load'});
  return page;
}
async function check(label, fn) { await fn(); checks++; console.log('PASS', label); }
try {
  await check('Every published page uses local fonts and makes no external requests before acceptance', async () => {
    const ctx = await context();
    const files = (await fs.readdir(root)).filter(f=>f.endsWith('.html'));
    for (const file of files) {
      const page = await visit(ctx, file);
      assert.equal(await page.locator('.ht-consent[open]').count(), 1, file);
      assert.equal(await page.locator('[data-privacy-settings]').count(), 1, file);
      await page.evaluate(()=>document.fonts.ready);
      assert.equal(await page.evaluate(()=>document.fonts.check('400 18px Sarabun')), true, file);
      assert.equal(await page.evaluate(()=>document.fonts.check('700 32px Oxanium')), true, file);
      await page.close();
    }
    assert.equal(ctx.adRequests.length, 0);
    assert.deepEqual(ctx.externalRequests, []);
    assert.deepEqual(ctx.errors, []);
    await ctx.close();
  });
  await check('Old template pages are removed and remaining template assets are excluded from Pages', async () => {
    for (const file of ['beachy-template/contact.html','beachy-template/index-beachy.html']) {
      const response = await fetch(`${base}/${file}`);
      assert.equal(response.status, 404, file);
    }
    assert.match(await fs.readFile('_config.yml','utf8'), /exclude:\s*\n\s*- beachy-template/);
  });
  const ctx = await context();
  const page = await visit(ctx);
  await check('Reject is keyboard focused, persists across navigation, and does not queue events', async () => {
    assert.equal(await page.locator('[data-reject]').evaluate(el=>el === document.activeElement), true);
    await page.locator('[data-reject]').click();
    await page.evaluate(()=>{window.hotTropixTrackConversion();window.hotTropixTrackEvent({event:'rejected'});});
    await page.goto(`${base}/ppf.html`, {waitUntil:'load'});
    assert.equal(await page.locator('.ht-consent[open]').count(), 0);
    assert.equal(await page.evaluate(()=>window.dataLayer?.length || 0), 0);
    assert.equal(ctx.adRequests.length, 0);
  });
  await check('Accept loads one Google tag with Consent Mode v2; personalization stays denied', async () => {
    await page.locator('[data-privacy-settings]').click();
    await page.locator('[data-accept]').click();
    await page.waitForFunction(()=>window.googleTagTestLoaded && window.dataLayer.some(x=>x[2]?.phone_conversion_number));
    assert.equal(ctx.adRequests.length, 1);
    const commands = await page.evaluate(()=>window.dataLayer.map(x=>Array.from(x)));
    assert.equal(commands[0][0], 'consent');
    assert.equal(commands[0][2].ad_storage, 'denied');
    const update = commands.find(x=>x[0]==='consent' && x[1]==='update')[2];
    assert.equal(update.ad_storage, 'granted');
    assert.equal(update.ad_user_data, 'granted');
    assert.equal(update.ad_personalization, 'denied');
    assert.equal(update.analytics_storage, 'denied');
    assert.equal(commands.some(x=>x.event === 'rejected'), false);
    await page.evaluate(()=>window.hotTropixTrackConversion());
    assert.equal(await page.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event' && x[1]==='conversion').length), 1);
  });
  await check('Withdrawal clears ad cookies, reloads, restores phone, and persists rejection', async () => {
    await page.evaluate(()=>{
      document.cookie='_gcl_aw=test; path=/';
      window.hotTropixApplyGoogleForwardingNumber('(555) 123-4567', '5551234567');
    });
    await page.locator('[data-privacy-settings]').click();
    await Promise.all([page.waitForEvent('load'), page.locator('[data-reject]').click()]);
    assert.equal(await page.evaluate(()=>window.hotTropixAdsAllowed()), false);
    assert.equal(await page.evaluate(()=>document.cookie.includes('_gcl_aw')), false);
    assert.equal(await page.locator('a[href="tel:5551234567"]').count(), 0);
    assert.equal(ctx.adRequests.length, 1);
  });
  await check('Contact form succeeds after rejection without a Google conversion or personal data queue', async () => {
    await page.goto(`${base}/index.html`, {waitUntil:'load'});
    await page.locator('#name').fill('Privacy Test');
    await page.locator('#email').fill('privacy@example.com');
    await page.locator('#phone').fill('6145550123');
    await page.locator('#subject').fill('Test');
    await page.locator('#message').fill('Test inquiry');
    await page.locator('#contactForm button[type=submit]').click();
    await page.locator('.sent-message').waitFor({state:'visible'});
    assert.equal(ctx.adRequests.length, 1);
    assert.equal(await page.evaluate(()=>window.dataLayer?.length || 0), 0);
    assert.deepEqual(ctx.errors, []);
  });
  await ctx.close();
  await check('Saved acceptance works on another page; withdrawal also stops an open tab', async () => {
    const ctx = await context();
    const first = await visit(ctx);
    await first.locator('[data-accept]').click();
    await first.waitForFunction(()=>window.googleTagTestLoaded);
    const second = await visit(ctx, 'vehicle-wraps.html');
    await second.waitForFunction(()=>window.googleTagTestLoaded);
    assert.equal(await second.locator('.ht-consent[open]').count(), 0);
    await first.locator('[data-privacy-settings]').click();
    await Promise.all([
      first.waitForEvent('load'), second.waitForEvent('load'),
      first.locator('[data-reject]').click()
    ]);
    assert.equal(await first.evaluate(()=>window.hotTropixAdsAllowed()), false);
    assert.equal(await second.evaluate(()=>window.hotTropixAdsAllowed()), false);
    assert.equal(ctx.adRequests.length, 2);
    assert.deepEqual(ctx.errors, []);
    await ctx.close();
  });
  await check('GPC overrides saved acceptance and disables the accept button', async () => {
    const ctx = await context();
    await ctx.addInitScript(()=>{
      Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
      localStorage.setItem('ht-ad-consent',JSON.stringify({version:1,ads:true,time:Date.now()}));
    });
    const page = await visit(ctx);
    assert.equal(await page.evaluate(()=>window.hotTropixAdsAllowed()), false);
    await page.locator('[data-privacy-settings]').click();
    assert.equal(await page.locator('[data-accept]').isDisabled(), true);
    assert.equal(await page.locator('[data-gpc]').isVisible(), true);
    assert.equal(ctx.adRequests.length, 0);
    await ctx.close();
  });
  await check('Expired acceptance requires a new choice', async () => {
    const ctx = await context();
    await ctx.addInitScript(()=>localStorage.setItem('ht-ad-consent',JSON.stringify({version:1,ads:true,time:Date.now()-181*86400000})));
    const page = await visit(ctx);
    assert.equal(await page.locator('.ht-consent[open]').count(), 1);
    assert.equal(ctx.adRequests.length, 0);
    await ctx.close();
  });
  await check('Mobile dialog fits the viewport; unavailable storage and Escape keep tracking off', async () => {
    const ctx = await context({viewport:{width:375,height:667}});
    await ctx.addInitScript(()=>{Storage.prototype.getItem=Storage.prototype.setItem=function(){throw Error('Unavailable');};});
    const page = await visit(ctx);
    const box = await page.locator('.ht-consent').boundingBox();
    assert.ok(box.x>=0 && box.y>=0 && box.x+box.width<=375 && box.y+box.height<=667);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.ht-consent[open]').count(), 0);
    assert.equal(ctx.adRequests.length, 0);
    await page.locator('[data-privacy-settings]').click();
    await page.locator('[data-reject]').click();
    assert.deepEqual(ctx.errors, []);
    await ctx.close();
  });
  console.log(`${checks} privacy checks passed.`);
} finally {
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}

import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(path.resolve(path.dirname(process.execPath),'../node_modules/playwright/package.json'));
const {chromium}=require('playwright');
const root=process.cwd();
const server=http.createServer(async(req,res)=>{try{
  const p=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(root,'.'+(p==='/'?'/index.html':p));
  if(!file.startsWith(root+path.sep))throw Error('Invalid path');
  res.setHeader('Content-Type',{'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.mp4':'video/mp4'}[path.extname(file)]||'application/octet-stream');
  res.end(await fs.readFile(file));
}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
const failures=[],errors=[];let count=0;
const ctx=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce'});
await ctx.route('**/*',r=>r.request().url().startsWith(base)&&r.request().method()==='GET'?r.continue():r.abort());
const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
async function visit(width=390){await page.setViewportSize({width,height:900});await page.goto(base,{waitUntil:'load'});if(await page.locator('.ht-consent[open]').count())await page.locator('[data-reject]').click();}
async function check(name,fn){try{await fn();count++;console.log('PASS',name);}catch(e){failures.push({name,error:e.message});console.log('FAIL',name,e.message);}}
try{
 await check('Consent dialog keyboard wrap, Escape, and return to its settings button',async()=>{
  await page.goto(base,{waitUntil:'load'});
  await page.locator('[data-close]').focus();await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.closest('dialog')?.className),'ht-consent');
  await page.keyboard.press('Escape');await page.locator('[data-privacy-settings]').click();await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-privacy-settings]').evaluate(el=>el===document.activeElement),true);
 });
 await check('Mobile menu isolates background from keyboard and assistive technology',async()=>{
  await visit();await page.locator('.ak-munu_toggle').click();
  assert.equal(await page.locator('.ak-nav').getAttribute('role'),'dialog');
  assert.equal(await page.locator('.ak-nav').getAttribute('aria-modal'),'true');
  assert.equal(await page.locator('.ht-privacy-links').evaluate(el=>!!el.closest('[inert]')),true);
  await page.keyboard.press('Escape');assert.equal(await page.locator('.ak-munu_toggle').getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('.ak-munu_toggle').evaluate(el=>el===document.activeElement),true);
 });
 await check('Mobile Services link closes the menu and focuses its destination',async()=>{
  await visit();await page.locator('.ak-munu_toggle').click();await page.locator('.ak-nav_list > .menu-item-has-children > a').click();
  assert.equal(await page.locator('.ak-munu_toggle').getAttribute('aria-expanded'),'false');
  await page.waitForFunction(()=>document.activeElement.id==='Services');
 });
 await check('Mobile menu submenu and viewport changes restore usable content',async()=>{
  await visit();await page.locator('.ak-munu_toggle').click();await page.locator('.ak-munu_dropdown_toggle').click();
  assert.equal(await page.locator('.ak-munu_dropdown_toggle').getAttribute('aria-expanded'),'true');
  await page.setViewportSize({width:1440,height:900});
  assert.equal(await page.locator('main').evaluate(el=>el.inert),false);
  assert.equal(await page.locator('.ak-munu_toggle').getAttribute('aria-expanded'),'false');
  await page.locator('.menu-item-has-children > a').focus();await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.textContent.replace(/\s+/g,' ').trim()),'All Services');
 });
 await check('Service links are visible and keyboard reachable without hovering',async()=>{
  await visit(320);
  for(const link of await page.locator('.ht-service-grid .more-btn').all()){
   await link.focus();
   const visible=await link.evaluate(el=>{
    const r=el.getBoundingClientRect(),parent=el.closest('.service-card-style-2').getBoundingClientRect();
    return r.top>=parent.top&&r.bottom<=parent.bottom;
   });assert.equal(visible,true,await link.getAttribute('href'));
  }
 });
 await check('FAQ keyboard expansion and gallery navigation, focus containment, and restoration',async()=>{
  await visit(1440);await page.goto(base+'/ppf.html',{waitUntil:'load'});const faq=page.locator('.ak-accordion-title button').first();
  await faq.focus();const before=await faq.getAttribute('aria-expanded');await page.keyboard.press('Enter');assert.notEqual(await faq.getAttribute('aria-expanded'),before);
  await page.goto(base,{waitUntil:'load'});await page.locator('.ht-filter[data-filter="lettering"]').click();const photo=page.locator('.ht-gallery-item:visible').first();await photo.focus();await page.keyboard.press('Enter');
  await page.locator('.ht-gallery-dialog[open]').waitFor();const beforeCaption=await page.locator('.ht-gallery-dialog p').textContent();await page.keyboard.press('ArrowRight');assert.notEqual(await page.locator('.ht-gallery-dialog p').textContent(),beforeCaption);
  await page.locator('.ht-gallery-dialog [data-action=close]').focus();await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>!!document.activeElement.closest('.ht-gallery-dialog')),true);
  await page.keyboard.press('Escape');assert.equal(await photo.evaluate(el=>el===document.activeElement),true);
 });
 await check('Reduced motion pauses background video',async()=>{await visit();assert.equal(await page.locator('video').evaluate(el=>el.paused),true);});
 await check('Sequential keyboard focus stays visible above fixed headers and call controls',async()=>{
  for(const width of [1440,390]){
   await visit(width);await page.locator('.ht-skip-link').focus();
   const obscured=[];
   for(let i=0;i<105;i++){
    await page.keyboard.press('Tab');
    const state=await page.evaluate(async()=>{
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const el=document.activeElement;
      if(el===document.body)return null;
      const rect=[...el.getClientRects()].find(r=>r.width&&r.height);
      if(!rect)return {text:el.textContent.trim().slice(0,60),reason:'no visible rectangle'};
      const x=Math.min(innerWidth-1,Math.max(0,rect.x+rect.width/2)),y=Math.min(innerHeight-1,Math.max(0,rect.y+rect.height/2));
      const hit=document.elementFromPoint(x,y);
      if(!el.contains(hit))return {text:el.textContent.trim().slice(0,60),cls:el.className,reason:'obscured',by:hit?.className};
      return null;
    });
    if(state)obscured.push({width,...state});
   }
   assert.deepEqual(obscured,[]);
  }
 });
 await check('Form announces pending, failure, and success states without duplicate submissions',async()=>{
  await visit();let release;let requests=0;
  await page.route('https://formspree.io/**',async route=>{requests++;await new Promise(r=>release=r);await route.fulfill({status:500,contentType:'application/json',body:'{"errors":[{"message":"Test submission failed"}]}'});});
  for(const [id,value] of Object.entries({name:'Accessibility test',email:'test@example.com',phone:'6145550123',subject:'Test',message:'Intercepted locally'}))await page.locator('#'+id).fill(value);
  await page.locator('#submit').click();await page.locator('.loading').waitFor({state:'visible'});
  const busy=await page.locator('#contactForm').getAttribute('aria-busy');
  const disabled=await page.locator('#submit').isDisabled();release();
  await page.locator('.error-message').waitFor({state:'visible'});
  assert.equal(busy,'true');assert.equal(disabled,true);assert.equal(requests,1);
  assert.equal(await page.locator('.error-message').getAttribute('role'),'alert');
  assert.equal(await page.locator('#contactForm').getAttribute('aria-busy'),'false');
  await page.route('https://formspree.io/**',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
  await page.locator('#submit').click();await page.locator('.sent-message').waitFor({state:'visible'});
  assert.equal(await page.locator('.sent-message').getAttribute('role'),'status');
  assert.equal(await page.locator('#name').inputValue(),'');assert.equal(await page.locator('#submit').isDisabled(),false);
 });
 console.log('SUMMARY',JSON.stringify({passed:count,failures,errors}));
 if(failures.length||errors.length)process.exitCode=1;
}finally{await browser.close();await new Promise(r=>server.close(r));}

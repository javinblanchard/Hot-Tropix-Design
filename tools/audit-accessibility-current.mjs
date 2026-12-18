import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
const require = createRequire(path.resolve(path.dirname(process.execPath), '../node_modules/playwright/package.json'));
const {chromium} = require('playwright');
const root = process.cwd();
const axe = await (await fetch('https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.3/axe.min.js')).text();
const server = http.createServer(async(req,res)=>{
  try {
    const pathname = new URL(req.url,'http://localhost').pathname;
    const file = path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if (!file.startsWith(root+path.sep)) throw Error('Invalid path');
    res.setHeader('Content-Type', {'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.mp4':'video/mp4'}[path.extname(file)] || 'application/octet-stream');
    res.end(await fs.readFile(file));
  } catch {res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
const results = {scans:[],layout:[],errors:[],missing:[],screenshots:await fs.mkdtemp(path.join(os.tmpdir(),'hot-tropix-current-a11y-'))};
const files = process.env.A11Y_QUICK ? ['index.html'] : (await fs.readdir(root)).filter(f=>f.endsWith('.html'));
async function scan(page,file,width,state) {
  await page.addScriptTag({content:axe});
  const result = await page.evaluate(async()=>{
    const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}});
    const summarize=arr=>arr.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,html:n.html,summary:n.failureSummary}))}));
    return {violations:summarize(r.violations),incomplete:summarize(r.incomplete)};
  });
  results.scans.push({file,width,state,...result});
  if(result.violations.length){
    await page.screenshot({path:path.join(results.screenshots,`issue-${file}-${width}-${state}.png`)});
    console.log('STATE',JSON.stringify(await page.evaluate(()=>({dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.className),active:document.activeElement.outerHTML.slice(0,160),menu:document.querySelector('.ak-nav_list')?.getBoundingClientRect().toJSON(),scroll:document.querySelector('.ak-nav_list')?.scrollTop}))));
  }
  console.log('SCAN',file,width,state,JSON.stringify(result.violations));
}
async function layout(page,file,state) {
  const result=await page.evaluate(()=>{
    const clipped=[];
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){
      const node=walker.currentNode,el=node.parentElement;
      if(!node.textContent.trim()||el.closest('script,style,[aria-hidden="true"],[inert],[hidden],.visually-hidden,dialog:not([open]),.ht-skip-link'))continue;
      if(!el.checkVisibility({checkVisibilityCSS:true,checkOpacity:true}))continue;
      const range=document.createRange();range.selectNodeContents(node);
      const rects=[...range.getClientRects()].filter(r=>r.width&&r.height);
      let reason=rects.some(r=>r.left< -2||r.right>innerWidth+2)?'outside viewport':null;
      for(let p=el;p&&p!==document.body;p=p.parentElement){
        const s=getComputedStyle(p),box=p.getBoundingClientRect();
        if(['hidden','clip'].includes(s.overflowX)&&rects.some(r=>r.left<box.left-2||r.right>box.right+2))reason='horizontal clipping';
        if(['hidden','clip'].includes(s.overflowY)&&rects.some(r=>r.top<box.top-2||r.bottom>box.bottom+2))reason='vertical clipping';
      }
      if(reason)clipped.push({text:node.textContent.trim().slice(0,100),tag:el.tagName,cls:el.className,reason});
    }
    return {width:innerWidth,documentWidth:document.documentElement.scrollWidth,clipped};
  });
  results.layout.push({file,state,...result});
  console.log('LAYOUT',file,state,JSON.stringify(result));
}
try{
  for(const width of (process.env.A11Y_QUICK ? [390] : [1440,390])){
    const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
    await ctx.route('**/*',r=>r.request().url().startsWith(base)&&r.request().method()==='GET'?r.continue():r.abort());
    const page=await ctx.newPage();
    page.on('pageerror',e=>results.errors.push({url:page.url(),message:e.message}));
    page.on('response',r=>{if(r.status()===404)results.missing.push(r.url());});
    for(const file of files){
      await page.goto(`${base}/${file}`,{waitUntil:'load'});
      await page.evaluate(()=>document.fonts.ready);
      if(await page.locator('.ht-consent[open]').count()){
        await scan(page,file,width,'consent');
        await page.locator('[data-reject]').click();
      }
      await scan(page,file,width,'content');
      if(file==='index.html')await page.screenshot({path:path.join(results.screenshots,`home-${width}.png`)});
    }
    await page.goto(base,{waitUntil:'load'});
    if(width===390){
      await page.locator('.ak-munu_toggle').click();
      await scan(page,'index.html',width,'mobile-menu');
      await page.locator('.ak-munu_dropdown_toggle').click();
      await page.locator('.ak-nav_list').evaluate(el=>el.scrollTop=0);
      await scan(page,'index.html',width,'mobile-services');
      await page.keyboard.press('Escape');
      await page.locator('.ak-nav_list').waitFor({state:'hidden'});
    }
    await page.locator('.ht-gallery-item:visible').first().focus();
    await page.keyboard.press('Enter');
    await page.locator('.ht-gallery-dialog[open]').waitFor();
    await scan(page,'index.html',width,'gallery');
    await page.keyboard.press('Escape');
    await page.goto(base+'/ppf.html',{waitUntil:'load'});
    await page.locator('.ak-accordion-title button').first().click();
    await scan(page,'ppf.html',width,'faq-expanded');
    if(width===390){
      await page.setViewportSize({width:320,height:800});
      for(const file of files){
        await page.goto(`${base}/${file}`,{waitUntil:'load'});
        await page.evaluate(()=>document.fonts.ready);
        await layout(page,file,'320px');
        await page.addStyleTag({content:'* {line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important;} p {margin-bottom:2em !important;}'});
        await layout(page,file,'320px-text-spacing');
        if(['index.html','privacy.html','terms.html'].includes(file))await page.screenshot({path:path.join(results.screenshots,`spacing-${file}.png`)});
      }
    }
    await ctx.close();
  }
  console.log('ERRORS',JSON.stringify(results.errors));console.log('MISSING',JSON.stringify(results.missing));console.log('SCREENSHOTS',results.screenshots);
  const problems=results.scans.filter(s=>s.violations.length).length+results.layout.filter(s=>s.clipped.length||s.documentWidth>s.width).length+results.errors.length+results.missing.length;
  console.log('SUMMARY',JSON.stringify({scans:results.scans.length,layoutChecks:results.layout.length,problems}));
  if(problems)process.exitCode=1;
} finally {
  const {screenshots, ...report} = results;
  await fs.writeFile('tools/accessibility-current-results.json',JSON.stringify(report,null,2)+'\n');
  await browser.close();await new Promise(r=>server.close(r));
}

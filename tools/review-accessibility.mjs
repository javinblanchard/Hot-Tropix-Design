import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
const require = createRequire(path.resolve(path.dirname(process.execPath), '../node_modules/playwright/package.json'));
const { chromium } = require('playwright');
const { PNG } = require('pngjs');
function luminance(rgb) {
  return rgb.map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4).reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0);
}
function contrast(foreground, background) {
  const alpha = foreground[3] ?? 1;
  const ink = foreground.slice(0,3).map((value,index)=>value*alpha+background[index]*(1-alpha));
  const a=luminance(ink),b=luminance(background);
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}
const root = process.cwd();
const axe = await (await fetch('https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.3/axe.min.js')).text();
const server = http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.join(root, pathname === '/' ? 'index.html' : pathname);
    const mime = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.mp4':'video/mp4','.webp':'image/webp'};
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    res.end(await fs.readFile(file));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(8093, '127.0.0.1', resolve));
let browser;
const results = [];
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'hot-tropix-review-'));
try {
  browser = await chromium.launch({headless:true, executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
  const page = await browser.newPage({viewport:{width:1440,height:1000}, reducedMotion:'reduce'});
  const network = [];
  page.on('pageerror', error => console.log('PAGE ERROR', error.message));
  page.on('response', response => { if (response.url().includes('behold')) console.log('WIDGET RESPONSE',response.status(),response.url()); });
  page.on('requestfailed', request => network.push({url:request.url(), failure:request.failure()?.errorText}));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const analytics = /googletagmanager|googleadservices|doubleclick|google\.com/.test(url.hostname);
    return ['GET','HEAD'].includes(route.request().method()) && !analytics ? route.continue() : route.abort();
  });
  const files = process.env.REVIEW_EMBED_ONLY ? ['index.html'] : process.env.REVIEW_QUICK ? ['index.html','ppf.html','404.html'] : (await fs.readdir(root)).filter(file => file.endsWith('.html'));
  for (const file of files) {
    await page.goto(`http://127.0.0.1:8093/${file}`, {waitUntil:'load'});
    if(file !== 'accessibility.html') await page.locator('.ht-mobile-callbar').waitFor({state:'attached'});
    await page.evaluate(() => document.fonts.ready);
    if (file === 'index.html' && await page.locator('behold-widget').count()) {
      await page.locator('#instagram').scrollIntoViewIfNeeded();
      await page.waitForFunction(() => !!document.querySelector('behold-widget')?.shadowRoot?.childElementCount, null, {timeout:15000}).catch(() => {});
      await page.screenshot({path:path.join(output,'instagram.png')});
      const widget = page.locator('behold-widget');
      if (await widget.count()) await fs.writeFile(path.join(output,'embed.json'),JSON.stringify(await widget.evaluate(widget => ({html:widget.outerHTML, shadow:widget.shadowRoot?.innerHTML})),null,2));
      console.log('FRAMES', page.frames().map(frame => frame.url()));
      const cdp = await page.context().newCDPSession(page);
      const tree = await cdp.send('DOM.getDocument',{depth:-1,pierce:true});
      await fs.writeFile(path.join(output,'dom.json'),JSON.stringify(tree,null,2));
      const walk = node => {
        if (node.shadowRoots) console.log('SHADOW', node.nodeName, node.shadowRoots.map(root=>root.shadowRootType));
        if (['VIDEO','TRACK','BUTTON','IFRAME'].includes(node.nodeName)) console.log('MEDIA/CONTROL', node.nodeName, JSON.stringify(node.attributes).slice(0,600));
        for (const child of [...(node.children || []),...(node.shadowRoots || [])]) walk(child);
      };
      walk(tree.root);
      await fs.writeFile(path.join(output,'ax.json'),JSON.stringify(await cdp.send('Accessibility.getFullAXTree'),null,2));
      await cdp.detach();
      if (process.env.REVIEW_EMBED_ONLY) continue;
    }
    await page.addScriptTag({content:axe});
    const audit = await page.evaluate(async () => {
      const audit = await axe.run(document, {runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}});
      const simplify = items => items.map(item => ({id:item.id, nodes:item.nodes.map(node => ({target:node.target, html:node.html, summary:node.failureSummary, checks:[...node.any,...node.all,...node.none].map(check => ({id:check.id,data:check.data,message:check.message}))}))}));
      return {violations:simplify(audit.violations),incomplete:simplify(audit.incomplete)};
    });
    results.push({file,...audit});
    console.log('AUDIT', file, JSON.stringify({violations:audit.violations.map(v=>v.id),incomplete:audit.incomplete.map(v=>({id:v.id,count:v.nodes.length}))}));
    if (process.env.REVIEW_CONTRAST) {
      await page.addStyleTag({content:'.contrast-sample, .contrast-sample * { color: transparent !important; -webkit-text-stroke-color: transparent !important; text-shadow: none !important; }'});
      const samples = [];
      for (const node of audit.incomplete.find(item=>item.id==='color-contrast')?.nodes || []) {
        if (node.target.length !== 1) continue;
        const locator = page.locator(node.target[0]);
        if (!await locator.count() || !await locator.isVisible()) continue;
        if (await locator.evaluate(el=>!!el.closest('[aria-hidden="true"]'))) continue;
        if (await locator.evaluate(el=>!!el.closest('header'))) continue;
        await locator.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        const meta = await locator.evaluate(el=>{
          const style=getComputedStyle(el);
          let opacity=1; for(let parent=el;parent;parent=parent.parentElement)opacity*=Number(getComputedStyle(parent).opacity);
          const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
          const boxes=[];
          while(walker.nextNode()) {
            if(!walker.currentNode.textContent.trim())continue;
            const range=document.createRange();range.selectNodeContents(walker.currentNode);
            boxes.push(...Array.from(range.getClientRects()).filter(rect=>rect.width>0&&rect.height>0));
          }
          const left=Math.min(...boxes.map(rect=>rect.left)),top=Math.min(...boxes.map(rect=>rect.top));
          const right=Math.max(...boxes.map(rect=>rect.right)),bottom=Math.max(...boxes.map(rect=>rect.bottom));
          const box=el.getBoundingClientRect();
          return {color:style.color,opacity,size:parseFloat(style.fontSize),weight:parseInt(style.fontWeight), text:el.textContent.trim().slice(0,100),clip:{x:left-box.left,y:top-box.top,width:right-left,height:bottom-top}};
        });
        const rgba = meta.color.match(/[\d.]+/g).map(Number);
        rgba[3]=(rgba[3]??1)*meta.opacity;
        await locator.evaluate(el=>el.classList.add('contrast-sample'));
        if (!Number.isFinite(meta.clip.width)||meta.clip.width<=0) { await locator.evaluate(el=>el.classList.remove('contrast-sample')); continue; }
        let image;
        try { image=await locator.screenshot({animations:'disabled'}); }
        catch { await locator.evaluate(el=>el.classList.remove('contrast-sample')); console.log('UNMEASURED',file,node.target,meta.clip); continue; }
        const png=PNG.sync.read(image);
        await locator.evaluate(el=>el.classList.remove('contrast-sample'));
        let minimum=Infinity;
        for(let y=Math.max(0,Math.ceil(meta.clip.y)); y<Math.min(png.height,Math.floor(meta.clip.y+meta.clip.height));y++) {
          for(let x=Math.max(0,Math.ceil(meta.clip.x));x<Math.min(png.width,Math.floor(meta.clip.x+meta.clip.width));x++) {
            const i=(y*png.width+x)*4;
            minimum=Math.min(minimum,contrast(rgba,[png.data[i],png.data[i+1],png.data[i+2]]));
          }
        }
        const expected=meta.size>=24||(meta.size>=18.66&&meta.weight>=700)?3:4.5;
        if(minimum<expected) await fs.writeFile(path.join(output,`contrast-${file}-${samples.length}.png`),image);
        samples.push({target:node.target, ...meta, minimum:Math.round(minimum*100)/100,expected,pass:minimum>=expected});
      }
      results[results.length-1].pixelContrast=samples;
      console.log('CONTRAST',file,JSON.stringify(samples.map(sample=>({target:sample.target,minimum:sample.minimum,expected:sample.expected,pass:sample.pass}))));
    }
    if (file === 'index.html') {
      await page.setViewportSize({width:320,height:800});
      await page.goto('http://127.0.0.1:8093/');
      console.log('REFLOW', await page.evaluate(() => ({viewport:innerWidth,body:document.body.scrollWidth,document:document.documentElement.scrollWidth})));
      console.log('OVERFLOW',await page.evaluate(() => Array.from(document.querySelectorAll('body *')).filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+2||r.left < -2)&&getComputedStyle(el).visibility!=='hidden'&&!el.closest('.ak-nav_list')&&!el.classList.contains('background-text');}).map(el=>({tag:el.tagName,cls:el.className,text:el.textContent.trim().slice(0,60),rect:{x:el.getBoundingClientRect().x,width:el.getBoundingClientRect().width}})).slice(0,25)));
      console.log('TEXT REFLOW',await page.evaluate(()=>{
        const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),overflow=[];
        while(walker.nextNode()) {
          const node=walker.currentNode, el=node.parentElement;
          if(!node.textContent.trim()||el.closest('script,style,[aria-hidden="true"],.visually-hidden,.ak-nav_list,dialog'))continue;
          if(!el.getClientRects().length||getComputedStyle(el).visibility==='hidden')continue;
          const range=document.createRange();range.selectNodeContents(node);
          if(Array.from(range.getClientRects()).some(rect=>rect.width&& (rect.left< -1||rect.right>innerWidth+1)))overflow.push(node.textContent.trim().slice(0,80));
        }
        return overflow;
      }));
      await page.screenshot({path:path.join(output,'mobile-320.png')});
      await page.setViewportSize({width:1440,height:1000});
    }
  }
  console.log('NETWORK', JSON.stringify(network.filter(item=>!item.url.includes('google'))));
  await fs.writeFile(path.join(output,'network.json'),JSON.stringify(network,null,2));
  console.log('SCREENSHOTS', output);
  await fs.writeFile('tools/accessibility-review-results.json', JSON.stringify(results,null,2));
} finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }

// Run explicitly to refresh the self-hosted fonts and their license notices.
import fs from 'node:fs/promises';
import crypto from 'node:crypto';

const source = 'https://fonts.googleapis.com/css2?family=Oxanium:wght@300;400;500;600;700;800&family=Sarabun:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,200;1,300;1,400;1,500;1,600;1,700;1,800&display=swap';
async function download(url) {
  const response = await fetch(url, {headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'}});
  if (!response.ok) throw Error(`${response.status} downloading ${url}`);
  return Buffer.from(await response.arrayBuffer());
}
let css = (await download(source)).toString('utf8');
if (!css.includes('@font-face') || !css.includes('woff2')) throw Error('Expected WOFF2 font stylesheet');
await fs.mkdir('assets/fonts/google', {recursive:true});
const urls = [...new Set([...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map(match=>match[1]))];
const manifest = {stylesheet:source, files:[]};
for (const url of urls) {
  const bytes = await download(url);
  if (bytes.subarray(0,4).toString() !== 'wOF2') throw Error(`Invalid WOFF2 file: ${url}`);
  const hash = crypto.createHash('sha256').update(bytes).digest('hex');
  const file = `font-${hash.slice(0,16)}.woff2`;
  await fs.writeFile(`assets/fonts/google/${file}`, bytes);
  manifest.files.push({file,source:url,sha256:hash});
  css = css.split(url).join(`/assets/fonts/google/${file}`);
}
for (const family of ['oxanium','sarabun']) {
  const license = await download(`https://raw.githubusercontent.com/google/fonts/main/ofl/${family}/OFL.txt`);
  if (!license.toString().includes('SIL OPEN FONT LICENSE')) throw Error('Missing font license');
  await fs.writeFile(`assets/fonts/google/${family}-OFL.txt`, license);
}
if (/https?:/.test(css)) throw Error('External resource left in font CSS');
await fs.writeFile('assets/css/fonts.css', '/* Self-hosted Oxanium and Sarabun. License notices: /assets/fonts/google/. */\n' + css);
await fs.writeFile('assets/fonts/google/SOURCES.json', JSON.stringify(manifest,null,2)+'\n');
console.log(`Downloaded ${urls.length} WOFF2 files with both SIL Open Font License notices.`);

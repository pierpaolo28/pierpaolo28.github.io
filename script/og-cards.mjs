#!/usr/bin/env node
// Renders a 1200x630 share card (og:image / twitter:image) for every page in
// _site/og-manifest.json, which the build writes. Cards are committed under
// assets/img/og/ and wired up by _plugins/editorial.rb.
//
//   bundle exec jekyll build && node script/og-cards.mjs   # render new/changed cards
//   node script/og-cards.mjs --refresh                      # re-render all
//   node script/og-cards.mjs --needed                       # print how many need rendering (CI)
//
// Needs Playwright (`npx playwright install chromium`, or run inside the
// mcr.microsoft.com/playwright image). A card is re-rendered when its title,
// label, cover or the template version changes (tracked in _data/og_cards.json).

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SITE = join(ROOT, '_site');
const OUT = join(ROOT, 'assets/img/og');
const STATE = join(ROOT, '_data/og_cards.json');
const TEMPLATE_VERSION = 3;
const refresh = process.argv.includes('--refresh');

if (!existsSync(join(SITE, 'og-manifest.json'))) {
  console.error('Missing _site/og-manifest.json; run `bundle exec jekyll build` first.');
  process.exit(1);
}
const items = JSON.parse(readFileSync(join(SITE, 'og-manifest.json'), 'utf8'));
const state = !refresh && existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};
mkdirSync(OUT, { recursive: true });

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const coverSrc = (c) => (!c ? null : c); // site-relative paths resolve against the local server
const fontUrl = (f) => `/assets/fonts/${f}`;

function html(it) {
  const cover = coverSrc(it.cover);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Newsreader;src:url(${fontUrl('newsreader-roman.woff2')}) format('woff2');font-weight:200 800}
@font-face{font-family:Plex;src:url(${fontUrl('plexmono-400.woff2')}) format('woff2');font-weight:400}
@font-face{font-family:Plex;src:url(${fontUrl('plexmono-500.woff2')}) format('woff2');font-weight:500}
*{box-sizing:border-box;margin:0}
html,body{width:1200px;height:630px;overflow:hidden;background:#f4f0e8;color:#1c1a16}
body{display:grid;grid-template-columns:${cover ? '1fr 470px' : '1fr'}}
.t{display:flex;flex-direction:column;padding:60px 64px 56px;min-width:0}
.k{font:500 17px/1.3 Plex,monospace;letter-spacing:.11em;text-transform:uppercase;color:#ad3d1b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.h{flex:1;display:flex;align-items:center;min-height:0}
h1{font:400 var(--fs,72px)/1.02 Newsreader,serif;letter-spacing:-.022em;text-wrap:balance;overflow-wrap:anywhere}
.f{display:flex;justify-content:space-between;align-items:flex-end;border-top:1px solid #d9d2c4;padding-top:20px;font:400 17px/1.3 Plex,monospace;color:#5f5a51}
.f b{font:400 25px/1 Newsreader,serif;color:#1c1a16;letter-spacing:-.005em}
.c{position:relative;background:#e9e3d6}
.c img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.c.g{background:#ebe5d8}.c.g img{inset:36px;width:calc(100% - 72px);height:calc(100% - 72px);object-fit:contain;filter:drop-shadow(0 1px 0 #d9d2c4)}
.c::before{content:"";position:absolute;inset:0 auto 0 0;width:1px;background:#d9d2c4;z-index:1}
.dots{position:absolute;right:64px;top:150px;opacity:.9}
</style></head><body>
<div class="t">
  <p class="k">${esc(it.kicker || 'Pier Paolo Ippolito')}${it.date ? ` <span style="color:#8a8478">· ${esc(it.date)}</span>` : ''}</p>
  <div class="h"><h1 id="h" style="--fs:${cover ? 72 : 92}px">${esc(it.title)}</h1></div>
  <div class="f"><b>Pier Paolo Ippolito</b><span>ppiconsulting.dev</span></div>
</div>
${cover ? `<div class="c${/\.(png|gif|webp|svg)(\?|$)/i.test(cover) ? ' g' : ''}"><img id="cv" src="${esc(cover)}" alt=""></div>` : ''}
</body></html>`;
}

const hash = (it) => createHash('sha1').update(JSON.stringify([TEMPLATE_VERSION, it.title, it.kicker, it.cover, it.date])).digest('hex').slice(0, 12);
const todo = items.filter((it) => refresh || state[it.slug] !== hash(it) || !existsSync(join(OUT, `${it.slug}.jpg`)));
if (process.argv.includes('--needed')) { console.log(todo.length); process.exit(0); }
console.log(`cards: ${items.length}; to render: ${todo.length}`);
if (!todo.length) process.exit(0);
const { chromium } = await import('playwright');

// Serve _site over HTTP so fonts and local covers load exactly as on the site.
const TYPES = { '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
let current = '';
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/__og') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(current); }
  const file = join(SITE, path);
  if (!file.startsWith(SITE) || !existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;
const show = async (markup) => { current = markup; await page.goto(`${ORIGIN}/__og`, { waitUntil: 'domcontentloaded' }); await page.evaluate(() => document.fonts.ready); };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
let done = 0; const coverFailed = [];
for (const it of todo) {
  await show(html(it));
  const ok = await page.evaluate(() => new Promise((res) => {
    const img = document.getElementById('cv');
    if (!img) return res(true);
    const fin = () => res(img.complete && img.naturalWidth > 0);
    if (img.complete) return fin();
    img.onload = fin; img.onerror = fin; setTimeout(fin, 15000);
  }));
  if (!ok) { // cover unreachable: fall back to the text-only layout
    coverFailed.push(it.url);
    await show(html({ ...it, cover: null }));
  }
  const fontsOk = await page.evaluate(() => document.fonts.check('72px Newsreader') && [...document.fonts].every((f) => f.status !== 'error'));
  if (!fontsOk) throw new Error(`fonts failed to load for ${it.url}`);
  // Fit the title: shrink until it fits its box (long titles), never below 40px.
  await page.evaluate(() => {
    const h = document.getElementById('h'); const box = h.parentElement;
    let size = parseFloat(getComputedStyle(h).fontSize);
    while ((h.scrollHeight > box.clientHeight || h.scrollWidth > box.clientWidth) && size > 40) { size -= 2; h.style.fontSize = size + 'px'; }
  });
  await page.screenshot({ path: join(OUT, `${it.slug}.jpg`), type: 'jpeg', quality: 84 });
  state[it.slug] = hash(it);
  if (++done % 25 === 0) { writeFileSync(STATE, JSON.stringify(state, null, 1) + '\n'); console.log(`  ${done}/${todo.length}`); }
}
await browser.close();
server.close();
mkdirSync(join(ROOT, '_data'), { recursive: true });
writeFileSync(STATE, JSON.stringify(Object.fromEntries(Object.entries(state).sort()), null, 1) + '\n');
console.log(`rendered ${done}` + (coverFailed.length ? `; cover unreachable (text-only card): ${coverFailed.join(', ')}` : ''));

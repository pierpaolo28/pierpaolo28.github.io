// Renders the icon set into assets/img/icons/ from the site's hand-drawn
// "P.P.I." logo (assets/img/logo.svg). Needs Playwright.
//   node script/favicons.mjs
// Then build the .ico (16/32/48) with ImageMagick:
//   magick assets/img/icons/favicon-{16x16,32x32,48x48}.png assets/img/icons/favicon.ico
//   cp assets/img/icons/favicon.ico favicon.ico && rm assets/img/icons/favicon-48x48.png
// and bump the ?v= query in _includes/head.html and manifest.json.
//
// The logo is about 4:1 with hairline strokes, so the strokes are thickened
// slightly, and at 16px (where the full mark would be ~4px tall) the logo's own
// first "P." is used instead.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets/img/icons');
const logo = readFileSync(join(ROOT, 'assets/img/logo.svg'), 'utf8');
const paths = [...logo.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
if (paths.length !== 6) throw new Error(`expected 6 logo paths, found ${paths.length}`);

const INK = '#1c1a16', PAPER = '#f4f0e8';
// [file, size, which paths, padding (of 64), corner radius, opaque background]
const jobs = [
  ['favicon-16x16.png', 16, [0, 3], 10, 14, false],
  ['favicon-32x32.png', 32, null, 7, 14, false],
  ['favicon-48x48.png', 48, null, 7, 14, false],
  ['apple-touch-icon.png', 180, null, 11, 0, true], // iOS applies its own mask
  ['android-chrome-192x192.png', 192, null, 7, 14, false],
  ['android-chrome-512x512.png', 512, null, 7, 14, false],
  ['maskable_icon.png', 512, null, 10, 0, true], // inside the 80% safe zone
];

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<body style="margin:0"><div id="r" style="line-height:0"></div></body>');
for (const [name, size, pick, pad, rx, opaque] of jobs) {
  const ds = pick ? pick.map((i) => paths[i]) : paths;
  await page.evaluate(({ ds, size, pad, rx, INK, PAPER }) => {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    const r = document.getElementById('r');
    r.replaceChildren(svg);
    const g = document.createElementNS(NS, 'g');
    ds.forEach((d) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      g.append(p);
    });
    svg.append(g);
    const b = g.getBBox(); // logo path units, y pointing up
    const W = 64 - 2 * pad;
    const s = Math.min(W / b.width, W / b.height);
    const w = b.width * s, h = b.height * s;
    // Extra stroke in units of the 64 grid: heavier for the single "P." used at 16px.
    const stroke = (ds.length > 2 ? 1.15 : 2.8) / s;
    g.setAttribute('transform', `translate(${(64 - w) / 2} ${(64 + h) / 2}) scale(${s} ${-s}) translate(${-b.x} ${-b.y})`);
    g.setAttribute('fill', PAPER);
    g.setAttribute('stroke', PAPER);
    g.setAttribute('stroke-width', stroke);
    g.setAttribute('stroke-linejoin', 'round');
    const bg = document.createElementNS(NS, 'rect');
    bg.setAttribute('width', 64);
    bg.setAttribute('height', 64);
    bg.setAttribute('rx', rx);
    bg.setAttribute('fill', INK);
    svg.prepend(bg);
  }, { ds, size, pad, rx, INK, PAPER });
  await page.locator('#r svg').screenshot({ path: join(OUT, name), omitBackground: !opaque });
  console.log('wrote', name);
}
await browser.close();

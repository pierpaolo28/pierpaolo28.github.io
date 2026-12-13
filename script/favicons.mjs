// Renders the "ppi" icon set into assets/img/icons/ (needs Playwright).
//   node script/favicons.mjs
// Then build the .ico (16/32/48) with ImageMagick:
//   magick assets/img/icons/favicon-{16x16,32x32,48x48}.png assets/img/icons/favicon.ico
//   cp assets/img/icons/favicon.ico favicon.ico && rm assets/img/icons/favicon-48x48.png
// and bump the ?v= query in _includes/head.html and manifest.json.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets/img/icons');
const INK = '#1c1a16', PAPER = '#f4f0e8', ACC = '#e0623b';

// Dotless "ı" plus a terracotta dot. The heavier cut is used at 16px only,
// where the regular strokes would thin out.
const glyph = {
  regular: `<text x="31" y="41" text-anchor="middle" font-family="N" font-weight="600" font-size="38" letter-spacing="-1.5" fill="${PAPER}">ppı</text><circle cx="49.6" cy="16.5" r="4.4" fill="${ACC}"/>`,
  small: `<text x="32" y="43" text-anchor="middle" font-family="N" font-weight="750" font-size="44" letter-spacing="-3" fill="${PAPER}">ppı</text><circle cx="52.3" cy="13.5" r="5" fill="${ACC}"/>`,
};
const svg = (g, { rx = 14, scale = 1 } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${rx}" fill="${INK}"/><g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${glyph[g]}</g></svg>`;

const jobs = [
  ['favicon-16x16.png', 16, svg('small')],
  ['favicon-32x32.png', 32, svg('regular')],
  ['favicon-48x48.png', 48, svg('regular')],
  ['apple-touch-icon.png', 180, svg('regular', { rx: 0, scale: 0.86 }), true], // iOS applies its own mask
  ['android-chrome-192x192.png', 192, svg('regular')],
  ['android-chrome-512x512.png', 512, svg('regular')],
  ['maskable_icon.png', 512, svg('regular', { rx: 0, scale: 0.74 }), true], // inside the 80% safe zone
];

const font = readFileSync(join(ROOT, 'assets/fonts/newsreader-roman.woff2')).toString('base64');
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(`<style>@font-face{font-family:N;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:200 800}body{margin:0}</style><div id="r" style="line-height:0"></div>`);
await page.evaluate(() => Promise.all([document.fonts.load('600 20px N'), document.fonts.load('750 20px N')]));
if (!(await page.evaluate(() => document.fonts.check('600 20px N')))) throw new Error('Newsreader did not load');
for (const [name, size, s, opaque] of jobs) {
  await page.evaluate(([s, size]) => {
    document.getElementById('r').innerHTML = s.replace('<svg ', `<svg width="${size}" height="${size}" `);
  }, [s, size]);
  await page.locator('#r svg').screenshot({ path: join(OUT, name), omitBackground: !opaque });
  console.log('wrote', name);
}
await browser.close();

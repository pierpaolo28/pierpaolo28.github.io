#!/usr/bin/env node
// Saves the Product Hunt badges shown on /products/ into the site, so readers'
// browsers never contact Product Hunt (which sets a cookie). The deploy
// workflow runs this before every build and once a week, so the upvote count
// on the "featured" badge stays current.
//
//   npm run producthunt
//
// To add a badge: copy the image address from Product Hunt's embed code into
// BADGES below, run the command, and use /assets/img/producthunt/<name>.svg
// as the image in the page. If Product Hunt is unreachable or returns
// anything other than a plain SVG, the committed copy is kept.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const BADGES = {
  'awesome-fde-featured': 'https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1217698&theme=light',
  'linkaout-follow': 'https://api.producthunt.com/widgets/embed-image/v1/follow.svg?product_id=1002599&theme=light',
};

const ROOT = new URL('..', import.meta.url).pathname;
const DIR = join(ROOT, 'assets/img/producthunt');
mkdirSync(DIR, { recursive: true });

for (const [name, url] of Object.entries(BADGES)) {
  const out = join(DIR, `${name}.svg`);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'ppiconsulting-site-build' }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const svg = await res.text();
    if (!/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/.test(svg) || /<script|<foreignObject|\son\w+\s*=|href\s*=\s*["']\s*(https?:|javascript:)/i.test(svg)) {
      throw new Error('not a plain SVG');
    }
    const before = existsSync(out) ? readFileSync(out, 'utf8') : '';
    if (svg !== before) writeFileSync(out, svg);
    console.log(`${name}: ${svg === before ? 'unchanged' : 'updated'}`);
  } catch (e) {
    console.log(`${name}: kept the saved copy (${e.message})`);
  }
}

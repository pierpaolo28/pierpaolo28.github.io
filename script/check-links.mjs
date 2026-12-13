#!/usr/bin/env node
// Checks every internal link and asset reference in the built site (_site).
// Exits with an error listing broken ones, so CI stops before deploying.
//
//   bundle exec jekyll build && node script/check-links.mjs
//
// Internal = relative URLs and absolute URLs on the site's own domain.
// External sites are not fetched (they fail for reasons outside our control).

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, posix } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SITE = process.argv[2] ? join(process.cwd(), process.argv[2]) : join(ROOT, '_site');
const HOST = 'ppiconsulting.dev';

// Paths on this domain that are served by other GitHub repositories
// (project sites), so they never exist in this build.
const OTHER_REPOS = ['thesis_book', 'Epidemics-Modelling'];

// Large standalone exports (notebooks, R/Shiny output) carry their own
// internal links and are checked only for links pointing back into the site.
const SKIP_DIRS = ['Projects/python_on_the_web'];

if (!existsSync(SITE)) { console.error('Missing _site; run `bundle exec jekyll build` first.'); process.exit(1); }

const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : p.endsWith('.html') && files.push(p); } };
walk(SITE);

const exists = (path) => {
  const p = join(SITE, path);
  if (existsSync(p) && statSync(p).isFile()) return true;
  if (existsSync(join(p, 'index.html'))) return true;
  return existsSync(p + '.html');
};

const broken = new Map();
const attr = /\s(?:href|src|poster|data-src|data-consent-src)\s*=\s*(["'])(.*?)\1/gi;
const srcset = /\ssrcset\s*=\s*(["'])(.*?)\1/gi;
let checked = 0;

for (const file of files) {
  const rel = '/' + file.slice(SITE.length + 1);
  if (SKIP_DIRS.some((d) => rel.startsWith('/' + d))) continue;
  let html = readFileSync(file, 'utf8');
  if (/http-equiv=["']refresh/i.test(html) && html.length < 2000) continue; // redirect stubs
  // Ignore comments, code samples and inline scripts/styles: URLs there are not links.
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  html = html.replace(/<(script|style|pre|code|textarea|template)\b[\s\S]*?<\/\1>/gi, '');
  const urls = [];
  for (const m of html.matchAll(attr)) urls.push(m[2]);
  for (const m of html.matchAll(srcset)) for (const part of m[2].split(',')) urls.push(part.trim().split(/\s+/)[0]);
  for (let raw of urls) {
    raw = raw.replace(/&amp;/g, '&').trim();
    if (!raw || raw.startsWith('#') || /^(mailto|tel|javascript|data|blob|about):/i.test(raw) || raw.includes('{{')) continue;
    if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https?:/i.test(raw)) continue;
    // Resolve exactly as a browser would (handles ../, /../ and backslashes).
    const u = new URL(raw, `https://${HOST}${rel}`);
    if (u.hostname !== HOST && u.hostname !== 'www.' + HOST) continue;
    let path = u.pathname;
    try { path = decodeURI(path); } catch { /* keep as is */ }
    if (OTHER_REPOS.some((r) => path === `/${r}` || path.startsWith(`/${r}/`))) continue;
    checked++;
    if (!exists(path)) {
      if (!broken.has(path)) broken.set(path, new Set());
      broken.get(path).add(rel);
    }
  }
}

console.log(`checked ${checked} internal links in ${files.length} pages`);
if (broken.size) {
  console.error(`\n${broken.size} broken internal link target(s):`);
  for (const [path, pages] of broken) console.error(`  ${path}\n      linked from ${[...pages].slice(0, 5).join(', ')}${pages.size > 5 ? ` (+${pages.size - 5} more)` : ''}`);
  process.exit(1);
}

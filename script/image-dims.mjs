#!/usr/bin/env node
// Records the intrinsic size of every image used in post bodies so the build
// can (a) write width/height attributes (no layout shift) and (b) decide which
// images are large enough to break out of the text column.
//
//   node script/image-dims.mjs            # add any images not yet measured
//   node script/image-dims.mjs --refresh  # re-measure everything
//
// Only the first bytes of each file are read (HTTP Range for remote images).
// Output: _data/image_dims.json  { "<url or /path>": [width, height] }

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, openSync, readSync, closeSync, mkdirSync } from 'node:fs';
import { join, extname, posix } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ROOT = new URL('..', import.meta.url).pathname;
const OUT = join(ROOT, '_data/image_dims.json');
const DIRS = ['_posts', '_tips', '_work', '_publications', '_books'].map((d) => `content/${d}`);
const refresh = process.argv.includes('--refresh');

const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : ['.md', '.markdown', '.html'].includes(extname(p)) ? [p] : [];
});

// Collect image URLs from markdown ![](…) and HTML src="…".
const urls = new Set();
for (const dir of DIRS) {
  if (!existsSync(join(ROOT, dir))) continue;
  for (const file of walk(join(ROOT, dir))) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)|<img[^>]+src=["']([^"']+)["']/g)) {
      const u = (m[1] || m[2]).trim();
      if (/^data:/.test(u) || u.includes('{{')) continue;
      if (/^https?:\/\//.test(u)) urls.add(u);
      else if (u.startsWith('/')) urls.add(posix.normalize(u)); // "/../assets/x.png" -> "/assets/x.png" (as browsers resolve it)
    }
  }
}

// --- header parsers --------------------------------------------------------
function size(buf) {
  const b = buf;
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)]; // PNG
  if (b.length >= 10 && b.toString('ascii', 0, 3) === 'GIF') return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (b.length >= 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) { // JPEG: walk segments to a SOFn marker
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      const len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + len;
    }
  }
  if (b.length >= 12 && b.toString('ascii', 4, 8) === 'ftyp') { // MP4 (GIFs served as video): the first track
    const at = b.indexOf('tkhd') - 4;                             // header ends with width/height in 16.16 fixed point
    const len = at >= 0 ? b.readUInt32BE(at) : 0;
    if (len >= 84 && at + len <= b.length) return [b.readUInt32BE(at + len - 8) >>> 16, b.readUInt32BE(at + len - 4) >>> 16];
  }
  if (b.toString('utf8', 0, Math.min(b.length, 2048)).includes('<svg')) {
    const s = b.toString('utf8');
    const vb = s.match(/viewBox=["'][\d.\s-]*?([\d.]+)[\s,]+([\d.]+)["']/);
    if (vb) return [Math.round(+vb[1]), Math.round(+vb[2])];
    const w = s.match(/<svg[^>]*?\swidth=["']([\d.]+)(?:px)?["']/), h = s.match(/<svg[^>]*?\sheight=["']([\d.]+)(?:px)?["']/);
    if (w && h) return [Math.round(+w[1]), Math.round(+h[1])];
  }
  return null;
}

async function head(url, bytes) {
  if (url.startsWith('/')) {
    const p = join(ROOT, decodeURI(url.split(/[?#]/)[0]));
    if (!existsSync(p)) return null;
    const fd = openSync(p, 'r'); const buf = Buffer.alloc(bytes); const n = readSync(fd, buf, 0, bytes, 0); closeSync(fd);
    return buf.subarray(0, n);
  }
  // Legacy Medium host rate-limits hard; its current CDN serves the same file
  // and never upscales, so resize:fit:4000 returns the original size (<= 4000).
  const m = url.match(/^https?:\/\/cdn-images-1\.medium\.com\/max\/\d+\/(.+)$/);
  const fetchUrl = m ? `https://miro.medium.com/v2/resize:fit:4000/${m[1]}` : url;
  let res;
  for (let attempt = 0; attempt < 6; attempt++) {
    res = await fetch(fetchUrl, { headers: { Range: `bytes=0-${bytes - 1}`, 'User-Agent': 'image-dims/1.0' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
    if (res.status !== 429 && res.status < 500) break;
    res.body?.cancel().catch(() => {});
    const wait = Number(res.headers.get('retry-after')) * 1000 || 2000 * 2 ** attempt; // honour Retry-After, else back off
    await sleep(Math.min(wait, 60000));
  }
  if (!res.ok && res.status !== 206) return null;
  const reader = res.body.getReader(); const chunks = []; let got = 0;
  while (got < bytes) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; }
  reader.cancel().catch(() => {});
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

async function measure(url) {
  for (const bytes of [65536, 524288]) { // some JPEGs carry large EXIF blocks before SOF
    try { const buf = await head(url, bytes); const s = buf && size(buf); if (s && s[0] > 0 && s[1] > 0) return s; } catch { /* retry larger / give up */ }
  }
  return null;
}

const dims = !refresh && existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const todo = [...urls].filter((u) => !(u in dims));
let ok = 0; const failed = [];
const CONCURRENCY = 2; // stay well under CDN rate limits
for (let i = 0; i < todo.length; i += CONCURRENCY) {
  await Promise.all(todo.slice(i, i + CONCURRENCY).map(async (u) => {
    const s = await measure(u);
    if (s) { dims[u] = s; ok++; } else failed.push(u);
  }));
  if (todo[i].startsWith('http')) await sleep(250);
  if (i % 20 === 0) save(); // keep progress if interrupted
}
function save() {
  const sorted = Object.fromEntries(Object.keys(dims).sort().map((k) => [k, dims[k]]));
  mkdirSync(join(ROOT, '_data'), { recursive: true });
  writeFileSync(OUT, JSON.stringify(sorted, null, 0).replace(/\],"/g, '],\n"').replace(/^\{/, '{\n').replace(/\}$/, '\n}') + '\n');
  return sorted;
}
const sorted = save();
console.log(`images referenced: ${urls.size}; newly measured: ${ok}; failed: ${failed.length}; stored: ${Object.keys(sorted).length}`);
if (failed.length) console.log('failed:\n  ' + failed.join('\n  '));

#!/usr/bin/env node
// Copies images that pages still load from Medium's CDN into the site, so
// they can't disappear with Medium and readers' browsers never contact it.
//
//   npm run medium-images                                   # every page
//   npm run medium-images -- content/_posts/2024-05-01-My-Post.md
//
// Each image is downloaded once, at its original size, into assets/img/medium/:
//   name.png                      the image, at most 2400px wide
//   name-700.png, name-1400.png   smaller copies the build offers to smaller screens
//   name.mp4 + name.poster.jpg    instead of the GIF, for animated GIFs over 1 MB
// and the page is pointed at the local file. Run it again at any time: images
// already copied are reused. Afterwards run `npm run images`. Needs ffmpeg.

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync, copyFileSync, unlinkSync, mkdtempSync, rmSync } from 'node:fs';
import { join, extname, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const ROOT = new URL('..', import.meta.url).pathname;
const OUT_DIR = 'assets/img/medium';
const MAX = 2400;               // widest copy kept (2x a wide figure)
const WIDTHS = [700, 1400];     // must match SRCSET_WIDTHS in _plugins/editorial.rb
const GIF_VIDEO_MIN = 1_000_000;
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/gif': 'gif', 'image/webp': 'webp' };

// Every form Medium has used: cdn-images-1.medium.com/max/800/<id>,
// miro.medium.com/max/720/<id>, miro.medium.com/v2/resize:fit:1400/format:webp/<id>.
const MEDIUM = /https?:\/\/(?:cdn-images-1|miro)\.medium\.com\/(?:max\/\d+\/|v2\/(?:(?:resize|format):[^/\s)"']+\/)*)?(\d\*[A-Za-z0-9_-]+(?:\.(?:png|jpe?g|gif|webp))?)/g;

for (const tool of ['ffmpeg', 'ffprobe']) {
  try { execFileSync(tool, ['-version'], { stdio: 'ignore' }); }
  catch { console.error(`${tool} is required (brew install ffmpeg / apt install ffmpeg)`); process.exit(1); }
}

const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : ['.md', '.markdown', '.html'].includes(extname(p)) ? [p] : [];
});
const args = process.argv.slice(2);
const files = args.length ? args.map((f) => join(process.cwd(), f)) : ['content', '_pages'].flatMap((d) => walk(join(ROOT, d)));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const outAbs = join(ROOT, OUT_DIR);
mkdirSync(outAbs, { recursive: true });
const size = (p) => statSync(p).size;
const probe = (p, extra = []) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', ...extra, '-select_streams', 'v:0',
  '-show_entries', 'stream=width,pix_fmt,nb_read_packets', '-of', 'json', p])).streams[0];
const ffmpeg = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);

async function download(id) {
  // Medium's "/v2/<id>" serves the original upload. Ids ending in .webp are
  // Medium-made copies; the original sits under the same id as .png/.jpeg.
  const bare = id.replace(/\.(png|jpe?g|gif|webp)$/i, '');
  const tries = [id, ...(id.endsWith('.webp') ? ['png', 'jpeg', 'gif'].map((e) => `${bare}.${e}`) : [])];
  for (const t of tries) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const res = await fetch(`https://miro.medium.com/v2/${t}`, { headers: { 'User-Agent': 'medium-images/1.0' }, signal: AbortSignal.timeout(120000) }).catch(() => null);
      if (res?.ok && EXT[res.headers.get('content-type')]) return { ext: EXT[res.headers.get('content-type')], buf: Buffer.from(await res.arrayBuffer()) };
      if (res && res.status < 500 && res.status !== 429) break; // 404: try the next form
      await sleep(2000 * 2 ** attempt);
    }
  }
  return null;
}

function pngFormat(pix) {
  if (/^(gray|monob|monow)/.test(pix)) return 'gray';
  if (/^ya/.test(pix)) return 'ya8';
  if (/^rgb(24|48)/.test(pix)) return 'rgb24';
  return 'rgba'; // rgba, pal8 (may carry transparency), …
}

// Writes the local copies for one original; returns the path pages should use.
function store(base, ext, file) {
  const info = probe(file, ext === 'gif' ? ['-count_packets'] : []);
  if (ext === 'gif') {
    if (Number(info.nb_read_packets) > 1 && size(file) > GIF_VIDEO_MIN) {
      const gif = join(outAbs, `${base}.gif`);
      copyFileSync(file, gif);
      execFileSync('sh', [join(ROOT, 'script/gif-video.sh'), gif], { stdio: ['ignore', 'ignore', 'inherit'] });
      unlinkSync(gif); // the video replaces it; no one outside links to this copy
      return `${base}.mp4`;
    }
    copyFileSync(file, join(outAbs, `${base}.gif`));
    return `${base}.gif`;
  }
  const main = join(outAbs, `${base}.${ext}`);
  const enc = (w, out) => ffmpeg(['-i', file, '-frames:v', '1', '-vf',
    ext === 'png' ? `scale=${w}:-1:flags=lanczos,format=${pngFormat(info.pix_fmt)}` : `scale=${w}:-1:flags=lanczos,format=${/444/.test(info.pix_fmt) ? 'yuvj444p' : 'yuvj420p'}`,
    ...(ext === 'png' ? ['-compression_level', '9', '-pred', 'mixed'] : ['-q:v', '3']), out]);
  if (info.width > MAX && ext !== 'webp') enc(MAX, main); else copyFileSync(file, main);
  for (const w of WIDTHS) {
    if (info.width <= w || ext === 'webp') continue;
    const out = join(outAbs, `${base}-${w}.${ext}`);
    enc(w, out);
    if (size(out) >= size(main)) unlinkSync(out); // no saving: the full copy is served instead
  }
  return `${base}.${ext}`;
}

// Reuse what an earlier run already copied.
const existing = new Map();
for (const f of readdirSync(outAbs)) {
  if (f.endsWith('.poster.jpg') || new RegExp(`-(${WIDTHS.join('|')})\\.\\w+$`).test(f)) continue;
  const m = f.match(/^(.+)\.(png|jpe?g|gif|webp|mp4)$/);
  if (m) existing.set(m[1], f);
}

const local = new Map(); // Medium id -> /assets/img/medium/<file>
const failed = [];
const tmp = mkdtempSync(join(tmpdir(), 'medium-images-'));
let changed = 0;
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const ids = [...new Set([...text.matchAll(MEDIUM)].map((m) => m[1]))];
  if (!ids.length) continue;
  for (const id of ids) {
    if (local.has(id)) continue;
    const base = id.replace('*', '-').replace(/\.(png|jpe?g|gif|webp)$/i, '');
    if (existing.has(base)) { local.set(id, `/${OUT_DIR}/${existing.get(base)}`); continue; }
    const got = await download(id);
    if (!got) { failed.push(id); continue; }
    const orig = join(tmp, `${base}.${got.ext}`);
    writeFileSync(orig, got.buf);
    try {
      const name = store(base, got.ext, orig);
      existing.set(base, name);
      local.set(id, `/${OUT_DIR}/${name}`);
    } catch (e) { failed.push(`${id} (${e.message.split('\n')[0]})`); }
    unlinkSync(orig);
  }
  const next = text.replace(MEDIUM, (url, id) => local.get(id) || url);
  if (next !== text) { writeFileSync(file, next); changed++; console.log(`updated ${relative(ROOT, file)}`); }
}
rmSync(tmp, { recursive: true, force: true });
console.log(`${local.size} images local; ${changed} files updated` + (failed.length ? `; failed:\n  ${failed.join('\n  ')}` : ''));
if (changed) console.log('Next: npm run images');
process.exit(failed.length ? 1 : 0);

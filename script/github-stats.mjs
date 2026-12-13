#!/usr/bin/env node
// Writes _data/github.json: yearly GitHub contributions plus profile stats,
// used by the home page (facts row and the "code" step of the archive story).
//
//   node script/github-stats.mjs [login]
//
// With GITHUB_TOKEN set (as in GitHub Actions) it uses the GraphQL API.
// Without a token it falls back to the public REST API and the public
// contributions page. If fetching fails, the existing file is kept, so a
// GitHub outage never breaks a deploy.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const OUT = join(ROOT, '_data/github.json');
const config = readFileSync(join(ROOT, '_config.yml'), 'utf8');
const LOGIN = process.argv[2] || (config.match(/^\s+github:\s*"?([\w-]+)"?/m) || [])[1] || 'pierpaolo28';
const TOKEN = process.env.GITHUB_TOKEN;
const UA = { 'User-Agent': 'ppiconsulting-site-build', Accept: 'application/vnd.github+json' };

async function json(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { ...UA, ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}), ...init.headers }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function profile() {
  const user = await json(`https://api.github.com/users/${LOGIN}`);
  let stars = 0;
  for (let page = 1; page < 10; page++) {
    const repos = await json(`https://api.github.com/users/${LOGIN}/repos?per_page=100&type=owner&page=${page}`);
    stars += repos.filter((r) => !r.fork).reduce((s, r) => s + r.stargazers_count, 0);
    if (repos.length < 100) break;
  }
  return { followers: user.followers, public_repos: user.public_repos, stars, created: user.created_at };
}

async function yearsGraphQL(firstYear, lastYear) {
  const parts = [];
  for (let y = firstYear; y <= lastYear; y++) {
    parts.push(`y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { contributionCalendar { totalContributions } }`);
  }
  const body = JSON.stringify({ query: `query { user(login: "${LOGIN}") { ${parts.join(' ')} } }` });
  const data = await json('https://api.github.com/graphql', { method: 'POST', body });
  if (data.errors) throw new Error(JSON.stringify(data.errors));
  return Object.entries(data.data.user).map(([k, v]) => ({ year: +k.slice(1), contributions: v.contributionCalendar.totalContributions }));
}

async function yearsPublicPage(firstYear, lastYear) {
  const out = [];
  for (let y = firstYear; y <= lastYear; y++) {
    const res = await fetch(`https://github.com/users/${LOGIN}/contributions?from=${y}-01-01&to=${y}-12-31`, { headers: { 'User-Agent': UA['User-Agent'] }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`${res.status} contributions page ${y}`);
    const html = (await res.text()).replace(/\s+/g, ' ');
    const m = html.match(/([\d,]+) contributions? in (\d{4})/);
    if (!m || +m[2] !== y) throw new Error(`could not read contributions for ${y}`);
    out.push({ year: y, contributions: +m[1].replace(/,/g, '') });
  }
  return out;
}

try {
  const p = await profile();
  const firstYear = new Date(p.created).getUTCFullYear();
  const lastYear = new Date().getUTCFullYear();
  let years; let source;
  if (TOKEN) {
    try { years = await yearsGraphQL(firstYear, lastYear); source = 'graphql'; } catch (e) { console.warn('GraphQL failed, using public page:', e.message); }
  }
  if (!years) { years = await yearsPublicPage(firstYear, lastYear); source = 'public-page'; }
  const total = years.reduce((s, y) => s + y.contributions, 0);
  const peak = years.reduce((a, b) => (b.contributions > a.contributions ? b : a));
  const data = {
    login: LOGIN, url: `https://github.com/${LOGIN}`, fetched_at: new Date().toISOString(), source,
    followers: p.followers, public_repos: p.public_repos, stars: p.stars,
    first_year: (years.find((y) => y.contributions > 0) || { year: firstYear }).year, total, peak_year: peak.year, peak_count: peak.contributions, years,
  };
  mkdirSync(join(ROOT, '_data'), { recursive: true });
  writeFileSync(OUT, JSON.stringify(data, null, 2) + '\n');
  console.log(`github: ${total} contributions ${firstYear}–${lastYear} (${source}); ${p.followers} followers, ${p.stars} stars, ${p.public_repos} repos`);
} catch (e) {
  console.warn(`github stats not updated (${e.message}); ${existsSync(OUT) ? 'keeping the existing _data/github.json' : 'no data file, the home page hides GitHub stats'}`);
}

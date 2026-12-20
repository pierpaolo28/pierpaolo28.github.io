// Shared client-side loader & hybrid semantic search engine over
// /assets/data/semantic.json (reused by Services Advisor, Blog Study Track,
// and WebMCP tools). Zero dependencies.

let cachedPromise = null;

export function loadSemantic() {
  if (!cachedPromise) {
    const url = new URL(`../data/semantic.json${new URL(import.meta.url).search}`, import.meta.url);
    cachedPromise = fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
  }
  return cachedPromise;
}

export function stemWord(w, synonyms) {
  if (synonyms?.[w]) return synonyms[w];
  if (w.length <= 4) return w;
  let s = w;
  if (s.endsWith('ies') && s.length > 5) s = s.slice(0, -3) + 'y';
  else if (s.endsWith('ing') && s.length > 6) s = s.slice(0, -3);
  else if (s.endsWith('tion') && s.length > 7) s = s.slice(0, -4);
  else if (s.endsWith('ment') && s.length > 7) s = s.slice(0, -4);
  else if (s.endsWith('ness') && s.length > 7) s = s.slice(0, -4);
  else if (s.endsWith('ed') && s.length > 5 && !s.endsWith('eed')) s = s.slice(0, -2);
  else if (s.endsWith('es') && s.length > 5 && /(sh|ch|x|z|s)es$/.test(s)) s = s.slice(0, -2);
  else if (s.endsWith('s') && !/(ss|us|is)$/.test(s) && s.length > 4) s = s.slice(0, -1);
  return synonyms?.[s] || s;
}

export function extractQuery(raw, synonyms) {
  const words = raw.toLowerCase().match(/[a-z0-9+#]{2,28}/g) || [];
  const stems = words.map((w) => stemWord(w, synonyms));
  const out = new Set(stems);
  for (let i = 0; i < stems.length - 1; i++) {
    if (stems[i] !== stems[i + 1]) out.add(`${stems[i]} ${stems[i + 1]}`);
  }
  return { rawWords: words, terms: [...out] };
}

export function searchSemantic(data, rawQuery, { limit = 8, kinds = null } = {}) {
  const q = rawQuery.trim();
  if (!q || !data?.nodes?.length) return [];
  const { rawWords, terms } = extractQuery(q, data.synonyms);
  const nodes = data.nodes;
  const direct = new Float64Array(nodes.length);

  nodes.forEach((sn, i) => {
    const titleLow = (sn.title || '').toLowerCase();
    let score = 0;
    for (const w of rawWords) {
      if (w.length >= 3 && titleLow.includes(w)) score += 0.75;
    }
    for (const [term, weight] of sn.t || []) {
      for (const qt of terms) {
        if (term === qt) score += weight * 2.4;
        else if (qt.length >= 4 && term.includes(qt)) score += weight * 1.05;
      }
    }
    direct[i] = score;
  });

  // 1-hop LSA neighbour diffusion
  const scores = new Float64Array(direct);
  nodes.forEach((sn, i) => {
    if (direct[i] <= 0) return;
    for (const [nbr, sim] of sn.n || []) {
      scores[nbr] += direct[i] * sim * 0.45;
    }
  });

  const all = [];
  nodes.forEach((sn, i) => {
    if (scores[i] <= 0.14 || !sn.u) return;
    if (kinds && !kinds.includes(sn.k)) return;
    all.push({
      title: sn.title,
      url: sn.u,
      kind: sn.k || 'Essay',
      year: sn.yr || null,
      minutes: sn.m || 5,
      concepts: sn.c || [],
      score: scores[i],
    });
  });

  (data.extras || []).forEach((ex) => {
    if (kinds && !kinds.includes(ex.k)) return;
    const titleLow = (ex.t || '').toLowerCase();
    let score = 0;
    for (const w of rawWords) {
      if (w.length >= 3 && titleLow.includes(w)) score += 0.7;
    }
    for (const [term, weight] of ex.w || []) {
      for (const qt of terms) {
        if (term === qt) score += weight * 2.2;
        else if (qt.length >= 4 && term.includes(qt)) score += weight * 0.95;
      }
    }
    for (const [nbr, sim] of ex.n || []) {
      if (direct[nbr] > 0) score += direct[nbr] * sim * 0.4;
    }
    if (score > 0.16) {
      all.push({
        title: ex.t,
        url: ex.u,
        kind: ex.k,
        year: ex.y || null,
        minutes: ex.m || 4,
        concepts: [],
        score,
      });
    }
  });

  all.sort((a, b) => b.score - a.score);
  return all.slice(0, limit);
}

// Assemble a sequenced multi-format study track fitting `budgetMinutes`.
export function buildStudyTrack(data, goal, budgetMinutes = 45) {
  const pool = searchSemantic(data, goal, { limit: 24 });
  if (!pool.length) return { items: [], totalMinutes: 0 };

  const essays = pool.filter((p) => p.kind === 'Essay');
  const tips = pool.filter((p) => p.kind === 'Tip');
  const handsOn = pool.filter((p) => p.kind === 'Project' || p.kind === 'Publication');
  const books = pool.filter((p) => p.kind === 'Book');

  // Sequence: 1 foundational/core essay -> hands-on tip or project -> deeper essay -> book/extra
  const ordered = [];
  const seen = new Set();
  const pushItem = (it, role) => {
    if (!it || seen.has(it.url)) return false;
    seen.add(it.url);
    ordered.push({ ...it, role });
    return true;
  };

  // Start with the highest-relevance essay (or best overall if none)
  pushItem(essays[0] || pool[0], 'Start here');
  if (essays[1]) pushItem(essays[1], 'Go deeper');
  if (tips[0]) pushItem(tips[0], 'Practical tip');
  if (handsOn[0]) pushItem(handsOn[0], handsOn[0].kind === 'Project' ? 'Hands-on project' : 'Research');
  if (essays[2]) pushItem(essays[2], 'Further reading');
  if (books[0]) pushItem(books[0], 'Book notes');
  for (const p of pool) pushItem(p, p.kind);

  // Fit within budget (always keep at least the top 2 items so a long essay never returns empty)
  const picked = [];
  let total = 0;
  for (const item of ordered) {
    const mins = Math.max(2, item.minutes || 5);
    if (picked.length >= 2 && total + mins > budgetMinutes) continue;
    if (picked.length >= 6) break;
    picked.push(item);
    total += mins;
  }
  return { items: picked, totalMinutes: total };
}

export const SERVICE_TRACKS = [
  {
    id: 'pm-strategy',
    title: 'Product Management & Strategy',
    summary: 'AI product roadmaps, forward-deployed architecture, agent evaluation harnesses, and go-to-market framing.',
    keywords: ['product', 'strategy', 'roadmap', 'pm', 'agent', 'agents', 'adk', 'eval', 'evaluation', 'enterprise', 'architecture', 'llm', 'genai', 'ai', 'platform', 'cli', 'customer', 'deployment', 'production', 'sdlc', 'workflow', 'fde', 'forward'],
    fallbackQuery: 'AI agents evaluation product management',
  },
  {
    id: 'angel-mentoring',
    title: 'Angel Investment & Start-up Mentoring',
    summary: 'Early-stage technical diligence, founder mentoring, pitch feedback, and AI-native startup strategy.',
    keywords: ['startup', 'startups', 'founder', 'founders', 'angel', 'invest', 'investing', 'investment', 'seed', 'preseed', 'pre-seed', 'pitch', 'deck', 'fundraising', 'vc', 'mentor', 'mentoring', 'advisor', 'advisory', 'mvp', 'traction', 'growth', 'company', 'business'],
    fallbackQuery: 'startup angel investing product',
  },
  {
    id: 'technical-writing',
    title: 'Blog Technical Writing',
    summary: 'Deep-dive developer articles, product launches, and reproducible technical tutorials (1.5M+ views across TDS, freeCodeCamp, KDnuggets).',
    keywords: ['blog', 'article', 'articles', 'writing', 'writer', 'content', 'tutorial', 'tutorials', 'guide', 'guides', 'developer', 'devrel', 'marketing', 'case', 'study', 'newsletter', 'post', 'posts', 'editorial', 'medium', 'freecodecamp'],
    fallbackQuery: 'data science machine learning guide',
  },
  {
    id: 'open-source',
    title: 'Python Open Source Libraries & Docs',
    summary: 'SDK design, reproducible notebooks, interactive demos, and developer documentation for Python & AI tools.',
    keywords: ['python', 'open', 'source', 'oss', 'library', 'libraries', 'framework', 'frameworks', 'sdk', 'documentation', 'docs', 'github', 'package', 'repo', 'repository', 'notebook', 'notebooks', 'streamlit', 'gradio', 'pytorch', 'spark', 'api', 'tool', 'tools'],
    fallbackQuery: 'Python open source framework deployment',
  },
  {
    id: 'courses-research',
    title: 'Research, Books, Courses & Projects',
    summary: 'Hands-on curricula, learning paths, book reviews, and applied research collaborations (O\'Reilly, Manning, Anaconda, DataCamp, ETH Zürich).',
    keywords: ['course', 'courses', 'curriculum', 'learning', 'path', 'book', 'books', 'chapter', 'research', 'paper', 'publication', 'university', 'teach', 'teaching', 'workshop', 'bootcamp', 'training', 'education', 'datacamp', 'oreilly', 'manning', 'anaconda'],
    fallbackQuery: 'causal reasoning machine learning book',
  },
  {
    id: 'speaking',
    title: 'Conference Speaking & Podcasts',
    summary: 'Keynotes, technical panels, meetups, and podcast conversations on AI agents, applied ML, and product development.',
    keywords: ['speak', 'speaker', 'speaking', 'conference', 'keynote', 'talk', 'talks', 'panel', 'podcast', 'episode', 'interview', 'meetup', 'event', 'summit', 'webinar', 'session', 'guest', 'stage', 'pycon', 'audience'],
    fallbackQuery: 'AI agents production deployment',
  },
];

export function matchServices(data, rawBrief) {
  const brief = rawBrief.trim();
  if (!brief) return null;
  const words = brief.toLowerCase().match(/[a-z0-9+#-]{2,28}/g) || [];
  const wordSet = new Set(words);

  const scored = SERVICE_TRACKS.map((track) => {
    let score = 0;
    const hits = [];
    for (const kw of track.keywords) {
      if (wordSet.has(kw) || words.some((w) => w.length >= 4 && (w.startsWith(kw) || kw.startsWith(w)))) {
        score += 1;
        if (hits.length < 3) hits.push(kw);
      }
    }
    return { track, score, hits };
  }).sort((a, b) => b.score - a.score);

  const primary = scored[0].score > 0 ? scored[0].track : SERVICE_TRACKS[0];
  const secondary = scored[1]?.score >= 2 ? scored[1].track : null;

  let proof = searchSemantic(data, brief, { limit: 3 });
  if (proof.length < 2) {
    proof = searchSemantic(data, primary.fallbackQuery, { limit: 3 });
  }

  const subject = `${primary.title} inquiry`;
  const lines = [
    `Hi Pier Paolo,`,
    ``,
    `I'm reaching out regarding ${primary.title}${secondary ? ` (and ${secondary.title})` : ''}:`,
    brief,
    ``,
  ];
  if (proof.length) {
    lines.push(`Relevant context from ppiconsulting.dev: ${proof.map((p) => p.title).join('; ')}.`);
    lines.push(``);
  }
  lines.push(`Would love to discuss scope and availability.`);

  return {
    primary,
    secondary,
    proof,
    subject,
    draft: lines.join('\n'),
  };
}

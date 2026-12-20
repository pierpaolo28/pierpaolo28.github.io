// Shared client-side loader & hybrid semantic search engine over
// /assets/data/semantic.json (reused by Blog search and WebMCP tools).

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

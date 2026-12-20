// Conceptual search fallback strip for /blog/.
// Reuses /assets/data/semantic.json (zero extra data bytes).

import { loadSemantic, searchSemantic } from './semantic.js';

export function initBlogSemantic(scope) {
  const input = scope.querySelector('[data-filter-input]');
  const semBox = scope.querySelector('[data-semantic-matches]');
  const semList = scope.querySelector('[data-semantic-matches-list]');
  const emptyState = scope.querySelector('[data-filter-empty]');
  if (!input || !semBox || !semList) return;

  let dataPromise = null;
  const ensureData = () => (dataPromise ||= loadSemantic().catch(() => null));

  let timer = 0;
  const updateSemanticMatches = async () => {
    const q = input.value.trim();
    if (q.length < 3) {
      semBox.hidden = true;
      semList.replaceChildren();
      return;
    }
    const data = await ensureData();
    if (!data || input.value.trim() !== q) return;

    const visibleUrls = new Set(
      [...scope.querySelectorAll('[data-filter-item]:not([hidden]) a[href]')]
        .map((a) => new URL(a.href, location.origin).pathname)
    );

    const hits = searchSemantic(data, q, { limit: 10 })
      .filter((h) => !visibleUrls.has(h.url))
      .slice(0, 4);

    if (!hits.length) {
      semBox.hidden = true;
      semList.replaceChildren();
      return;
    }

    semList.replaceChildren();
    hits.forEach((h) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.className = 'semantic-strip__item';
      a.href = h.url;

      const meta = document.createElement('span');
      meta.className = 'semantic-strip__meta';
      meta.textContent = [h.kind, h.year, h.minutes ? `${h.minutes} min` : ''].filter(Boolean).join(' · ');

      const title = document.createElement('span');
      title.className = 'semantic-strip__title';
      title.textContent = h.title;

      a.append(meta, title);
      if (h.concepts?.length) {
        const why = document.createElement('span');
        why.className = 'semantic-strip__why';
        why.textContent = h.concepts.slice(0, 2).join(' · ');
        a.append(why);
      }
      li.append(a);
      semList.append(li);
    });

    semBox.hidden = false;
    if (emptyState && !emptyState.hidden) {
      emptyState.textContent = 'No exact title matches—see conceptually related pieces above.';
    }
  };

  input.addEventListener('input', () => {
    if (emptyState) emptyState.textContent = 'No essays match that search.';
    clearTimeout(timer);
    timer = setTimeout(updateSemanticMatches, 140);
  });
  if (input.value.trim().length >= 3) updateSemanticMatches();
}

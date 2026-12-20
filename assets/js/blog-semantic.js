// Semantic search enhancement + Study Track builder for /blog/.
// Reuses /assets/data/semantic.json (zero extra data bytes).

import { loadSemantic, searchSemantic, buildStudyTrack } from './semantic.js';

export function initBlogSemantic(scope) {
  const input = scope.querySelector('[data-filter-input]');
  const semBox = scope.querySelector('[data-semantic-matches]');
  const semList = scope.querySelector('[data-semantic-matches-list]');
  const emptyState = scope.querySelector('[data-filter-empty]');

  const trackToggle = scope.querySelector('[data-track-toggle]');
  const trackPanel = scope.querySelector('[data-track-panel]');
  const trackForm = scope.querySelector('[data-track-form]');
  const trackInput = scope.querySelector('[data-track-input]');
  const trackBudgets = [...scope.querySelectorAll('[data-track-budget]')];
  const trackPresets = [...scope.querySelectorAll('[data-track-preset]')];
  const trackOut = scope.querySelector('[data-track-output]');

  let dataPromise = null;
  const ensureData = () => (dataPromise ||= loadSemantic().catch(() => null));

  // --- 1. Conceptual match strip alongside literal filter --------------------
  let timer = 0;
  const updateSemanticMatches = async () => {
    if (!input || !semBox || !semList) return;
    const q = input.value.trim();
    if (q.length < 3) {
      semBox.hidden = true;
      semList.replaceChildren();
      return;
    }
    const data = await ensureData();
    if (!data) return;
    if (input.value.trim() !== q) return;

    // Collect URLs already visible in the literal filtered list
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

  if (input) {
    input.addEventListener('input', () => {
      if (emptyState) emptyState.textContent = 'No essays match that search.';
      clearTimeout(timer);
      timer = setTimeout(updateSemanticMatches, 140);
    });
    if (input.value.trim().length >= 3) updateSemanticMatches();
  }

  // --- 2. Study Track Builder ------------------------------------------------
  if (!trackPanel || !trackForm || !trackInput || !trackOut) return;

  let budget = 45;

  const setBudget = (mins) => {
    budget = mins;
    trackBudgets.forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.trackBudget === budget)));
  };

  const renderTrack = async (goal, pushUrl = true) => {
    const q = goal.trim();
    if (!q) { trackOut.hidden = true; return; }
    const data = await ensureData();
    if (!data) return;

    const { items, totalMinutes } = buildStudyTrack(data, q, budget);
    trackOut.replaceChildren();

    if (!items.length) {
      const p = document.createElement('p');
      p.className = 'constellation-status';
      p.textContent = 'No matching reading track found—try broader terms like "AI agents", "causal ML", or "Spark".';
      trackOut.append(p);
      trackOut.hidden = false;
      return;
    }

    const head = document.createElement('div');
    head.className = 'study-track__head';
    const summary = document.createElement('p');
    summary.className = 'label';
    summary.textContent = `${items.length} stops · ~${totalMinutes} min total`;

    const shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.className = 'reader-ai__btn reader-ai__btn--quiet';
    shareBtn.textContent = 'Copy track link';
    shareBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        shareBtn.textContent = 'Link copied';
        shareBtn.dataset.state = 'copied';
      } catch {
        shareBtn.textContent = 'Copy failed';
      }
      setTimeout(() => {
        shareBtn.textContent = 'Copy track link';
        delete shareBtn.dataset.state;
      }, 1800);
    });
    head.append(summary, shareBtn);

    const ol = document.createElement('ol');
    ol.className = 'study-track__list';
    items.forEach((it, idx) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.className = 'study-track__item';
      a.href = it.url;

      const num = document.createElement('span');
      num.className = 'study-track__num';
      num.textContent = String(idx + 1).padStart(2, '0');

      const body = document.createElement('span');
      body.className = 'study-track__body';

      const role = document.createElement('span');
      role.className = 'study-track__role';
      role.textContent = [it.role, it.kind, `${it.minutes} min`].filter(Boolean).join(' · ');

      const title = document.createElement('span');
      title.className = 'study-track__title';
      title.textContent = it.title;

      body.append(role, title);
      a.append(num, body);
      li.append(a);
      ol.append(li);
    });

    trackOut.append(head, ol);
    trackOut.hidden = false;

    if (pushUrl) {
      const url = new URL(location.href);
      url.searchParams.set('track', q);
      url.searchParams.set('budget', String(budget));
      history.replaceState(null, '', url);
    }
  };

  trackToggle?.addEventListener('click', () => {
    const open = trackPanel.hidden;
    trackPanel.hidden = !open;
    trackToggle.setAttribute('aria-expanded', String(open));
    if (open) trackInput.focus();
  });

  trackForm.addEventListener('submit', (e) => {
    e.preventDefault();
    renderTrack(trackInput.value);
  });

  trackBudgets.forEach((btn) => {
    btn.addEventListener('click', () => {
      setBudget(+btn.dataset.trackBudget || 45);
      if (trackInput.value.trim()) renderTrack(trackInput.value);
    });
  });

  trackPresets.forEach((btn) => {
    btn.addEventListener('click', () => {
      trackInput.value = btn.dataset.trackPreset;
      renderTrack(trackInput.value);
    });
  });

  // Restore shareable study track from URL (?track=...&budget=...)
  const params = new URLSearchParams(location.search);
  const urlTrack = params.get('track');
  const urlBudget = parseInt(params.get('budget') || '', 10);
  if ([20, 45, 90].includes(urlBudget)) setBudget(urlBudget);
  if (urlTrack) {
    trackPanel.hidden = false;
    trackToggle?.setAttribute('aria-expanded', 'true');
    trackInput.value = urlTrack;
    renderTrack(urlTrack, false);
  }
}

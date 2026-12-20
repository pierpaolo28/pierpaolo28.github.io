// Interactive Scope & Fit Advisor for /services/.
// Reuses /assets/data/semantic.json (zero extra data bytes) and optionally
// polishes the drafted inquiry using Chrome's on-device LanguageModel API.

import { loadSemantic, matchServices } from './semantic.js';

const getLM = () => self.LanguageModel || self.ai?.languageModel || null;

export function initServicesAdvisor(root) {
  const form = root.querySelector('[data-advisor-form]');
  const input = root.querySelector('[data-advisor-input]');
  const chips = [...root.querySelectorAll('[data-advisor-example]')];
  const out = root.querySelector('[data-advisor-output]');
  if (!form || !input || !out) return;

  let semanticData = null;
  let canPolish = false;
  let lastResult = null;

  (async () => {
    const lm = getLM();
    if (!lm) return;
    try {
      const st = typeof lm.availability === 'function'
        ? await lm.availability()
        : (await lm.capabilities?.())?.available;
      if (st && st !== 'unavailable' && st !== 'no') canPolish = true;
    } catch { /* ignore */ }
  })();

  const render = (res) => {
    lastResult = res;
    if (!res) { out.hidden = true; return; }
    out.replaceChildren();

    const header = document.createElement('div');
    header.className = 'advisor__match';

    const k = document.createElement('p');
    k.className = 'label';
    k.textContent = res.secondary ? 'Recommended collaboration tracks' : 'Recommended collaboration track';

    const title = document.createElement('h3');
    title.className = 'advisor__track';
    title.textContent = res.secondary
      ? `${res.primary.title} + ${res.secondary.title}`
      : res.primary.title;

    const sum = document.createElement('p');
    sum.className = 'advisor__summary';
    sum.textContent = res.primary.summary;

    header.append(k, title, sum);
    out.append(header);

    if (res.proof.length) {
      const proofWrap = document.createElement('div');
      proofWrap.className = 'advisor__proof';
      const pl = document.createElement('p');
      pl.className = 'label';
      pl.textContent = 'Relevant work from the archive';
      const ul = document.createElement('ul');
      ul.className = 'advisor__proof-list';
      res.proof.forEach((p) => {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = p.url;
        const span = document.createElement('span');
        span.textContent = p.title;
        const meta = document.createElement('span');
        meta.className = 'advisor__proof-meta';
        meta.textContent = [p.kind, p.year].filter(Boolean).join(' · ');
        a.append(span, meta);
        li.append(a);
        ul.append(li);
      });
      proofWrap.append(pl, ul);
      out.append(proofWrap);
    }

    const draftBox = document.createElement('div');
    draftBox.className = 'advisor__draft';
    const dl = document.createElement('p');
    dl.className = 'label';
    dl.textContent = 'Ready-to-send brief';
    const pre = document.createElement('pre');
    pre.className = 'advisor__draft-text';
    pre.textContent = res.draft;

    const actions = document.createElement('div');
    actions.className = 'advisor__actions';

    const contactUrl = new URL('/contact/', location.origin);
    contactUrl.searchParams.set('subject', res.subject);
    contactUrl.searchParams.set('message', res.draft);
    const contactBtn = document.createElement('a');
    contactBtn.className = 'btn btn--solid';
    contactBtn.href = `${contactUrl.pathname}${contactUrl.search}`;
    contactBtn.textContent = 'Pre-fill contact form';

    const calBtn = document.createElement('a');
    calBtn.className = 'btn';
    calBtn.href = 'https://cal.com/pierpaolo28';
    calBtn.target = '_blank';
    calBtn.rel = 'noopener';
    calBtn.textContent = 'Book a call';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn';
    copyBtn.textContent = 'Copy brief';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(pre.textContent);
        copyBtn.textContent = 'Copied';
      } catch {
        copyBtn.textContent = 'Copy failed';
      }
      setTimeout(() => { copyBtn.textContent = 'Copy brief'; }, 1800);
    });

    actions.append(contactBtn, calBtn, copyBtn);

    if (canPolish) {
      const polishBtn = document.createElement('button');
      polishBtn.type = 'button';
      polishBtn.className = 'btn';
      polishBtn.textContent = 'Polish brief on-device';
      polishBtn.addEventListener('click', async () => {
        const lm = getLM();
        if (!lm || !lastResult) return;
        polishBtn.disabled = true;
        polishBtn.textContent = 'Polishing…';
        let session = null;
        try {
          session = await lm.create({
            systemPrompt: 'Rewrite the user\'s collaboration inquiry to Pier Paolo Ippolito into a concise, warm, executive-ready 4-5 sentence message. Keep all facts unchanged and do not invent details.',
          });
          const polished = (await session.prompt(pre.textContent)).trim();
          if (polished) {
            pre.textContent = polished;
            const nextUrl = new URL('/contact/', location.origin);
            nextUrl.searchParams.set('subject', res.subject);
            nextUrl.searchParams.set('message', polished);
            contactBtn.href = `${nextUrl.pathname}${nextUrl.search}`;
          }
          polishBtn.textContent = 'Polished on-device';
        } catch {
          polishBtn.textContent = 'Polish brief on-device';
        } finally {
          try { session?.destroy?.(); } catch { /* ignore */ }
          polishBtn.disabled = false;
        }
      });
      actions.append(polishBtn);
    }

    draftBox.append(dl, pre, actions);
    out.append(draftBox);
    out.hidden = false;
  };

  const evaluate = async () => {
    const brief = input.value.trim();
    if (!brief) { out.hidden = true; return; }
    if (!semanticData) {
      try { semanticData = await loadSemantic(); } catch { semanticData = { nodes: [], extras: [] }; }
    }
    render(matchServices(semanticData, brief));
  };

  form.addEventListener('submit', (e) => { e.preventDefault(); evaluate(); });
  chips.forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = btn.dataset.advisorExample;
      evaluate();
    });
  });
}

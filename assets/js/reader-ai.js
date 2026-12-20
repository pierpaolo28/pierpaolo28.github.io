// On-device editorial reading tools for essays, tips and book notes.
// Zero model weights hosted in the repo; uses Chrome Built-in AI APIs
// (Summarizer, LanguageDetector, Translator, Prompt API / LanguageModel)
// progressively when available, plus one-click Copy Markdown everywhere.

const LANGS = [
  { code: 'it', label: 'Italiano' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'pt', label: 'Português' },
  { code: 'nl', label: 'Nederlands' },
  { code: 'pl', label: 'Polski' },
  { code: 'ja', label: '日本語' },
  { code: 'zh', label: '中文' },
  { code: 'ko', label: '한국어' },
];

const getAPI = (std, legacy) => self[std] || self.ai?.[legacy] || null;

async function checkAvailability(api, opts) {
  if (!api) return 'unavailable';
  try {
    if (typeof api.availability === 'function') {
      const s = await api.availability(opts);
      return s || 'unavailable';
    }
    if (typeof api.capabilities === 'function') {
      const c = await api.capabilities();
      return c?.available === 'readily' ? 'available' : c?.available === 'after-download' ? 'downloadable' : 'unavailable';
    }
  } catch {
    return 'unavailable';
  }
  return 'unavailable';
}

const isUsable = (status) => status && status !== 'unavailable' && status !== 'no';

// Safe minimal Markdown -> DOM renderer for on-device bullet/paragraph output.
function renderRichText(target, text) {
  target.replaceChildren();
  const lines = text.trim().split(/\r?\n/);
  let list = null;
  const appendInline = (parent, str) => {
    const parts = str.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    for (const part of parts) {
      if (!part) continue;
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        const strong = document.createElement('strong');
        strong.textContent = part.slice(2, -2);
        parent.append(strong);
      } else if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        const code = document.createElement('code');
        code.textContent = part.slice(1, -1);
        parent.append(code);
      } else {
        parent.append(document.createTextNode(part));
      }
    }
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { list = null; continue; }
    const bullet = line.match(/^[-*•]\s+(.+)/) || line.match(/^\d+\.\s+(.+)/);
    if (bullet) {
      if (!list) {
        list = document.createElement('ul');
        target.append(list);
      }
      const li = document.createElement('li');
      appendInline(li, bullet[1]);
      list.append(li);
    } else {
      list = null;
      const p = document.createElement('p');
      appendInline(p, line);
      target.append(p);
    }
  }
}

export async function initReaderAI(host) {
  const prose = document.querySelector('.post .prose');
  if (!prose) return;
  const mdUrl = host.dataset.mdUrl || '';
  const title = host.dataset.title || document.title;

  const summarizerAPI = getAPI('Summarizer', 'summarizer');
  const translatorAPI = getAPI('Translator', 'translator');
  const detectorAPI = getAPI('LanguageDetector', 'languageDetector');
  const lmAPI = getAPI('LanguageModel', 'languageModel');

  // Detect browser's preferred non-English language (if any) for proactive translate hint.
  const prefLang = (navigator.languages || [navigator.language || 'en'])
    .map((l) => l.toLowerCase().split('-')[0])
    .find((code) => code && code !== 'en' && LANGS.some((x) => x.code === code)) || null;

  const probeTarget = prefLang || 'it';
  const [sumStatus, trStatus, lmStatus] = await Promise.all([
    checkAvailability(summarizerAPI, { type: 'key-points', format: 'markdown', length: 'medium' }),
    checkAvailability(translatorAPI, { sourceLanguage: 'en', targetLanguage: probeTarget }),
    checkAvailability(lmAPI),
  ]);

  const hasSum = isUsable(sumStatus);
  const hasTr = isUsable(trStatus);
  const hasLM = isUsable(lmStatus);
  const hasAnyAI = hasSum || hasTr || hasLM;

  if (!hasAnyAI && !mdUrl) return;

  // Lazy clean text / Markdown loader (fetched at most once).
  let cachedMd = null;
  async function getArticleText(maxChars = 14000) {
    if (cachedMd === null) {
      if (mdUrl) {
        try {
          const r = await fetch(mdUrl);
          if (r.ok) cachedMd = await r.text();
        } catch { /* fall back to DOM text */ }
      }
      if (!cachedMd) cachedMd = prose.innerText.trim();
    }
    return cachedMd.length > maxChars ? cachedMd.slice(0, maxChars) : cachedMd;
  }

  // Build calm editorial toolbar
  const bar = document.createElement('div');
  bar.className = 'reader-ai__bar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Reading tools');

  const panels = document.createElement('div');
  panels.className = 'reader-ai__panels';

  const makeBtn = (label, extraClass = '') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `reader-ai__btn ${extraClass}`.trim();
    b.textContent = label;
    return b;
  };

  // --- 1. On-device Executive Brief (Summarizer API) -------------------------
  if (hasSum) {
    const briefBtn = makeBtn('Brief');
    briefBtn.setAttribute('aria-expanded', 'false');
    const panel = document.createElement('section');
    panel.className = 'reader-ai__panel';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'On-device article brief');

    const head = document.createElement('div');
    head.className = 'reader-ai__panel-head';
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = 'On-device brief';
    const modes = document.createElement('div');
    modes.className = 'reader-ai__modes';
    const keyBtn = makeBtn('Key points', 'reader-ai__mode');
    const tldrBtn = makeBtn('TL;DR', 'reader-ai__mode');
    keyBtn.setAttribute('aria-pressed', 'true');
    tldrBtn.setAttribute('aria-pressed', 'false');
    modes.append(keyBtn, tldrBtn);
    head.append(label, modes);

    const out = document.createElement('div');
    out.className = 'reader-ai__out';
    panel.append(head, out);

    const cache = {};
    let currentType = 'key-points';
    let running = false;

    const runSummary = async (type) => {
      currentType = type;
      keyBtn.setAttribute('aria-pressed', String(type === 'key-points'));
      tldrBtn.setAttribute('aria-pressed', String(type === 'tldr'));
      if (cache[type]) { renderRichText(out, cache[type]); return; }
      if (running) return;
      running = true;
      out.textContent = 'Generating locally on your device…';
      let summarizer = null;
      try {
        const text = await getArticleText(16000);
        summarizer = await summarizerAPI.create({
          type,
          format: 'markdown',
          length: type === 'tldr' ? 'short' : 'medium',
          sharedContext: `Technical article titled "${title}" by Pier Paolo Ippolito.`,
          monitor(m) {
            m.addEventListener('downloadprogress', (e) => {
              const pct = Math.round((e.loaded || 0) * 100);
              if (pct > 0 && pct < 100) out.textContent = `Preparing on-device model (${pct}%)…`;
            });
          },
        });
        if (typeof summarizer.summarizeStreaming === 'function') {
          let acc = '';
          for await (const chunk of summarizer.summarizeStreaming(text)) {
            acc = chunk.length > acc.length && chunk.startsWith(acc) ? chunk : acc + chunk;
            renderRichText(out, acc);
          }
          cache[type] = acc;
        } else {
          const res = await summarizer.summarize(text);
          cache[type] = res;
          renderRichText(out, res);
        }
      } catch {
        out.textContent = 'Could not run the on-device summariser right now.';
      } finally {
        try { summarizer?.destroy?.(); } catch { /* ignore */ }
        running = false;
      }
    };

    briefBtn.addEventListener('click', () => {
      const open = panel.hidden;
      panel.hidden = !open;
      briefBtn.setAttribute('aria-expanded', String(open));
      if (open) runSummary(currentType);
    });
    keyBtn.addEventListener('click', () => runSummary('key-points'));
    tldrBtn.addEventListener('click', () => runSummary('tldr'));

    bar.append(briefBtn);
    panels.append(panel);
  }

  // --- 2. On-device Language Detection & In-Place Translation ----------------
  if (hasTr) {
    const wrap = document.createElement('div');
    wrap.className = 'reader-ai__translate';

    const select = document.createElement('select');
    select.className = 'reader-ai__select';
    select.setAttribute('aria-label', 'Translate article on-device');

    const origOpt = document.createElement('option');
    origOpt.value = '';
    origOpt.textContent = prefLang
      ? `Translate (${LANGS.find((l) => l.code === prefLang)?.label || prefLang})`
      : 'Translate…';
    select.append(origOpt);

    // Put the visitor's preferred browser language first when non-English.
    const ordered = prefLang
      ? [LANGS.find((l) => l.code === prefLang), ...LANGS.filter((l) => l.code !== prefLang)].filter(Boolean)
      : LANGS;
    ordered.forEach((l) => {
      const opt = document.createElement('option');
      opt.value = l.code;
      opt.textContent = l.label;
      select.append(opt);
    });

    const trStatusEl = document.createElement('span');
    trStatusEl.className = 'reader-ai__status';
    trStatusEl.hidden = true;

    // Collect translatable text blocks, skipping code blocks and KaTeX math.
    const blocks = [...prose.querySelectorAll('h2, h3, h4, p, li, blockquote > p, figcaption')].filter((el) => {
      if (el.closest('pre, code, .highlighter-rouge, .katex, .nb-embed, figure.fig:not(:has(figcaption))')) return false;
      if (el.tagName === 'P' && el.parentElement?.tagName === 'BLOCKQUOTE') return true;
      if (el.tagName === 'LI' && el.querySelector('p')) return false;
      const txt = el.textContent.trim();
      return txt.length >= 4 && !el.querySelector('pre, .katex-display');
    });
    const originals = new WeakMap();
    let activeLang = '';
    let cancelToken = 0;

    const restoreOriginal = () => {
      cancelToken++;
      blocks.forEach((el) => {
        if (originals.has(el)) el.innerHTML = originals.get(el);
      });
      activeLang = '';
      prose.removeAttribute('lang');
      origOpt.textContent = prefLang
        ? `Translate (${LANGS.find((l) => l.code === prefLang)?.label || prefLang})`
        : 'Translate…';
      trStatusEl.hidden = true;
    };

    const detectSource = async () => {
      if (!detectorAPI) return 'en';
      try {
        const st = await checkAvailability(detectorAPI);
        if (!isUsable(st)) return 'en';
        const det = await detectorAPI.create();
        const sample = (blocks.slice(0, 4).map((b) => b.textContent).join(' ')).slice(0, 600);
        const res = await det.detect(sample);
        det.destroy?.();
        return res?.[0]?.detectedLanguage || 'en';
      } catch {
        return 'en';
      }
    };

    select.addEventListener('change', async () => {
      const target = select.value;
      if (!target) { restoreOriginal(); return; }
      if (target === activeLang) return;
      const token = ++cancelToken;

      trStatusEl.hidden = false;
      trStatusEl.textContent = 'Preparing translator…';
      let translator = null;
      try {
        const sourceLanguage = await detectSource();
        if (sourceLanguage === target) {
          trStatusEl.textContent = 'Already in this language';
          return;
        }
        const avail = await checkAvailability(translatorAPI, { sourceLanguage, targetLanguage: target });
        if (!isUsable(avail)) {
          trStatusEl.textContent = 'Language pair unavailable';
          select.value = activeLang;
          return;
        }
        translator = await translatorAPI.create({
          sourceLanguage,
          targetLanguage: target,
          monitor(m) {
            m.addEventListener('downloadprogress', (e) => {
              const pct = Math.round((e.loaded || 0) * 100);
              if (pct > 0 && pct < 100) trStatusEl.textContent = `Downloading pack (${pct}%)…`;
            });
          },
        });
        if (token !== cancelToken) return;

        // Snapshot originals once before mutating
        blocks.forEach((el) => { if (!originals.has(el)) originals.set(el, el.innerHTML); });
        // Restore originals first if switching between two translated languages
        if (activeLang) blocks.forEach((el) => { el.innerHTML = originals.get(el); });

        activeLang = target;
        prose.setAttribute('lang', target);
        origOpt.textContent = 'Original (English)';

        for (let i = 0; i < blocks.length; i++) {
          if (token !== cancelToken) break;
          trStatusEl.textContent = `Translating ${i + 1}/${blocks.length}…`;
          const el = blocks[i];
          const srcText = el.textContent.trim();
          if (!srcText) continue;
          try {
            const translated = await translator.translate(srcText);
            if (token !== cancelToken) break;
            if (translated) el.textContent = translated;
          } catch { /* skip block */ }
        }
        if (token === cancelToken) {
          const langLabel = LANGS.find((l) => l.code === target)?.label || target;
          trStatusEl.textContent = `Translated to ${langLabel}`;
        }
      } catch {
        trStatusEl.textContent = 'Translation unavailable';
        select.value = activeLang;
      } finally {
        try { translator?.destroy?.(); } catch { /* ignore */ }
      }
    });

    wrap.append(select, trStatusEl);
    bar.append(wrap);
  }

  // --- 3. On-device Grounded Q&A ("Ask this essay") --------------------------
  let openAskWithPrompt = null;
  if (hasLM) {
    const askBtn = makeBtn('Ask essay');
    askBtn.setAttribute('aria-expanded', 'false');

    const panel = document.createElement('section');
    panel.className = 'reader-ai__panel';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'Ask this essay on-device');

    const head = document.createElement('div');
    head.className = 'reader-ai__panel-head';
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = 'Ask this essay · on-device';
    head.append(label);

    const starters = document.createElement('div');
    starters.className = 'reader-ai__starters';
    const PROMPTS = [
      'Core intuition in 3 sentences',
      'Key tradeoffs & limitations',
      'Quiz me with 3 questions',
    ];
    PROMPTS.forEach((p) => {
      const chip = makeBtn(p, 'reader-ai__chip');
      chip.addEventListener('click', () => runAsk(p));
      starters.append(chip);
    });

    const form = document.createElement('form');
    form.className = 'reader-ai__form';
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Ask a question grounded in this article…';
    input.setAttribute('aria-label', 'Question about this article');
    const submit = makeBtn('Ask', 'reader-ai__submit');
    submit.type = 'submit';
    form.append(input, submit);

    const out = document.createElement('div');
    out.className = 'reader-ai__out';
    out.hidden = true;

    panel.append(head, starters, form, out);

    let session = null;
    let busy = false;

    const ensureSession = async () => {
      if (session) return session;
      const text = await getArticleText(12000);
      session = await lmAPI.create({
        systemPrompt: `You are a concise, accurate reading assistant for Pier Paolo Ippolito's article "${title}". Answer strictly based on the article excerpt below. If something is not covered, say so briefly.\n\nARTICLE:\n${text}`,
        monitor(m) {
          m.addEventListener('downloadprogress', (e) => {
            const pct = Math.round((e.loaded || 0) * 100);
            if (pct > 0 && pct < 100) out.textContent = `Preparing on-device model (${pct}%)…`;
          });
        },
      });
      return session;
    };

    const runAsk = async (question) => {
      const q = question.trim();
      if (!q || busy) return;
      busy = true;
      submit.disabled = true;
      input.value = q;
      out.hidden = false;
      out.textContent = 'Thinking locally…';
      try {
        const s = await ensureSession();
        if (typeof s.promptStreaming === 'function') {
          let acc = '';
          for await (const chunk of s.promptStreaming(q)) {
            acc = chunk.length > acc.length && chunk.startsWith(acc) ? chunk : acc + chunk;
            renderRichText(out, acc);
          }
        } else {
          renderRichText(out, await s.prompt(q));
        }
      } catch {
        out.textContent = 'Could not run the on-device model right now.';
      } finally {
        busy = false;
        submit.disabled = false;
      }
    };

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      runAsk(input.value);
    });

    askBtn.addEventListener('click', () => {
      const open = panel.hidden;
      panel.hidden = !open;
      askBtn.setAttribute('aria-expanded', String(open));
      if (open) input.focus();
    });

    openAskWithPrompt = (promptText) => {
      panel.hidden = false;
      askBtn.setAttribute('aria-expanded', 'true');
      panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      runAsk(promptText);
    };

    // Subtle selection-to-explain floating button inside .prose
    const selBtn = makeBtn('Explain selection', 'reader-ai__sel-btn');
    selBtn.hidden = true;
    document.body.append(selBtn);
    let selectedQuote = '';

    const hideSel = () => { selBtn.hidden = true; selectedQuote = ''; };
    const checkSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) { hideSel(); return; }
      const range = sel.getRangeAt(0);
      if (!prose.contains(range.commonAncestorContainer)) { hideSel(); return; }
      const txt = sel.toString().trim().replace(/\s+/g, ' ');
      if (txt.length < 20 || txt.length > 700) { hideSel(); return; }
      const rect = range.getBoundingClientRect();
      if (!rect.width && !rect.height) { hideSel(); return; }
      selectedQuote = txt;
      selBtn.style.left = `${Math.min(Math.max(rect.left + rect.width / 2, 90), innerWidth - 90)}px`;
      selBtn.style.top = `${Math.max(12, rect.top + scrollY - 40)}px`;
      selBtn.hidden = false;
    };

    prose.addEventListener('pointerup', () => setTimeout(checkSelection, 10));
    document.addEventListener('pointerdown', (e) => {
      if (e.target !== selBtn) hideSel();
    });
    selBtn.addEventListener('click', () => {
      const q = selectedQuote;
      hideSel();
      if (q && openAskWithPrompt) openAskWithPrompt(`Explain this passage simply in context: "${q}"`);
    });

    addEventListener('pagehide', () => { try { session?.destroy?.(); } catch { /* ignore */ } });

    bar.append(askBtn);
    panels.append(panel);
  }

  // --- 4. Copy clean Markdown (works on 100% of browsers) --------------------
  if (mdUrl && navigator.clipboard) {
    const mdBtn = makeBtn('Copy Markdown', 'reader-ai__btn--quiet');
    mdBtn.title = 'Copy clean Markdown for pasting into any AI tool or notes app';
    mdBtn.addEventListener('click', async () => {
      mdBtn.disabled = true;
      try {
        const text = await getArticleText(200000);
        await navigator.clipboard.writeText(text);
        mdBtn.textContent = 'Copied Markdown';
        mdBtn.dataset.state = 'copied';
      } catch {
        mdBtn.textContent = 'Copy failed';
      }
      setTimeout(() => {
        mdBtn.textContent = 'Copy Markdown';
        delete mdBtn.dataset.state;
        mdBtn.disabled = false;
      }, 1800);
    });
    bar.append(mdBtn);
  }

  if (hasAnyAI) {
    const badge = document.createElement('span');
    badge.className = 'reader-ai__badge';
    badge.textContent = 'On-device · 0 bytes sent';
    bar.append(badge);
  }

  host.replaceChildren(bar, panels);
  host.hidden = false;
}

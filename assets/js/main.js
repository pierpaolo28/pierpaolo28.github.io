// Site behaviour. Plain ES module, no dependencies.
const root = document.documentElement;
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

// Theme ---------------------------------------------------------------------
(() => {
  const btn = $('[data-theme-toggle]');
  if (!btn) return;
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const current = () => root.dataset.theme || (systemDark.matches ? 'dark' : 'light');
  const sync = () => {
    const dark = current() === 'dark';
    btn.setAttribute('aria-pressed', String(dark));
    btn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  };
  btn.addEventListener('click', () => {
    const next = current() === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch {}
    sync();
  });
  systemDark.addEventListener('change', sync);
  sync();
})();

// Header: hide on scroll down, show on scroll up ---------------------------
(() => {
  const header = $('[data-header]');
  if (!header) return;
  let lastY = scrollY;
  let ticking = false;
  const update = () => {
    const y = scrollY;
    const delta = y - lastY;
    if (y < 80 || delta < -6) header.dataset.hidden = 'false';
    else if (delta > 6 && !root.classList.contains('menu-open')) header.dataset.hidden = 'true';
    if (Math.abs(delta) > 6) lastY = y;
    ticking = false;
  };
  addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
})();

// Mobile menu ---------------------------------------------------------------
(() => {
  const btn = $('[data-menu-toggle]');
  const nav = $('#site-nav');
  if (!btn || !nav) return;
  const outside = [$('main'), $('.site-footer')].filter(Boolean);
  const setOpen = (open) => {
    nav.dataset.open = String(open);
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
    root.classList.toggle('menu-open', open);
    outside.forEach((n) => (n.inert = open));
    if (open) nav.querySelector('a')?.focus();
  };
  btn.addEventListener('click', () => setOpen(nav.dataset.open !== 'true'));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.dataset.open === 'true') { setOpen(false); btn.focus(); }
  });
  matchMedia('(min-width: 52.01rem)').addEventListener('change', (e) => { if (e.matches) setOpen(false); });
})();

// Palette crossfade between sections ---------------------------------------
(() => {
  const sections = $$('main > section, main > article');
  if (!sections.some((s) => s.dataset.palette && s.dataset.palette !== 'paper')) return;
  root.classList.add('has-palette-fade');
  const body = document.body;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const p = en.target.dataset.palette;
      if (p && p !== 'paper') body.dataset.palette = p;
      else delete body.dataset.palette;
    });
  }, { rootMargin: '-50% 0px -50% 0px' });
  sections.forEach((s) => io.observe(s));
})();

// Reading progress ----------------------------------------------------------
(() => {
  const bar = $('[data-progress]');
  const article = $('[data-article]');
  if (!bar || !article) return;
  let ticking = false;
  const update = () => {
    const r = article.getBoundingClientRect();
    const total = r.height - innerHeight * 0.6;
    const p = Math.min(1, Math.max(0, -r.top / Math.max(1, total)));
    bar.style.setProperty('--progress', p.toFixed(4));
    ticking = false;
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
  update();
})();

// Table of contents: active section ---------------------------------------
(() => {
  const tocs = $$('[data-toc]');
  if (!tocs.length) return;
  const links = tocs.flatMap((t) => $$('a[href^="#"]', t));
  const targets = new Map();
  links.forEach((a) => {
    const h = document.getElementById(decodeURIComponent(a.hash.slice(1)));
    if (!h) return;
    if (!targets.has(h)) targets.set(h, []);
    targets.get(h).push(a);
  });
  if (!targets.size) return;
  const heads = [...targets.keys()];
  let ticking = false;
  const update = () => {
    const line = innerHeight * 0.3;
    let active = heads[0];
    for (const h of heads) { if (h.getBoundingClientRect().top <= line) active = h; else break; }
    links.forEach((a) => a.removeAttribute('aria-current'));
    targets.get(active)?.forEach((a) => a.setAttribute('aria-current', 'location'));
    ticking = false;
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
  $$('details[data-toc]').forEach((d) => d.addEventListener('click', (e) => { if (e.target.closest('a')) d.open = false; }));
})();

// Code copy buttons ---------------------------------------------------------
(() => {
  if (!navigator.clipboard) return;
  $$('.prose div.highlighter-rouge').forEach((block) => {
    const pre = $('pre', block);
    if (!pre) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'code-copy';
    btn.textContent = 'Copy';
    btn.setAttribute('aria-label', 'Copy code to clipboard');
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(pre.innerText.replace(/\n$/, ''));
        btn.textContent = 'Copied';
        btn.dataset.state = 'copied';
      } catch {
        btn.textContent = 'Copy failed';
      }
      setTimeout(() => { btn.textContent = 'Copy'; delete btn.dataset.state; }, 1800);
    });
    block.append(btn);
  });
})();

// Lightbox for article images ----------------------------------------------
(() => {
  const dialog = $('[data-lightbox]');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const big = $('img', dialog);
  const imgs = $$('.prose img, .post-cover img').filter((img) => !img.closest('a'));
  imgs.forEach((img) => {
    const zoomable = () => img.naturalWidth > img.clientWidth * 1.15;
    const open = () => {
      if (!zoomable()) return;
      big.src = img.currentSrc || img.src;
      big.alt = img.alt;
      dialog.showModal();
    };
    const check = () => {
      if (!zoomable()) return;
      img.classList.add('zoomable');
      img.tabIndex = 0;
      img.setAttribute('role', 'button');
      img.setAttribute('aria-label', `Enlarge image${img.alt ? `: ${img.alt}` : ''}`);
      // alt="" means "decorative", which contradicts role=button; the label names it.
      if (!img.alt) img.removeAttribute('alt');
    };
    img.complete ? check() : img.addEventListener('load', check, { once: true });
    img.addEventListener('click', open);
    img.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && img.classList.contains('zoomable')) { e.preventDefault(); open(); }
    });
  });
  dialog.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => big.removeAttribute('src'));
})();

// Listing filters (search + chips) -----------------------------------------
(() => {
  $$('[data-filter]').forEach((scope) => {
    const input = $('[data-filter-input]', scope);
    const chips = $$('[data-filter-chip]', scope);
    const items = $$('[data-filter-item]', scope);
    const groups = $$('[data-filter-group]', scope);
    const status = $('[data-filter-status]', scope);
    const empty = $('[data-filter-empty]', scope);
    const params = new URLSearchParams(location.search);
    let tag = params.get('tag') || '';
    if (params.get('q') && input) input.value = params.get('q');
    const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const run = () => {
      const raw = input?.value.trim() || '';
      const q = norm(raw);
      let shown = 0;
      items.forEach((it) => {
        const ok = (!q || norm(it.dataset.search || it.textContent).includes(q))
          && (!tag || (it.dataset.tags || '').split('|').includes(tag));
        it.hidden = !ok;
        if (ok) shown++;
      });
      groups.forEach((g) => { g.hidden = !$$('[data-filter-item]', g).some((it) => !it.hidden); });
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.filterChip === tag)));
      if (status) status.textContent = q || tag ? `${shown} of ${items.length} shown` : '';
      if (empty) empty.hidden = shown !== 0;
      const url = new URL(location.href);
      raw ? url.searchParams.set('q', raw) : url.searchParams.delete('q');
      tag ? url.searchParams.set('tag', tag) : url.searchParams.delete('tag');
      history.replaceState(null, '', url);
    };
    input?.addEventListener('input', run);
    chips.forEach((c) => c.addEventListener('click', () => {
      tag = tag === c.dataset.filterChip ? '' : c.dataset.filterChip;
      run();
    }));
    if (input?.value || tag) run();
  });
})();

// Comments: Disqus loads by itself about a screen before the reader reaches
// it (or straight away for #comments links), so it never delays the article.
(() => {
  const thread = $('[data-disqus]');
  if (!thread) return;
  let loaded = false;
  const load = () => {
    if (loaded) return;
    loaded = true;
    const { shortname, url, identifier } = thread.dataset;
    window.disqus_config = function () { this.page.url = url; this.page.identifier = identifier; };
    const s = document.createElement('script');
    s.src = `https://${shortname}.disqus.com/embed.js`;
    s.setAttribute('data-timestamp', String(Date.now()));
    s.async = true;
    document.head.append(s);
  };
  const start = () => {
    if (location.hash.startsWith('#comment') || !('IntersectionObserver' in window)) { load(); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); load(); }
    }, { rootMargin: '0px 0px 100% 0px' });
    io.observe(thread);
  };
  // Disqus sets third-party cookies: it only loads by itself once the reader
  // has allowed third-party content; otherwise they can load it for this page.
  if (window.ppiConsent?.get('embeds')) { start(); return; }
  const gate = thread.querySelector('[data-comments-gate]');
  if (gate) {
    gate.hidden = false;
    thread.querySelector('.comments__loading')?.setAttribute('hidden', '');
    gate.querySelector('[data-comments-load]')?.addEventListener('click', () => { gate.remove(); load(); });
  }
  document.addEventListener('ppi:consent', (e) => { if (e.detail.embeds) { gate?.remove(); start(); } });
})();

// Home-page chart -------------------------------------------------------------
(() => {
  const story = $('[data-story]');
  if (!story) return;
  import(new URL(`./chart.js${new URL(import.meta.url).search}`, import.meta.url).href)
    .then((m) => m.initChart(story))
    .catch(() => story.classList.add('chart-failed'));
})();

// On-device AI reading tools (articles, tips, book notes) ---------------------
(() => {
  const host = $('[data-reader-ai]');
  if (!host) return;
  import(new URL(`./reader-ai.js${new URL(import.meta.url).search}`, import.meta.url).href)
    .then((m) => m.initReaderAI(host))
    .catch(() => {});
})();

// Services Scope & Fit Advisor ------------------------------------------------
(() => {
  const advisor = $('[data-services-advisor]');
  if (!advisor) return;
  import(new URL(`./services-advisor.js${new URL(import.meta.url).search}`, import.meta.url).href)
    .then((m) => m.initServicesAdvisor(advisor))
    .catch(() => {});
})();

// Blog semantic search + Study Track builder ----------------------------------
(() => {
  const scope = $('[data-filter]');
  if (!scope || !scope.querySelector('[data-track-panel], [data-semantic-matches]')) return;
  import(new URL(`./blog-semantic.js${new URL(import.meta.url).search}`, import.meta.url).href)
    .then((m) => m.initBlogSemantic(scope))
    .catch(() => {});
})();

// Contact form pre-fill from Services Scope Advisor (?subject=...&message=...)
(() => {
  const sbg = $('#sbg');
  const msg = $('#msg');
  if (!sbg && !msg) return;
  const params = new URLSearchParams(location.search);
  if (sbg && params.get('subject') && !sbg.value) sbg.value = params.get('subject');
  if (msg && params.get('message') && !msg.value) msg.value = params.get('message');
})();

// Agent-native WebMCP tools (0 bytes fetched unless supported by browser) -----
if ('modelContext' in navigator) {
  import(new URL(`./webmcp.js${new URL(import.meta.url).search}`, import.meta.url).href)
    .then((m) => m.registerWebMCP())
    .catch(() => {});
}

// About reel: autoplay only when visible and motion is allowed --------------
(() => {
  const video = $('[data-reel]');
  if (!video) return;
  const btn = $('[data-reel-toggle]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let userPaused = reduce;
  const sync = () => { if (btn) { btn.textContent = video.paused ? 'Play' : 'Pause'; btn.setAttribute('aria-pressed', String(!video.paused)); } };
  video.addEventListener('play', sync);
  video.addEventListener('pause', sync);
  btn?.addEventListener('click', () => {
    if (video.paused) { userPaused = false; video.play(); } else { userPaused = true; video.pause(); }
  });
  new IntersectionObserver(([en]) => {
    if (en.isIntersecting && !userPaused) video.play().catch(() => {});
    else if (!en.isIntersecting) video.pause();
  }, { threshold: 0.25 }).observe(video);
})();

// Animated GIFs served as video: play while on screen, like a GIF ----------
// A video the reader paused stays paused. With reduced motion (or without JS)
// nothing autoplays and the native controls stay.
(() => {
  const videos = $$('video[data-gif]');
  if (!videos.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const held = new WeakSet();
  const auto = new WeakSet(); // pauses we caused, so they aren't read as the reader's
  const io = new IntersectionObserver((entries) => {
    entries.forEach(({ target: v, isIntersecting }) => {
      if (isIntersecting) { if (!held.has(v)) v.play().catch(() => {}); }
      else if (!v.paused) { auto.add(v); v.pause(); }
    });
  }, { threshold: 0.25 });
  const toggle = (v) => (v.paused ? v.play().catch(() => {}) : v.pause());
  videos.forEach((v) => {
    v.muted = true;
    // Plays like a GIF: no control bar; click, tap, Enter or Space pauses and resumes.
    v.controls = false;
    v.tabIndex = 0;
    v.title = 'Click to pause or play';
    v.addEventListener('click', () => toggle(v));
    v.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(v); }
    });
    v.addEventListener('pause', () => { if (auto.has(v)) auto.delete(v); else held.add(v); });
    v.addEventListener('play', () => held.delete(v));
    io.observe(v);
  });
})();

// YouTube facades: swap the thumbnail for the player only when asked ---------
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a.yt-facade[data-yt]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  const f = document.createElement('iframe');
  f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(a.dataset.yt)}?autoplay=1`;
  f.title = a.querySelector('img')?.alt || 'YouTube video';
  f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  f.allowFullscreen = true;
  a.replaceChildren(f);
  a.removeAttribute('href');
});

// Isolated notebooks: grow each same-origin iframe to fit its document -------
// Measures the body box (not the viewport-relative scrollHeight) and only
// writes on real changes, so content sized in vh can't cause a resize loop.
$$('iframe.nb-frame:not(.nb-frame--slides)').forEach((frame) => {
  const fit = () => {
    try {
      const doc = frame.contentDocument;
      if (!doc || !doc.body || doc.URL === 'about:blank') return;
      const h = Math.ceil(doc.body.getBoundingClientRect().height + 32);
      if (Math.abs(h - frame.offsetHeight) > 4) frame.style.height = `${h}px`;
    } catch (e) { /* cross-origin: keep the CSS fallback height */ }
  };
  frame.addEventListener('load', () => {
    fit();
    try { new ResizeObserver(fit).observe(frame.contentDocument.body); } catch (e) { /* ignore */ }
  });
  if (frame.contentDocument && frame.contentDocument.readyState === 'complete') fit();
});

// Fade the side contents while a wide/full figure overlaps its column ---------
(() => {
  const toc = $('.toc-side');
  const figs = $$('.prose .fig--wide, .prose .fig--full');
  if (!toc || !figs.length || !('IntersectionObserver' in window)) return;
  const visible = new Set();
  const update = () => {
    const t = toc.getBoundingClientRect();
    const hit = [...visible].some((f) => f.getBoundingClientRect().right > t.left + 4);
    toc.classList.toggle('is-obscured', hit);
  };
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
    update();
  }, { rootMargin: '-10% 0px -10% 0px' });
  figs.forEach((f) => io.observe(f));
  addEventListener('resize', update, { passive: true });
})();

// Back to top ----------------------------------------------------------------
(() => {
  const btn = $('[data-back-to-top]');
  if (!btn) return;
  btn.hidden = false;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const banner = $('[data-consent-banner]');
  let ticking = false;

  const updateOffset = () => {
    let offset = 0;
    if (banner && !banner.hidden) {
      offset = Math.max(offset, Math.ceil(banner.getBoundingClientRect().height));
    }
    const hasCornerWidget = Boolean($('.crisp-client, #bmc-wbtn'));
    const nearRightEdge = (innerWidth - btn.getBoundingClientRect().right) < 120;
    if (hasCornerWidget && nearRightEdge) {
      offset = Math.max(offset, 76);
    }
    btn.style.setProperty('--btt-offset', `${offset}px`);
  };

  const update = () => {
    const show = scrollY > 400;
    btn.dataset.visible = String(show);
    btn.tabIndex = show ? 0 : -1;
    btn.setAttribute('aria-hidden', String(!show));
    updateOffset();
    ticking = false;
  };

  btn.addEventListener('click', () => {
    scrollTo({ top: 0, behavior: reduce.matches ? 'auto' : 'smooth' });
  });

  addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  addEventListener('resize', updateOffset, { passive: true });
  document.addEventListener('ppi:consent', () => requestAnimationFrame(updateOffset));
  if (banner && 'ResizeObserver' in window) new ResizeObserver(updateOffset).observe(banner);
  if ('MutationObserver' in window) {
    new MutationObserver(updateOffset).observe(document.body, { childList: true });
  }
  update();
})();

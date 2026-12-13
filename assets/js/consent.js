// Cookie consent: banner, settings dialog, and activation of gated content.
// State lives in window.ppiConsent (defined inline in <head>); this file only
// handles the UI and turns placeholders into real embeds once allowed.
//
// Gated markup:
//   <script type="text/plain" data-consent="embeds" data-src="…">  third-party script
//     (add data-consent-dcl for widgets that wait for DOMContentLoaded)
//   <iframe data-consent-src="…">  inside .embed-gate                   third-party iframe
//   [data-consent-fallback="embeds"]  shown only while embeds are not allowed
(() => {
  const C = window.ppiConsent;
  if (!C) return;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const banner = $('[data-consent-banner]');
  const dialog = $('[data-consent-dialog]');

  // --- activation ---------------------------------------------------------
  // Some widgets (Buy Me a Coffee) initialise from a one-off DOMContentLoaded
  // listener; when they load later, run that listener straight away instead.
  function lateDomReady(script) {
    const orig = window.addEventListener;
    window.addEventListener = function (type, fn, opts) {
      if (type === 'DOMContentLoaded') { setTimeout(() => fn.call(window, new Event(type))); return; }
      return orig.call(this, type, fn, opts);
    };
    const restore = () => { window.addEventListener = orig; };
    script.addEventListener('load', restore, { once: true });
    script.addEventListener('error', restore, { once: true });
  }

  function activateScript(ph) {
    const s = document.createElement('script');
    for (const { name, value } of ph.attributes) {
      if (!['type', 'data-consent', 'data-src', 'data-consent-dcl'].includes(name)) s.setAttribute(name, value);
    }
    if (ph.hasAttribute('data-consent-dcl')) lateDomReady(s);
    s.src = ph.dataset.src;
    ph.replaceWith(s);
  }

  function activateFrame(f) {
    if (!f.dataset.consentSrc) return;
    f.src = f.dataset.consentSrc;
    delete f.dataset.consentSrc;
    f.closest('.embed-gate')?.classList.add('is-loaded');
  }

  function activateEmbeds() {
    $$('script[type="text/plain"][data-consent="embeds"]').forEach(activateScript);
    $$('iframe[data-consent-src]').forEach(activateFrame);
  }

  // --- revocation ---------------------------------------------------------
  function clearCookies(test) {
    const host = location.hostname;
    const parts = host.split('.');
    const domains = ['', host, '.' + host];
    if (parts.length > 2) domains.push('.' + parts.slice(-2).join('.'));
    document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter(test).forEach((name) => {
      domains.forEach((d) => {
        document.cookie = `${name}=; Max-Age=0; path=/${d ? `; domain=${d}` : ''}`;
      });
    });
  }

  C.on((state, prev) => {
    document.documentElement.dataset.consentEmbeds = state.embeds ? 'granted' : 'denied';
    if (state.embeds) activateEmbeds();
    document.dispatchEvent(new CustomEvent('ppi:consent', { detail: state }));
    if (!prev) return;
    const revoked = (k) => prev[k] && !state[k];
    if (revoked('analytics')) clearCookies((n) => n === '_gid' || n.startsWith('_ga'));
    if (revoked('embeds')) clearCookies((n) => n.startsWith('crisp-client'));
    // Already-running third-party scripts can only be unloaded by a reload.
    if (revoked('analytics') || revoked('embeds')) location.reload();
  });
  if (!C.decided()) document.documentElement.dataset.consentEmbeds = 'denied';

  // --- UI -----------------------------------------------------------------
  const showBanner = (show) => { if (banner) banner.hidden = !show; };
  const openDialog = () => {
    if (!dialog) return;
    $('#c-analytics', dialog).checked = C.get('analytics');
    $('#c-embeds', dialog).checked = C.get('embeds');
    dialog.showModal();
  };
  const decide = (analytics, embeds) => {
    C.set(analytics, embeds);
    showBanner(false);
    if (dialog?.open) dialog.close();
  };

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-consent-accept],[data-consent-reject],[data-consent-save],[data-consent-open],[data-consent-close],[data-consent-once],[data-consent-allow]');
    if (!t) return;
    if (t.matches('[data-consent-open]')) { e.preventDefault(); openDialog(); }
    else if (t.matches('[data-consent-close]')) dialog?.close();
    else if (t.matches('[data-consent-accept]')) decide(true, true);
    else if (t.matches('[data-consent-reject]')) decide(false, false);
    else if (t.matches('[data-consent-save]')) decide($('#c-analytics', dialog).checked, $('#c-embeds', dialog).checked);
    else if (t.matches('[data-consent-allow]')) {
      // Turn on third-party content everywhere; the analytics choice is unchanged.
      decide(C.get('analytics'), true);
    }
    else if (t.matches('[data-consent-once]')) {
      // Load every embed from this provider on the page, without remembering a choice.
      const provider = t.closest('.embed-gate')?.dataset.provider;
      $$(`.embed-gate[data-provider="${provider}"] iframe[data-consent-src]`).forEach(activateFrame);
    }
  });
  dialog?.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  if (!C.decided()) showBanner(true);
})();

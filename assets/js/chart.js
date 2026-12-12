// Home-page archive chart: one dot per essay, re-laid out per story step.
const NS = 'http://www.w3.org/2000/svg';
const BUCKET_ORDER = { ds: 0, ml: 1, other: 2, genai: 3 };

const el = (name, attrs = {}) => {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
};
const fmtDate = (iso) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

export function initChart(story) {
  const data = JSON.parse(story.querySelector('[data-chart-data]').textContent);
  const plot = story.querySelector('[data-chart-plot]');
  const svg = story.querySelector('[data-chart-svg]');
  const tip = story.querySelector('[data-chart-tip]');
  const years = data.years.map((y) => y.year);
  const peakYear = data.peak_year;

  const essays = data.items.map((d) => ({ ...d, kind: 'essay' }));
  const tips = data.tips.filter((d) => years.includes(d.y)).map((d) => ({ ...d, kind: 'tip' }));
  const nodes = [...essays, ...tips];

  const axisTime = el('g', { class: 'axis axis--time' });
  const axisYears = el('g', { class: 'axis axis--years' });
  const axisTips = el('g', { class: 'axis axis--tips' });
  const dots = el('g', { class: 'dots' });
  svg.append(axisTime, axisYears, axisTips, dots);

  nodes.forEach((n, i) => {
    const c = el('circle', { class: n.kind === 'tip' ? 'dot dot--tip' : 'dot', r: 4, 'data-b': n.b });
    c.dataset.i = i;
    n.el = c;
    dots.append(c);
  });

  let W = 0, H = 0, R = 4;
  const pos = {};

  function stripLayout() {
    const padX = 8;
    const t0 = new Date(`${years[0]}-01-01`).getTime();
    const t1 = new Date(`${years[years.length - 1] + 1}-01-01`).getTime();
    const x = (iso) => padX + ((new Date(iso).getTime() - t0) / (t1 - t0)) * (W - 2 * padX);
    const cy = H * 0.46;
    const placed = [];
    const out = [];
    const d = R * 2 + 1.5;
    essays
      .map((n, i) => ({ n, i, x: x(n.d) }))
      .sort((a, b) => a.x - b.x)
      .forEach(({ n, i, x: px }) => {
        let y = cy;
        for (let k = 0; k < 400; k++) {
          const off = Math.ceil(k / 2) * (d / 2) * (k % 2 ? -1 : 1);
          y = cy + off;
          if (!placed.some((p) => (p.x - px) ** 2 + (p.y - y) ** 2 < d * d)) break;
        }
        placed.push({ x: px, y });
        out[i] = [px, y];
      });
    // time ticks
    axisTime.replaceChildren();
    const maxSpread = Math.max(...placed.map((p) => Math.abs(p.y - cy)));
    const baseY = cy + maxSpread + R + 18;
    years.concat(years[years.length - 1] + 1).forEach((yr, k) => {
      const px = x(`${yr}-01-01`);
      axisTime.append(el('line', { x1: px, x2: px, y1: cy - maxSpread - R - 8, y2: baseY - 8 }));
      if (k < years.length) {
        const t = el('text', { x: px + 6, y: baseY + 4 });
        t.textContent = yr;
        axisTime.append(t);
      }
    });
    return out;
  }

  function columnsLayout() {
    const gutter = W >= 560 ? 64 : 0;
    const bandW = (W - gutter) / years.length;
    const gap = 1.5;
    const essayMax = Math.max(...data.years.map((y) => y.count));
    const tipCounts = years.map((yr) => tips.filter((t) => t.y === yr).length);
    const tipMax = Math.max(1, ...tipCounts);
    const essayH = H * 0.66;
    const tipH = H * 0.2;
    let r = 12;
    let cols = 1;
    for (; r >= 2; r -= 0.25) {
      const cell = 2 * r + gap;
      cols = Math.max(1, Math.floor((bandW * 0.78) / cell));
      if (Math.ceil(essayMax / cols) * cell <= essayH && Math.ceil(tipMax / cols) * cell <= tipH) break;
    }
    R = r;
    const cell = 2 * r + gap;
    const base = H * 0.72;
    const byYear = new Map(years.map((y) => [y, []]));
    const byYearTips = new Map(years.map((y) => [y, []]));
    essays.forEach((n, i) => byYear.get(n.y)?.push(i));
    tips.forEach((n, i) => byYearTips.get(n.y)?.push(essays.length + i));
    const place = (list, yr, dir) => {
      const cx = gutter + (years.indexOf(yr) + 0.5) * bandW;
      const left = cx - ((cols - 1) * cell) / 2;
      return list.map((idx, k) => [idx, left + (k % cols) * cell, base + dir * (Math.floor(k / cols) * cell + cell / 2 + 3) + (dir > 0 ? 18 : 0)]);
    };
    const byDate = {}, byTopic = {};
    years.forEach((yr) => {
      const list = byYear.get(yr);
      place([...list].sort((a, b) => nodes[a].d.localeCompare(nodes[b].d)), yr, -1).forEach(([i, x, y]) => (byDate[i] = [x, y]));
      place(
        [...list].sort((a, b) => BUCKET_ORDER[nodes[a].b] - BUCKET_ORDER[nodes[b].b] || nodes[a].d.localeCompare(nodes[b].d)),
        yr, -1
      ).forEach(([i, x, y]) => (byTopic[i] = [x, y]));
      const tl = byYearTips.get(yr) || [];
      place([...tl].sort((a, b) => nodes[a].d.localeCompare(nodes[b].d)), yr, 1).forEach(([i, x, y]) => {
        byDate[i] = [x, y];
        byTopic[i] = [x, y];
      });
    });

    axisYears.replaceChildren();
    axisYears.append(el('line', { x1: gutter, x2: W, y1: base, y2: base }));
    years.forEach((yr, k) => {
      const t = el('text', { x: gutter + (k + 0.5) * bandW, y: base + 15, 'text-anchor': 'middle' });
      t.textContent = yr;
      if (yr === peakYear) t.classList.add('is-peak');
      axisYears.append(t);
    });
    axisTips.replaceChildren();
    if (!gutter) return { byDate, byTopic, tipShift: 18 };
    const lblE = el('text', { x: 0, y: base - 8 });
    lblE.textContent = 'Essays ↑';
    const lblT = el('text', { x: 0, y: base + 30 });
    lblT.textContent = 'Tips ↓';
    axisTips.append(lblE, lblT);
    return { byDate, byTopic, tipShift: 18 };
  }

  function measure() {
    const rect = plot.getBoundingClientRect();
    W = Math.max(200, rect.width);
    H = Math.max(180, rect.height);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const cols = columnsLayout();
    const rCols = R;
    R = Math.min(rCols + 0.5, Math.max(3, W / 120));
    pos.strip = stripLayout();
    pos.stripR = R;
    pos.cols = cols;
    pos.colsR = rCols;
  }

  let state = 'intro';
  function apply(animate = true) {
    const useStrip = state === 'intro' || state === 'dots';
    const map = useStrip ? pos.strip : state === 'years' ? pos.cols.byDate : pos.cols.byTopic;
    const r = useStrip ? pos.stripR : pos.colsR;
    const n = nodes.length;
    nodes.forEach((node, i) => {
      let p = map[i];
      if (!p) p = pos.cols.byDate[i] || [W / 2, H];
      node.el.setAttribute('r', r);
      node.el.style.setProperty('--delay', animate ? `${Math.round((i / n) * 380)}ms` : '0ms');
      node.el.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)`;
      node.el.classList.toggle('is-dim', state === 'years' && node.kind !== 'tip' && node.y !== peakYear);
    });
  }

  function setState(next) {
    if (next === state) return;
    state = next;
    story.dataset.state = state;
    hideTip();
    apply(true);
  }

  // Tooltip + click-through
  function showTip(c) {
    const n = nodes[c.dataset.i];
    if (!n || getComputedStyle(c).opacity < 0.3) return;
    const b = document.createElement('b');
    b.textContent = n.t;
    tip.replaceChildren(b, document.createTextNode(`${fmtDate(n.d)} · ${n.kind === 'tip' ? 'Tip' : 'Essay'}`));
    const box = c.getBoundingClientRect();
    const pr = plot.getBoundingClientRect();
    const x = Math.min(Math.max(box.left + box.width / 2 - pr.left, 100), pr.width - 100);
    tip.style.left = `${x}px`;
    tip.style.top = `${box.top - pr.top}px`;
    tip.hidden = false;
    svg.querySelector('.is-active')?.classList.remove('is-active');
    c.classList.add('is-active');
  }
  function hideTip() {
    tip.hidden = true;
    svg.querySelector('.is-active')?.classList.remove('is-active');
  }
  svg.addEventListener('pointerover', (e) => { if (e.target.matches('.dot')) showTip(e.target); });
  svg.addEventListener('pointerleave', hideTip);
  svg.addEventListener('click', (e) => {
    const c = e.target.closest('.dot');
    if (!c) return;
    const n = nodes[c.dataset.i];
    if (e.pointerType === 'touch' && tip.hidden) { showTip(c); return; }
    if (n) window.location.href = n.u;
  });

  // Steps drive state
  const steps = [...story.querySelectorAll('[data-step]')];
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((en) => { if (en.isIntersecting) setState(en.target.dataset.step); });
    },
    { rootMargin: matchMedia('(min-width: 64rem)').matches ? '-48% 0px -48% 0px' : '-72% 0px -26% 0px' }
  );
  steps.forEach((s) => io.observe(s));

  // Initial paint: lay out without animation, then fade dots in.
  story.dataset.state = state;
  measure();
  svg.classList.add('is-measuring');
  apply(false);
  requestAnimationFrame(() => {
    svg.classList.remove('is-measuring');
    story.classList.add('is-ready');
  });

  let raf = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      measure();
      svg.classList.add('is-measuring');
      apply(false);
      requestAnimationFrame(() => svg.classList.remove('is-measuring'));
    });
  }).observe(plot);
}

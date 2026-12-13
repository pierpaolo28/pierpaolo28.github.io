// Home-page archive chart: one dot per essay, re-laid out per story step.
const NS = 'http://www.w3.org/2000/svg';
const BUCKET_ORDER = { ds: 0, ml: 1, other: 2, genai: 3 };

const el = (name, attrs = {}) => {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
};
const RAD = Math.PI / 180;
const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) / RAD;
const MAP_STATES = new Set(['europe', 'world']);
// What each map step frames (lon/lat); the land layers extend beyond these so
// the plot is always filled.
const MAP_VIEWS = {
  europe: { lon: [-7, 21], lat: [37.5, 54.5], layer: 'europe' },
  world: { lon: [-92, 122], lat: [-6, 58], layer: 'world' },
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

  const ghEl = story.querySelector('[data-chart-github]');
  const gh = ghEl ? JSON.parse(ghEl.textContent) : null;
  const ghYears = gh ? new Map(gh.years.filter((y) => years.includes(y.year)).map((y) => [y.year, y.contributions])) : new Map();
  const fmtNum = (v) => v.toLocaleString('en-GB');

  const essays = data.items.map((d) => ({ ...d, kind: 'essay' }));
  const tips = data.tips.filter((d) => years.includes(d.y)).map((d) => ({ ...d, kind: 'tip' }));
  const nodes = [...essays, ...tips];

  const axisTime = el('g', { class: 'axis axis--time' });
  const axisYears = el('g', { class: 'axis axis--years' });
  const axisTips = el('g', { class: 'axis axis--tips' });
  const axisCode = el('g', { class: 'axis axis--code' });
  const code = el('g', { class: 'code' });
  const dots = el('g', { class: 'dots' });
  // Places: dotted land + route (scaled together as one view), with pins in
  // screen space on top so they keep their size while the map zooms.
  // The plot edges fade out (two luminance masks, one per axis) rather than
  // cutting the land off.
  const map = el('g', { class: 'map' });
  const defs = el('defs');
  const fadeRects = [];
  ['x', 'y'].forEach((axis) => {
    const grad = el('linearGradient', { id: `chart-fade-${axis}-g`, x1: 0, y1: 0, x2: axis === 'x' ? 1 : 0, y2: axis === 'y' ? 1 : 0 });
    [[0, 0], [0.07, 1], [0.93, 1], [1, 0]].forEach(([o, v]) =>
      grad.append(el('stop', { offset: o, 'stop-color': v ? '#fff' : '#000' }))
    );
    const mask = el('mask', { id: `chart-fade-${axis}`, maskUnits: 'userSpaceOnUse', maskContentUnits: 'userSpaceOnUse' });
    const rect = el('rect', { fill: `url(#chart-fade-${axis}-g)` });
    mask.append(rect);
    fadeRects.push(mask, rect);
    defs.append(grad, mask);
  });
  const mapView = el('g', { class: 'map__view' });
  const land = { world: el('path', { class: 'land land--world' }), europe: el('path', { class: 'land land--europe' }) };
  const routes = el('g', { class: 'routes' });
  mapView.append(land.world, land.europe, routes);
  const mapFadeX = el('g', { mask: 'url(#chart-fade-x)' });
  const mapFadeY = el('g', { mask: 'url(#chart-fade-y)' });
  mapFadeY.append(mapView);
  mapFadeX.append(mapFadeY);
  map.append(defs, mapFadeX);
  const pinsG = el('g', { class: 'pins' });
  svg.append(map, axisTime, axisYears, axisTips, axisCode, code, dots, pinsG);
  let squares = []; // [{ el, year, x, y, base }]
  let unit = 1;

  nodes.forEach((n, i) => {
    const c = el('circle', { class: n.kind === 'tip' ? 'dot dot--tip' : 'dot', r: 4, 'data-b': n.b });
    c.dataset.i = i;
    n.el = c;
    dots.append(c);
  });

  let W = 0, H = 0, R = 4;
  const pos = {};

  // Places data (from _data/places.yml) and the route between them.
  const placesEl = story.querySelector('[data-chart-places]');
  const places = placesEl ? JSON.parse(placesEl.textContent) : null;
  const placeById = new Map();
  const moves = [];
  if (places) {
    places.places.forEach((p) => {
      const g = el('g', { class: 'pin', 'data-role': p.role });
      g.append(
        el('circle', { class: 'pin__hit', r: 14 }),
        el('circle', { class: 'pin__ring', r: 5 }),
        el('circle', { class: 'pin__dot', r: 4.5 })
      );
      const labelEl = el('text', { class: 'pin__label' });
      labelEl.textContent = p.city;
      g.append(labelEl);
      g.dataset.id = p.id;
      pinsG.append(g);
      placeById.set(p.id, { ...p, el: g, labelEl, mx: p.lon, my: -mercY(p.lat), views: new Set(), at: {} });
    });
    // Order of appearance per view: the first place at once, each later one
    // when the line reaching it has been drawn.
    const STEP_MS = 520;
    const t = { europe: 0, world: 0 };
    const first = placeById.get(places.moves[0]?.from);
    if (first) first.at.europe = 0;
    places.moves.forEach((m) => {
      const a = placeById.get(m.from), b = placeById.get(m.to);
      if (!a || !b) return;
      const view = m.view === 'europe' ? 'europe' : 'world';
      const path = el('path', { class: `route${m.kind === 'visit' ? ' route--visit' : ''}`, pathLength: 1 });
      routes.append(path);
      // Each view shows its own moves plus those of the views before it.
      const delay = t[view];
      t[view] += STEP_MS;
      moves.push({ a, b, view, el: path, delay });
      [a, b].forEach((p) => {
        p.views.add(view);
        if (view === 'europe') p.views.add('world');
      });
      if (b.at[view] === undefined) b.at[view] = delay + STEP_MS * 0.8;
      if (a.at[view] === undefined) a.at[view] = delay;
    });
    placeById.get(places.moves[places.moves.length - 1]?.to)?.el.classList.add('is-now');
    // Route curve: a quadratic arc bowing north, in map units.
    moves.forEach((m) => {
      const { mx: x1, my: y1 } = m.a, { mx: x2, my: y2 } = m.b;
      const dx = x2 - x1, dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      let nx = dy / len, ny = -dx / len;
      if (ny > 0) { nx = -nx; ny = -ny; }
      const k = len * 0.22;
      const cx = (x1 + x2) / 2 + nx * k, cy = (y1 + y2) / 2 + ny * k;
      m.el.setAttribute('d', `M${x1.toFixed(3)} ${y1.toFixed(3)}Q${cx.toFixed(3)} ${cy.toFixed(3)} ${x2.toFixed(3)} ${y2.toFixed(3)}`);
    });

    // Land dots: a small bitmap per layer, decoded into one path of
    // zero-length round-capped segments (one per land cell).
    fetch(new URL(`../data/land.json${new URL(import.meta.url).search}`, import.meta.url))
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data) => {
        for (const [name, L] of Object.entries(data.layers)) {
          if (!land[name]) continue;
          const bits = Uint8Array.from(atob(L.bits), (c) => c.charCodeAt(0));
          const parts = [];
          for (let k = 0; k < L.cols * L.rows; k++) {
            if (!(bits[k >> 3] & (0x80 >> (k & 7)))) continue;
            const x = L.x0 + ((k % L.cols) + 0.5) * L.cell;
            const y = (Math.floor(k / L.cols) + 0.5) * L.cell - L.y0;
            parts.push(`M${x.toFixed(2)} ${y.toFixed(2)}h0`);
          }
          land[name].setAttribute('d', parts.join(''));
          land[name].style.strokeWidth = `${(L.cell * (name === 'europe' ? 0.36 : 0.46)).toFixed(3)}px`;
        }
        map.classList.add('is-loaded');
      })
      .catch(() => {}); // pins and routes still tell the story without land
  }
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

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

    // GitHub contributions as unit squares below the axis (each = `unit`).
    if (ghYears.size) {
      const top = base + 24;
      const rows = Math.max(1, Math.floor((H - top - 4) / cell));
      const maxC = Math.max(...ghYears.values());
      const NICE = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
      unit = NICE.find((u) => Math.ceil(maxC / u) <= rows * cols) || NICE[NICE.length - 1];
      code.replaceChildren();
      squares = [];
      const side = Math.max(2, 2 * r - 1);
      years.forEach((yr) => {
        const c = ghYears.get(yr) || 0;
        // Whole squares, plus a partial one (filled bottom-up) for the remainder.
        const full = Math.floor(c / unit);
        const rest = c / unit - full;
        const count = full + (rest >= 0.05 ? 1 : 0);
        const cx = gutter + (years.indexOf(yr) + 0.5) * bandW;
        const left = cx - ((cols - 1) * cell) / 2;
        for (let k = 0; k < count; k++) {
          const h = k < full ? side : Math.max(1, side * rest);
          const rect = el('rect', { class: 'sq', width: side, height: h.toFixed(2), x: -side / 2, y: (side / 2 - h).toFixed(2) });
          rect.dataset.year = yr;
          code.append(rect);
          squares.push({ el: rect, year: yr, x: left + (k % cols) * cell, y: top + Math.floor(k / cols) * cell + cell / 2, base: base + 2, delay: years.indexOf(yr) * 90 + Math.floor(k / cols) * 35 });
        }
      });
      const key = story.querySelector('[data-chart-unit-label]');
      if (key) key.textContent = `= ${fmtNum(unit)} GitHub contribution${unit === 1 ? '' : 's'}`;
    }

    axisYears.replaceChildren();
    axisYears.append(el('line', { x1: gutter, x2: W, y1: base, y2: base }));
    years.forEach((yr, k) => {
      const t = el('text', { x: gutter + (k + 0.5) * bandW, y: base + 15, 'text-anchor': 'middle' });
      t.textContent = yr;
      if (yr === peakYear) t.classList.add('is-peak');
      axisYears.append(t);
    });
    axisTips.replaceChildren();
    axisCode.replaceChildren();
    if (!gutter) return { byDate, byTopic, tipShift: 18 };
    const lblE2 = el('text', { x: 0, y: base - 8 });
    lblE2.textContent = 'Essays ↑';
    const lblC = el('text', { x: 0, y: base + 30 });
    lblC.textContent = 'Code ↓';
    axisCode.append(lblE2, lblC);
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
    if (places) measureMap();
  }

  // Fit each map view into the plot; the world view (which shows the places
  // headline) keeps clear of it.
  const placesStat = story.querySelector('.chart__stat--places');
  function measureMap() {
    for (let i = 0; i < fadeRects.length; i += 2) {
      const rect = fadeRects[i + 1];
      rect.setAttribute('width', W);
      rect.setAttribute('height', H);
    }
    const pad = 10;
    const full = { x: pad, y: pad, w: W - 2 * pad, h: H - 2 * pad };
    // The world view sits below the headline, or beside it when that leaves
    // more room (short, wide plots such as phones in landscape).
    const worldAreas = [full];
    if (placesStat) {
      const bottom = placesStat.offsetTop + placesStat.offsetHeight + 12;
      const left = placesStat.offsetLeft - 16;
      worldAreas.splice(0, 1,
        { x: pad, y: bottom, w: W - 2 * pad, h: H - bottom - pad },
        { x: pad, y: pad, w: left - pad, h: H - 2 * pad });
    }
    const fit = (v, area) => {
      const x0 = v.lon[0], x1 = v.lon[1];
      const y0 = -mercY(v.lat[1]), y1 = -mercY(v.lat[0]);
      return Math.min(area.w / (x1 - x0), area.h / (y1 - y0));
    };
    pos.map = {};
    for (const [name, v] of Object.entries(MAP_VIEWS)) {
      const area = name === 'world'
        ? worldAreas.filter((a) => a.w > 40 && a.h > 40).sort((a, b) => fit(v, b) - fit(v, a))[0] || full
        : full;
      const x0 = v.lon[0], x1 = v.lon[1];
      const y0 = -mercY(v.lat[1]), y1 = -mercY(v.lat[0]);
      const s = fit(v, area);
      const tx = area.x + (area.w - (x1 - x0) * s) / 2 - x0 * s;
      const ty = area.y + (area.h - (y1 - y0) * s) / 2 - y0 * s;
      pos.map[name] = { s, tx, ty };
    }
  }

  let state = 'intro';
  function apply(animate = true) {
    const useStrip = state === 'intro' || state === 'dots';
    const map = useStrip ? pos.strip : state === 'years' ? pos.cols.byDate : pos.cols.byTopic; // 'code' keeps topic columns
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
    const showCode = state === 'code';
    squares.forEach((sq) => {
      sq.el.style.setProperty('--delay', animate && showCode ? `${sq.delay}ms` : '0ms');
      sq.el.style.transform = `translate(${sq.x.toFixed(1)}px, ${(showCode ? sq.y : sq.base).toFixed(1)}px)`;
    });
    if (places) applyMap(animate);
  }

  // The map holds the Europe framing until the world step, so entering the
  // places from above starts close in, and leaving the world zooms back.
  let mapViewName = 'europe';
  function applyMap(animate) {
    const onMap = MAP_STATES.has(state);
    const prevView = mapViewName;
    if (onMap) mapViewName = state;
    const view = pos.map[mapViewName];
    const zooming = animate && onMap && prevView !== mapViewName;
    const zoomWait = zooming && mapViewName === 'world' ? 800 : 0; // routes wait for the zoom out
    const delayOf = (ms) => (animate && !reduceMotion.matches ? `${Math.round(ms)}ms` : '0ms');
    mapView.style.transform = `translate(${view.tx.toFixed(2)}px, ${view.ty.toFixed(2)}px) scale(${view.s.toFixed(4)})`;
    routes.style.strokeWidth = `${(1.5 / view.s).toFixed(4)}px`;
    map.dataset.view = mapViewName;
    moves.forEach((m) => {
      const shown = onMap && (m.view === state || (m.view === 'europe' && state === 'world'));
      const isNew = shown && m.view === state;
      m.el.classList.toggle('is-shown', shown);
      m.el.style.setProperty('--delay', isNew ? delayOf(zoomWait + m.delay) : '0ms');
    });
    placeById.forEach((p) => {
      const x = view.tx + p.mx * view.s;
      const y = view.ty + p.my * view.s;
      p.el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
      const shown = onMap && p.views.has(mapViewName);
      p.el.classList.toggle('is-shown', shown);
      p.el.style.setProperty('--delay', shown ? delayOf(zoomWait + (p.at[mapViewName] || 0)) : '0ms');
      const side = p.label?.[mapViewName];
      p.el.dataset.label = side || 'none';
      if (side) {
        const off = 9;
        const [lx, ly, anchor] =
          side === 'left' ? [-off, 4, 'end'] : side === 'right' ? [off, 4, 'start'] : side === 'above' ? [0, -off - 2, 'middle'] : [0, off + 10, 'middle'];
        p.labelEl.setAttribute('x', lx);
        p.labelEl.setAttribute('y', ly);
        p.labelEl.setAttribute('text-anchor', anchor);
      }
    });
  }

  // Headline number in the code step counts up once, the first time it is shown.
  const statNum = story.querySelector('[data-count-to]');
  let counted = false;
  function countUp() {
    if (counted || !statNum) return;
    counted = true;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = +statNum.dataset.countTo;
    const final = statNum.textContent;
    const t0 = performance.now();
    const dur = 1400;
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      const eased = 1 - (1 - t) ** 3;
      statNum.textContent = t < 1 ? fmtNum(Math.round((to * eased) / 10) * 10) : final;
      if (t < 1) requestAnimationFrame(tick);
    };
    statNum.textContent = '0';
    requestAnimationFrame(tick);
  }

  function setState(next) {
    if (next === state) return;
    state = next;
    story.dataset.state = state;
    hideTip();
    apply(true);
    if (state === 'code') countUp();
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
    svg.querySelectorAll('.is-active').forEach((n) => n.classList.remove('is-active'));
  }
  function showCodeTip(sq) {
    if (state !== 'code') return;
    const yr = +sq.dataset.year;
    const b = document.createElement('b');
    b.textContent = `${fmtNum(ghYears.get(yr) || 0)} contributions`;
    tip.replaceChildren(b, document.createTextNode(`${yr} · GitHub`));
    const box = sq.getBoundingClientRect();
    const pr = plot.getBoundingClientRect();
    const col = [...code.querySelectorAll(`.sq[data-year="${yr}"]`)];
    const topY = Math.min(...col.map((n) => n.getBoundingClientRect().top));
    tip.style.left = `${Math.min(Math.max(box.left + box.width / 2 - pr.left, 100), pr.width - 100)}px`;
    tip.style.top = `${topY - pr.top}px`;
    tip.hidden = false;
    code.querySelectorAll('.is-active').forEach((n) => n.classList.remove('is-active'));
    col.forEach((n) => n.classList.add('is-active'));
  }
  function showPlaceTip(pin) {
    const p = placeById.get(pin.dataset.id);
    if (!p || !MAP_STATES.has(state) || !pin.classList.contains('is-shown')) return;
    const b = document.createElement('b');
    b.textContent = `${p.city}${p.country && p.country !== p.city ? `, ${p.country}` : ''}`;
    tip.replaceChildren(b, document.createTextNode(p.note || ''));
    const box = pin.querySelector('.pin__dot').getBoundingClientRect();
    const pr = plot.getBoundingClientRect();
    tip.style.left = `${Math.min(Math.max(box.left + box.width / 2 - pr.left, 100), pr.width - 100)}px`;
    tip.style.top = `${box.top - pr.top}px`;
    tip.hidden = false;
    pinsG.querySelector('.is-active')?.classList.remove('is-active');
    pin.classList.add('is-active');
  }
  svg.addEventListener('pointerover', (e) => {
    const pin = e.target.closest('.pin');
    if (pin) showPlaceTip(pin);
    else if (e.target.matches('.dot')) showTip(e.target);
    else if (e.target.matches('.sq')) showCodeTip(e.target);
  });
  svg.addEventListener('pointerleave', hideTip);
  svg.addEventListener('click', (e) => {
    const pin = e.target.closest('.pin');
    if (pin) { showPlaceTip(pin); return; }
    const sq = e.target.closest('.sq');
    if (sq && state === 'code') { if (e.pointerType === 'touch') showCodeTip(sq); else if (gh) window.open(gh.url, '_blank', 'noopener'); return; }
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

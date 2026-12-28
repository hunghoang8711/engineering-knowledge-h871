/* Time Chart presentation helpers: repeat-cycle detection, equipment lanes and
   dependency arrows. Read-only: never changes the worksheet, links or saved data. */
(function (root) {
  'use strict';
  const EPS = 0.05;

  // The cycle is the time shift after which the same operations (same equipment,
  // description and duration) happen again. Returns null for single-cycle data.
  function detectRepeat(records) {
    const key = r => r.mechanism + '|' + r.operation + '|' + Math.round(r.duration * 100);
    const groups = new Map();
    records.forEach(r => { if (!groups.has(key(r))) groups.set(key(r), []); groups.get(key(r)).push(r.start); });
    const candidates = new Set();
    groups.forEach(starts => starts.forEach(a => starts.forEach(b => { if (b - a > EPS) candidates.add(Math.round((b - a) * 1000) / 1000); })));
    const lastStart = Math.max(...records.map(r => r.start));
    let best = null;
    [...candidates].sort((a, b) => a - b).forEach(period => {
      const eligible = records.filter(r => r.start + period <= lastStart + EPS);
      const matched = eligible.filter(r => groups.get(key(r)).some(s => Math.abs(s - r.start - period) <= EPS)).length;
      if (matched < 3 || matched / eligible.length < 0.4) return;
      if (!best || matched > best.matched) best = { period, matched };
    });
    if (best) best.start = Math.min(...records.map(r => r.start));
    return best;
  }

  // Share of one cycle each equipment is working: operations starting inside the first cycle.
  function busyShare(records, repeat) {
    const share = new Map();
    if (!repeat) return share;
    records.forEach(r => {
      if (r.start >= repeat.start + repeat.period - EPS) return;
      share.set(r.mechanism, (share.get(r.mechanism) || 0) + r.duration / repeat.period);
    });
    return share;
  }

  // Overlapping operations of one equipment are stacked so that none is hidden.
  function stack(records) {
    const ends = [], level = new Map(), clash = new Set();
    [...records].sort((a, b) => a.start - b.start || a.sourceRow - b.sourceRow).forEach(r => {
      records.forEach(o => { if (o !== r && Math.min(o.end, r.end) - Math.max(o.start, r.start) > 1e-6) clash.add(r.sourceRow); });
      let i = ends.findIndex(end => end <= r.start + 1e-6);
      if (i < 0) i = ends.length;
      ends[i] = r.end;
      level.set(r.sourceRow, i);
    });
    return { level, clash, count: Math.max(1, ends.length) };
  }

  function roundedPath(points) {
    const p = points.filter((q, i) => !i || Math.abs(q[0] - points[i - 1][0]) > 0.5 || Math.abs(q[1] - points[i - 1][1]) > 0.5);
    let d = 'M' + p[0][0] + ' ' + p[0][1];
    for (let i = 1; i < p.length - 1; i++) {
      const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
      const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
      const r = Math.min(5, l1 / 2, l2 / 2);
      d += ' L' + (b[0] - (b[0] - a[0]) / l1 * r) + ' ' + (b[1] - (b[1] - a[1]) / l1 * r) +
        ' Q' + b[0] + ' ' + b[1] + ' ' + (b[0] + (c[0] - b[0]) / l2 * r) + ' ' + (b[1] + (c[1] - b[1]) / l2 * r);
    }
    const last = p[p.length - 1];
    return d + ' L' + last[0] + ' ' + last[1];
  }

  // Stepped orthogonal route: short exit from the source end, one vertical rail,
  // and a final turn into the start of the target bar. Every candidate is scored:
  // staying close matters, but crossing other bars or reusing a rail costs extra.
  function route(source, target, bars, rails) {
    const down = target.y > source.y;
    const edgeY = down ? target.top - 1 : target.bottom + 1;
    const approachY = down ? target.top - 8 : target.bottom + 8;
    const tx = target.left + Math.min(7, (target.right - target.left) / 2);
    const others = bars.filter(b => b !== source && b !== target);
    const shapes = [];
    // One turn: run along the source row, then drop straight into the target.
    if (tx >= source.right + 3) shapes.push({ x: tx, points: [[source.right, source.y], [tx, source.y], [tx, edgeY]] });
    const xs = [source.right + 6, source.right + 12, source.right + 20];
    others.forEach(b => xs.push(b.right + 6, b.left - 6));
    xs.filter(x => x >= source.right + 4).forEach(x => shapes.push({ x,
      points: [[source.right, source.y], [x, source.y], [x, approachY], [tx, approachY], [tx, edgeY]] }));

    const cost = shape => {
      let total = 0;
      for (let i = 1; i < shape.points.length; i++) {
        const [a, b] = [shape.points[i - 1], shape.points[i]];
        const x1 = Math.min(a[0], b[0]), x2 = Math.max(a[0], b[0]), y1 = Math.min(a[1], b[1]), y2 = Math.max(a[1], b[1]);
        total += x2 - x1 + (y2 - y1);
        // Wide bars carry a time label, so crossing them costs much more.
        others.forEach(o => { if (x2 > o.left - 2 && x1 < o.right + 2 && y2 > o.top && y1 < o.bottom) total += o.right - o.left > 40 ? 430 : 130; });
        if (x1 === x2) total += 60 * rails.filter(r => r.from !== source.key && Math.abs(r.x - x1) < 5 &&
          Math.min(y2, r.y2) - Math.max(y1, r.y1) > 4).length;
      }
      return total + 12 * shape.points.length;
    };
    const best = shapes.map(shape => ({ shape, cost: cost(shape) })).sort((a, b) => a.cost - b.cost)[0].shape;
    const railEnd = best.points[2][1];
    rails.push({ x: best.x, y1: Math.min(source.y, railEnd), y2: Math.max(source.y, railEnd), from: source.key });
    return best.points;
  }

  function drawArrows(chart, edges) {
    chart.querySelector('.tc-dependency-overlay')?.remove();
    const origin = chart.getBoundingClientRect();
    const zoom = Number(chart.style.zoom) || 1;
    const bars = [...chart.querySelectorAll('.tc-bar[data-source-row]')].map(el => {
      const r = el.getBoundingClientRect();
      const top = (r.top - origin.top) / zoom + chart.scrollTop, left = (r.left - origin.left) / zoom + chart.scrollLeft;
      return { key: Number(el.dataset.sourceRow), lane: el.parentElement, left, right: left + r.width / zoom, top, bottom: top + r.height / zoom, y: top + r.height / zoom / 2 };
    });
    const byKey = new Map(bars.map(b => [b.key, b]));
    const rails = [], paths = [];
    edges.map(e => ({ e, source: byKey.get(Number(e.from)), target: byKey.get(Number(e.to)) }))
      // Inside one lane the order is already visible, so only cross-lane links are drawn.
      .filter(x => x.source && x.target && x.source.lane !== x.target.lane)
      .sort((a, b) => Math.abs(a.target.y - a.source.y) - Math.abs(b.target.y - b.source.y))
      .forEach(({ e, source, target }) => {
        const d = roundedPath(route(source, target, bars, rails));
        const formula = e.type === 'formula', ends = ' data-from="' + e.from + '" data-to="' + e.to + '"';
        paths.push('<g class="tc-dependency' + (formula ? ' formula' : '') + '"' + ends + '>' +
          '<path class="tc-dependency-halo" d="' + d + '"></path>' +
          '<path class="tc-dependency-path' + (formula ? ' formula' : '') + '" d="' + d + '" marker-end="url(#tc-dependency-arrow' + (formula ? '-formula' : '') + ')"' + ends + '></path>' +
          '<circle cx="' + source.right + '" cy="' + source.y + '" r="2.5"></circle></g>');
      });
    if (!paths.length) return;
    const width = Math.max(chart.scrollWidth, chart.clientWidth), height = Math.max(chart.scrollHeight, chart.clientHeight);
    const marker = (id, fill) => '<marker id="' + id + '" markerWidth="9" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L8,4 L0,8 Z" fill="' + fill + '"></path></marker>';
    chart.insertAdjacentHTML('beforeend', '<svg class="tc-dependency-overlay" width="' + width + '" height="' + height + '" aria-hidden="true"><defs>' +
      marker('tc-dependency-arrow', '#c3d0de') + marker('tc-dependency-arrow-before', '#fbbf24') + marker('tc-dependency-arrow-after', '#4ade80') + marker('tc-dependency-arrow-formula', '#7fd4f5') + '</defs>' + paths.join('') + '</svg>');
  }

  // Highlight one bar, what feeds it (before) and what it feeds (after); null resets.
  function focus(chart, sourceRow, edges) {
    if (!chart) return;
    const bars = [...chart.querySelectorAll('.tc-bar[data-source-row]')];
    const row = bars.some(b => b.dataset.sourceRow === sourceRow) ? sourceRow : null;
    const before = new Set(), after = new Set();
    if (row !== null) edges.forEach(e => {
      if (String(e.to) === row) before.add(String(e.from));
      if (String(e.from) === row) after.add(String(e.to));
    });
    chart.classList.toggle('has-focus', row !== null);
    bars.forEach(b => {
      b.classList.toggle('focus', b.dataset.sourceRow === row);
      b.classList.toggle('before', before.has(b.dataset.sourceRow));
      b.classList.toggle('after', after.has(b.dataset.sourceRow));
    });
    const overlay = chart.querySelector('.tc-dependency-overlay');
    if (!overlay) return;
    overlay.classList.toggle('focused', row !== null);
    [...overlay.querySelectorAll('g.tc-dependency')].forEach(g => {
      const isBefore = g.dataset.to === row, isAfter = g.dataset.from === row;
      g.classList.toggle('before', isBefore);
      g.classList.toggle('after', isAfter);
      g.classList.toggle('active', isBefore || isAfter);
      if (isBefore || isAfter) overlay.appendChild(g);
    });
  }

  root.H871TimeChart = { detectRepeat, busyShare, stack, drawArrows, focus };
})(typeof window === 'undefined' ? globalThis : window);

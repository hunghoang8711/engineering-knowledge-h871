/* Process Flow automatic layout: one lane per equipment, time order along the
   other axis. One node per lane per step, so nodes can never overlap. */
(function (root) {
  'use strict';
  const NODE_W = 194, LANE_GAP = 76, RANK_GAP = 88, MARGIN = 72;

  // records: {sourceRow, mechanism, start}; edges: {from, to}; returns null on a loop.
  function ranks(records, edges) {
    const byRow = new Map(records.map(r => [r.sourceRow, r]));
    const preds = new Map(records.map(r => [r.sourceRow, []]));
    edges.forEach(e => { if (byRow.has(e.from) && byRow.has(e.to)) preds.get(e.to).push(e.from); });
    const rank = new Map(), laneLast = new Map();
    let floor = 0, floorStart = -Infinity, highest = -1;
    while (rank.size < records.length) {
      const next = records.filter(r => !rank.has(r.sourceRow) && preds.get(r.sourceRow).every(p => rank.has(p)))
        .sort((a, b) => a.start - b.start || a.sourceRow - b.sourceRow)[0];
      if (!next) return null;
      // Operations starting later are never placed above earlier ones.
      if (next.start > floorStart + 0.01) { floor = Math.max(floor, highest); floorStart = next.start; }
      const value = Math.max(floor, (laneLast.get(next.mechanism) ?? -1) + 1,
        ...preds.get(next.sourceRow).map(p => rank.get(p) + 1));
      rank.set(next.sourceRow, value);
      laneLast.set(next.mechanism, value);
      highest = Math.max(highest, value);
    }
    return rank;
  }

  // direction 'TB': lanes are columns, time runs down. 'LR': lanes are rows, time runs right.
  function layout(records, edges, heights, direction, laneOrder) {
    const rank = ranks(records, edges);
    if (!rank) return null;
    // Lanes follow laneOrder when given; unlisted equipment keeps sheet order after it.
    const place = name => { const i = (laneOrder || []).indexOf(name); return i < 0 ? Infinity : i; };
    const lanes = [...new Set(records.map(r => r.mechanism))].sort((a, b) => place(a) - place(b) || 0);
    const count = Math.max(0, ...rank.values()) + 1;
    const height = row => heights.get(row) || 130;
    const positions = {}, bands = [];
    if (direction === 'TB') {
      const sizes = Array(count).fill(0);
      records.forEach(r => { const k = rank.get(r.sourceRow); sizes[k] = Math.max(sizes[k], height(r.sourceRow)); });
      const tops = sizes.reduce((list, size, i) => { list.push(i ? list[i - 1] + sizes[i - 1] + RANK_GAP : MARGIN); return list; }, []);
      records.forEach(r => { positions[r.sourceRow] = { x: MARGIN + lanes.indexOf(r.mechanism) * (NODE_W + LANE_GAP), y: tops[rank.get(r.sourceRow)] }; });
      const end = tops[count - 1] + sizes[count - 1] + 30;
      lanes.forEach((name, i) => bands.push({ name, x: MARGIN + i * (NODE_W + LANE_GAP) - LANE_GAP / 2, y: 8, width: NODE_W + LANE_GAP, height: end }));
    } else {
      const laneSize = lanes.map(name => Math.max(...records.filter(r => r.mechanism === name).map(r => height(r.sourceRow))));
      const tops = laneSize.reduce((list, size, i) => { list.push(i ? list[i - 1] + laneSize[i - 1] + LANE_GAP : MARGIN); return list; }, []);
      records.forEach(r => { positions[r.sourceRow] = { x: MARGIN + rank.get(r.sourceRow) * (NODE_W + RANK_GAP), y: tops[lanes.indexOf(r.mechanism)] }; });
      const end = MARGIN + count * (NODE_W + RANK_GAP);
      lanes.forEach((name, i) => bands.push({ name, x: 8, y: tops[i] - LANE_GAP / 2, width: end, height: laneSize[i] + LANE_GAP }));
    }
    return { positions, bands };
  }

  // ---- Main-line layout --------------------------------------------------
  // The longest chain of linked operations (most steps, then most time) is the
  // main line. Operations listed in `pinned` are pulled onto it where possible.
  function mainPath(records, edges, pinned) {
    const rank = ranks(records.map(r => ({ ...r, mechanism: r.sourceRow })), edges);
    if (!rank) return null;
    const best = new Map(), prev = new Map(), pin = new Set(pinned || []);
    const ordered = [...records].sort((a, b) => rank.get(a.sourceRow) - rank.get(b.sourceRow) || a.start - b.start || a.sourceRow - b.sourceRow);
    let end = null;
    ordered.forEach(r => {
      let score = 0, from = null;
      edges.forEach(e => { if (e.to === r.sourceRow && best.has(e.from) && best.get(e.from) > score) { score = best.get(e.from); from = e.from; } });
      score += 1000 + Math.min(999, Math.max(0, r.duration || 0)) / 1000 + (pin.has(r.sourceRow) ? 1000000 : 0);
      best.set(r.sourceRow, score); prev.set(r.sourceRow, from);
      if (end === null || score > best.get(end)) end = r.sourceRow;
    });
    const path = [];
    for (let row = end; row !== null; row = prev.get(row)) path.unshift(row);
    return { path, rank, ordered };
  }

  // direction 'LR': main line is a middle row, branches above/below.
  // direction 'TB': main line is a middle column, branches left/right.
  // sides: {equipment: -1 | 1} fixes where that equipment branches to.
  function spineLayout(records, edges, heights, direction, pinned, sides) {
    const main = mainPath(records, edges, pinned);
    if (!main) return null;
    const { path, rank, ordered } = main, onPath = new Set(path);
    const byRow = new Map(records.map(r => [r.sourceRow, r]));
    const lane = new Map(path.map(row => [row, 0]));
    // Each branch is a chain kept on one lane so that it reads as one line.
    const chains = [], taken = new Set(onPath);
    ordered.forEach(r => {
      if (taken.has(r.sourceRow)) return;
      const chain = [r.sourceRow]; taken.add(r.sourceRow);
      for (;;) {
        const next = edges.filter(e => e.from === chain[chain.length - 1] && !taken.has(e.to))
          .sort((a, b) => rank.get(a.to) - rank.get(b.to))[0];
        if (!next) break;
        chain.push(next.to); taken.add(next.to);
      }
      chains.push(chain);
    });
    const used = new Map(), sideOf = new Map();
    let turn = 1;
    chains.forEach(chain => {
      const name = byRow.get(chain[0]).mechanism, fixed = sides?.[name];
      if (!sideOf.has(name)) { sideOf.set(name, fixed || turn); if (!fixed) turn = -turn; }
      const side = sideOf.get(name), lo = rank.get(chain[0]), hi = rank.get(chain[chain.length - 1]);
      for (let depth = 1; ; depth++) {
        const free = (fixed ? [side * depth] : [side * depth, -side * depth])
          .find(k => !(used.get(k) || []).some(([a, b]) => lo <= b && a <= hi));
        if (free === undefined) continue;
        if (!used.has(free)) used.set(free, []);
        used.get(free).push([lo, hi]);
        chain.forEach(row => lane.set(row, free));
        break;
      }
    });
    const lanes = [...new Set(lane.values())].sort((a, b) => a - b);
    const height = row => heights.get(row) || 130;
    const count = Math.max(0, ...rank.values()) + 1;
    const positions = {};
    if (direction === 'TB') {
      const sizes = Array(count).fill(0);
      records.forEach(r => { const k = rank.get(r.sourceRow); sizes[k] = Math.max(sizes[k], height(r.sourceRow)); });
      const tops = sizes.reduce((list, size, i) => { list.push(i ? list[i - 1] + sizes[i - 1] + RANK_GAP : MARGIN); return list; }, []);
      records.forEach(r => { positions[r.sourceRow] = { x: MARGIN + lanes.indexOf(lane.get(r.sourceRow)) * (NODE_W + LANE_GAP), y: tops[rank.get(r.sourceRow)] }; });
    } else {
      const sizes = lanes.map(k => Math.max(...records.filter(r => lane.get(r.sourceRow) === k).map(r => height(r.sourceRow))));
      const tops = sizes.reduce((list, size, i) => { list.push(i ? list[i - 1] + sizes[i - 1] + LANE_GAP : MARGIN); return list; }, []);
      records.forEach(r => { positions[r.sourceRow] = { x: MARGIN + rank.get(r.sourceRow) * (NODE_W + RANK_GAP), y: tops[lanes.indexOf(lane.get(r.sourceRow))] }; });
    }
    return { positions, bands: [], path, lane };
  }

  // ---- Connector routing -------------------------------------------------
  // Links are orthogonal, keep clear of the cards and may use any of the four
  // ports at either end. Links with the same source or target share a trunk;
  // unrelated links are pushed into separate channels.
  const SIDES = ['left', 'right', 'top', 'bottom'];
  const NORMAL = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] };
  const HEADING = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // E, W, S, N
  const OUT = { right: 0, left: 1, bottom: 2, top: 3 }, IN = { left: 0, right: 1, top: 2, bottom: 3 };
  const STUB = 12, TURN = 28, CROSS = 16, GATE = 32, GATE_GAP = 20;

  // Side ports sit 49px below the card top (where the dots are drawn).
  function port(box, side) {
    if (box.gate) return side === 'left' ? [box.x, box.y + 16] : side === 'right' ? [box.x + GATE, box.y + 16] : side === 'top' ? [box.x + 16, box.y] : [box.x + 16, box.y + GATE];
    return side === 'left' ? [box.x, box.y + 49] : side === 'right' ? [box.x + box.w, box.y + 49] : side === 'top' ? [box.x + box.w / 2, box.y] : [box.x + box.w / 2, box.y + box.h];
  }

  const overlaps = (a, b, m) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;

  // One AND diamond beside each target that has several prerequisites.
  function placeGates(boxes, edges, direction, preferred) {
    const incoming = new Map();
    edges.forEach(e => { if (!incoming.has(e.to)) incoming.set(e.to, []); incoming.get(e.to).push(e.from); });
    const gates = new Map(), taken = [...boxes.values()];
    incoming.forEach((sources, row) => {
      if (sources.length < 2) return;
      const b = boxes.get(row), cy = b.y + 49, cx = b.x + b.w / 2;
      const options = {
        left: { x: b.x - GATE_GAP - GATE, y: cy - 16 }, top: { x: cx - 16, y: b.y - GATE_GAP - GATE },
        right: { x: b.x + b.w + GATE_GAP, y: cy - 16 }, bottom: { x: cx - 16, y: b.y + b.h + GATE_GAP }
      };
      const upstream = direction === 'TB' ? 'top' : 'left', downstream = direction === 'TB' ? 'bottom' : 'right';
      const best = SIDES.map(side => {
        const g = { ...options[side], w: GATE, h: GATE, gate: true, side, row };
        let score = sources.reduce((sum, s) => { const a = boxes.get(s); return sum + Math.abs(a.x + a.w / 2 - g.x - 16) + Math.abs(a.y + a.h / 2 - g.y - 16); }, 0) / sources.length;
        if (side === upstream) score -= 90;
        if (side === downstream) score += 90;
        if (preferred && preferred.get(row) === side) score -= 100000;
        if (g.x < 4 || g.y < 4) score += 1e7;
        if (taken.some(o => overlaps(g, o, 4))) score += 1e6;
        return { g, score };
      }).sort((a, c) => a.score - c.score)[0].g;
      gates.set(row, best);
      taken.push(best);
    });
    return gates;
  }

  function lines(values) {
    const out = [];
    values.sort((a, b) => a - b).forEach(v => { if (!out.length || v - out[out.length - 1] > 0.5) out.push(v); });
    return out;
  }
  function nearest(list, v) {
    let lo = 0, hi = list.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] < v - 0.5) lo = mid + 1; else hi = mid; }
    return lo;
  }

  function buildGrid(obstacles) {
    const xs = [4], ys = [4];
    obstacles.forEach(o => {
      if (o.gate) { xs.push(o.x - STUB, o.x + 16, o.x + GATE + STUB); ys.push(o.y - STUB, o.y + 16, o.y + GATE + STUB); return; }
      xs.push(o.x - 30, o.x - STUB, o.x + o.w / 2, o.x + o.w + STUB, o.x + o.w + 30);
      ys.push(o.y - 28, o.y - STUB, o.y + 49, o.y + o.h + STUB, o.y + o.h + 28);
    });
    const X = lines(xs.map(v => Math.max(4, v))), Y = lines(ys.map(v => Math.max(4, v)));
    const W = X.length, H = Y.length, blockH = new Uint8Array(W * H), blockV = new Uint8Array(W * H);
    obstacles.forEach(o => {
      const m = o.gate ? 5 : 8, x1 = o.x - m, x2 = o.x + o.w + m, y1 = o.y - m, y2 = o.y + o.h + m;
      for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) {
        if (i + 1 < W && Y[j] > y1 && Y[j] < y2 && X[i + 1] > x1 && X[i] < x2) blockH[j * W + i] = 1;
        if (j + 1 < H && X[i] > x1 && X[i] < x2 && Y[j + 1] > y1 && Y[j] < y2) blockV[j * W + i] = 1;
      }
    });
    return { X, Y, W, H, blockH, blockV, usedH: new Map(), usedV: new Map() };
  }

  function heapPush(heap, item) {
    let i = heap.push(item) - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (heap[p].f <= item.f) break; heap[i] = heap[p]; i = p; }
    heap[i] = item;
  }
  function heapPop(heap) {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++;
        if (heap[c].f >= last.f) break;
        heap[i] = heap[c]; i = c;
      }
      heap[i] = last;
    }
    return top;
  }

  // A* from any port of `source` to any port of `target`.
  function search(grid, source, target, edge, roles, sides) {
    const { X, Y, W, blockH, blockV, usedH, usedV } = grid;
    const vertex = p => nearest(Y, p[1]) * W + nearest(X, p[0]);
    const rolePenalty = (box, side, role) => roles.has(box.key + side) && roles.get(box.key + side) !== role ? 90 : 0;
    const goals = new Map();
    sides.to.forEach(side => {
      const p = port(target, side), n = NORMAL[side];
      goals.set(vertex([p[0] + n[0] * STUB, p[1] + n[1] * STUB]), { side, point: p, extra: STUB + rolePenalty(target, side, 'in') });
    });
    const heuristic = v => {
      const x = X[v % W], y = Y[(v / W) | 0];
      return 0.7 * (Math.max(target.x - x, 0, x - target.x - target.w) + Math.max(target.y - y, 0, y - target.y - target.h));
    };
    const heap = [], cost = new Map(), from = new Map();
    const open = (state, g, parent, extra) => {
      if (cost.has(state) && cost.get(state) <= g) return;
      cost.set(state, g); from.set(state, parent);
      heapPush(heap, { f: g + heuristic((state / 4) | 0), g, state, ...extra });
    };
    sides.from.forEach(side => {
      const p = port(source, side), n = NORMAL[side];
      open(vertex([p[0] + n[0] * STUB, p[1] + n[1] * STUB]) * 4 + OUT[side], STUB + rolePenalty(source, side, 'out'), { side, point: p });
    });
    const related = u => u.from === edge.from || u.to === edge.to;
    while (heap.length) {
      const item = heapPop(heap);
      if (item.done) {
        const points = [item.goal.point];
        let state = item.state;
        for (;;) {
          const v = (state / 4) | 0;
          points.push([X[v % W], Y[(v / W) | 0]]);
          const parent = from.get(state);
          if (typeof parent === 'object') { points.push(parent.point); return { points: points.reverse(), fromSide: parent.side, toSide: item.goal.side }; }
          state = parent;
        }
      }
      if (item.g > cost.get(item.state)) continue;
      const v = (item.state / 4) | 0, dir = item.state % 4, i = v % W, j = (v / W) | 0;
      const goal = goals.get(v);
      if (goal && dir !== (IN[goal.side] ^ 1)) heapPush(heap, { f: item.g + goal.extra + (dir === IN[goal.side] ? 0 : TURN), g: item.g, state: item.state, done: true, goal });
      for (let d = 0; d < 4; d++) {
        if (d === (dir ^ 1)) continue;
        const ni = i + HEADING[d][0], nj = j + HEADING[d][1];
        if (ni < 0 || nj < 0 || ni >= W || nj >= grid.H) continue;
        const horizontal = d < 2, segment = horizontal ? j * W + Math.min(i, ni) : Math.min(j, nj) * W + i;
        if ((horizontal ? blockH : blockV)[segment]) continue;
        const length = Math.abs(X[ni] - X[i]) + Math.abs(Y[nj] - Y[j]);
        const users = (horizontal ? usedH : usedV).get(segment);
        let step = length;
        if (users) step = users.every(related) ? length * 0.7 : length * 2.6 + 6;
        const next = nj * W + ni;
        const across = horizontal ? usedV : usedH;
        const crossing = across.get(next) || across.get(next - (horizontal ? W : 1));
        if (crossing && !crossing.every(related)) step += CROSS;
        open(next * 4 + d, item.g + step + (d === dir ? 0 : TURN), item.state);
      }
    }
    return null;
  }

  function occupy(grid, points, edge) {
    const { X, Y, W } = grid;
    for (let k = 2; k < points.length - 1; k++) {
      const a = points[k - 1], b = points[k];
      const horizontal = Math.abs(a[1] - b[1]) < 0.5;
      const list = horizontal ? X : Y, fixed = horizontal ? nearest(Y, a[1]) : nearest(X, a[0]);
      const lo = nearest(list, Math.min(horizontal ? a[0] : a[1], horizontal ? b[0] : b[1]));
      const hi = nearest(list, Math.max(horizontal ? a[0] : a[1], horizontal ? b[0] : b[1]));
      for (let s = lo; s < hi; s++) {
        const key = horizontal ? fixed * W + s : s * W + fixed, map = horizontal ? grid.usedH : grid.usedV;
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(edge);
      }
    }
  }

  function simplify(points) {
    const p = points.filter((q, i) => !i || Math.abs(q[0] - points[i - 1][0]) > 0.5 || Math.abs(q[1] - points[i - 1][1]) > 0.5);
    return p.filter((q, i) => !i || i === p.length - 1 ||
      !((Math.abs(p[i - 1][0] - q[0]) < 0.5 && Math.abs(q[0] - p[i + 1][0]) < 0.5) || (Math.abs(p[i - 1][1] - q[1]) < 0.5 && Math.abs(q[1] - p[i + 1][1]) < 0.5)));
  }

  // nodes: Map row -> {x, y, w, h}; edges: [{from, to}]; preferred: Map row -> gate side.
  // Returns gates (Map row -> {x, y, side}), links (same order as edges) and
  // gateLinks (Map row -> points), all as [x, y] lists.
  function connect(nodes, edges, direction, preferred) {
    const boxes = new Map([...nodes].map(([row, b]) => [row, { ...b, key: 'n' + row }]));
    const gates = placeGates(boxes, edges, direction, preferred);
    gates.forEach((g, row) => { g.key = 'g' + row; });
    const grid = buildGrid([...boxes.values(), ...gates.values()]);
    const roles = new Map(), links = [], gateLinks = new Map();
    const opposite = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };
    gates.forEach((g, row) => {
      const target = boxes.get(row), points = [port(g, opposite[g.side]), port(target, g.side)];
      gateLinks.set(row, points);
      roles.set(target.key + g.side, 'in');
    });
    const span = e => { const a = boxes.get(e.from), b = boxes.get(e.to); return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); };
    edges.map((e, index) => ({ e, index })).sort((a, b) => span(a.e) - span(b.e)).forEach(({ e, index }) => {
      const source = boxes.get(e.from), gate = gates.get(e.to), target = gate || boxes.get(e.to);
      const sides = { from: SIDES, to: gate ? SIDES.filter(s => s !== opposite[gate.side]) : SIDES };
      const found = search(grid, source, target, e, roles, sides);
      if (!found) {
        // Cards dragged on top of each other can close every channel.
        const a = port(source, 'right'), b = port(target, 'left'), x = (a[0] + b[0]) / 2;
        links[index] = simplify([a, [x, a[1]], [x, b[1]], b]);
        return;
      }
      roles.set(source.key + found.fromSide, 'out');
      roles.set(target.key + found.toSide, 'in');
      occupy(grid, found.points, e);
      links[index] = simplify(found.points);
    });
    return { gates, links, gateLinks };
  }

  // SVG path with rounded corners.
  function roundedPath(points, radius = 12) {
    let d = 'M ' + points[0][0] + ' ' + points[0][1];
    for (let i = 1; i < points.length - 1; i++) {
      const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
      const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
      const r = Math.min(radius, l1 / 2, l2 / 2);
      d += ' L ' + (b[0] - (b[0] - a[0]) / l1 * r) + ' ' + (b[1] - (b[1] - a[1]) / l1 * r) +
        ' Q ' + b[0] + ' ' + b[1] + ' ' + (b[0] + (c[0] - b[0]) / l2 * r) + ' ' + (b[1] + (c[1] - b[1]) / l2 * r);
    }
    const last = points[points.length - 1];
    return d + ' L ' + last[0] + ' ' + last[1];
  }

  root.H871FlowLayout = { ranks, layout, mainPath, spineLayout, connect, roundedPath, NODE_W };
})(typeof window === 'undefined' ? globalThis : window);

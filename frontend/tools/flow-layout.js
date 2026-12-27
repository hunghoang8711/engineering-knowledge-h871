/* Process Flow automatic layout: one lane per equipment, time order along the
   other axis. One node per lane per step, so nodes can never overlap. */
(function (root) {
  'use strict';
  const NODE_W = 194, LANE_GAP = 76, RANK_GAP = 68, MARGIN = 72;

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
    const positions = {}, bands = [], floors = {};
    if (direction === 'TB') {
      const sizes = Array(count).fill(0);
      records.forEach(r => { const k = rank.get(r.sourceRow); sizes[k] = Math.max(sizes[k], height(r.sourceRow)); });
      const tops = sizes.reduce((list, size, i) => { list.push(i ? list[i - 1] + sizes[i - 1] + RANK_GAP : MARGIN); return list; }, []);
      records.forEach(r => { positions[r.sourceRow] = { x: MARGIN + lanes.indexOf(r.mechanism) * (NODE_W + LANE_GAP), y: tops[rank.get(r.sourceRow)] }; floors[r.sourceRow] = tops[rank.get(r.sourceRow)] + sizes[rank.get(r.sourceRow)]; });
      const end = tops[count - 1] + sizes[count - 1] + 30;
      lanes.forEach((name, i) => bands.push({ name, x: MARGIN + i * (NODE_W + LANE_GAP) - LANE_GAP / 2, y: 8, width: NODE_W + LANE_GAP, height: end }));
    } else {
      const laneSize = lanes.map(name => Math.max(...records.filter(r => r.mechanism === name).map(r => height(r.sourceRow))));
      const tops = laneSize.reduce((list, size, i) => { list.push(i ? list[i - 1] + laneSize[i - 1] + LANE_GAP : MARGIN); return list; }, []);
      records.forEach(r => { positions[r.sourceRow] = { x: MARGIN + rank.get(r.sourceRow) * (NODE_W + RANK_GAP + 20), y: tops[lanes.indexOf(r.mechanism)] }; });
      const end = MARGIN + count * (NODE_W + RANK_GAP + 20);
      lanes.forEach((name, i) => bands.push({ name, x: 8, y: tops[i] - LANE_GAP / 2, width: end, height: laneSize[i] + LANE_GAP }));
    }
    return { positions, bands, floors };
  }

  // Orthogonal connector running only through the gaps between lanes and steps.
  // from/to are node boxes {x, y, width, height}; gate is an optional AND point.
  function route(from, to, direction, offset, gate) {
    const flip = p => direction === 'TB' ? p : { x: p.y, y: p.x };
    const box = b => direction === 'TB' ? b : { x: b.y, y: b.x, width: b.height, height: b.width };
    const a = box(from), b = box(to), g = gate && flip(gate);
    const start = [a.x + a.width / 2, a.y + a.height];
    const end = g ? [g.x, g.y] : [b.x + b.width / 2, b.y];
    // Leave below the tallest node of the step so a sideways run cannot clip it.
    const exitY = (direction === 'TB' && from.floor ? from.floor : a.y + a.height) + 14 + offset;
    const entryY = (g ? g.y : b.y) - 18 - Math.abs(offset);
    let points;
    const sameLane = Math.abs(a.x - b.x) < 2;
    if (entryY - exitY < RANK_GAP && entryY + 18 > a.y + a.height) {
      // Neighbouring steps: a single jog in the gap between them.
      points = [start, [start[0], exitY], [end[0], exitY], end];
    } else {
      // Longer links travel in the gutter beside the target lane.
      const gutter = sameLane ? a.x + a.width + 16 + offset : b.x - 26 + offset;
      points = [start, [start[0], exitY], [gutter, exitY], [gutter, entryY], [end[0], entryY], end];
    }
    return points.map(([x, y]) => flip({ x, y }));
  }

  root.H871FlowLayout = { ranks, layout, route, NODE_W };
})(typeof window === 'undefined' ? globalThis : window);

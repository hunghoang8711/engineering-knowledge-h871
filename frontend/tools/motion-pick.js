/* Snapping on a triangle mesh: which face was clicked, and its centre and direction.
 * A round face (hole, shaft, boss) gives its axis; a flat face its centre and normal.
 * Pure, no DOM. positions: flat xyz array; index: flat triangle list or null. */
(function (root) {
  "use strict";
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const unit = (a) => mul(a, 1 / (len(a) || 1));

  function topology(positions, index) {
    const count = index ? index.length / 3 : positions.length / 9;
    let lo = Infinity, hi = -Infinity;
    for (const v of positions) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const grid = (hi - lo) / 1e6 || 1e-6;
    const ids = new Map(), points = [];
    // Faces from CAD exports do not share vertices, so equal positions are welded.
    const weld = (i) => {
      const p = [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]];
      const key = p.map((v) => Math.round(v / grid)).join(",");
      if (!ids.has(key)) { ids.set(key, points.length); points.push(p); }
      return ids.get(key);
    };
    const tris = [], edges = new Map();
    for (let t = 0; t < count; t++) {
      const v = [0, 1, 2].map((k) => weld(index ? index[3 * t + k] : 3 * t + k));
      const n = cross(sub(points[v[1]], points[v[0]]), sub(points[v[2]], points[v[0]]));
      tris.push({ v, normal: unit(n), area: len(n) / 2 });
      for (let k = 0; k < 3; k++) {
        const a = v[k], b = v[(k + 1) % 3], key = a < b ? a + ":" + b : b + ":" + a;
        if (!edges.has(key)) edges.set(key, []);
        edges.get(key).push(t);
      }
    }
    return { points, tris, edges };
  }

  // Triangles reachable from the seed across edges for which the test passes.
  function region({ tris, edges }, seed, passes) {
    const seen = new Set([seed]), queue = [seed];
    while (queue.length) {
      const t = queue.pop(), v = tris[t].v;
      for (let k = 0; k < 3; k++) {
        const a = v[k], b = v[(k + 1) % 3];
        for (const next of edges.get(a < b ? a + ":" + b : b + ":" + a)) {
          if (!seen.has(next) && passes(tris[next], tris[t])) { seen.add(next); queue.push(next); }
        }
      }
    }
    return [...seen].map((t) => tris[t]);
  }

  // Least-squares circle through 2D points.
  function circle(list) {
    const n = list.length, mx = list.reduce((s, p) => s + p[0], 0) / n, my = list.reduce((s, p) => s + p[1], 0) / n;
    let uu = 0, vv = 0, uv = 0, uuu = 0, vvv = 0, uvv = 0, vuu = 0;
    for (const [x, y] of list) {
      const u = x - mx, v = y - my;
      uu += u * u; vv += v * v; uv += u * v; uuu += u * u * u; vvv += v * v * v; uvv += u * v * v; vuu += v * u * u;
    }
    const det = 2 * (uu * vv - uv * uv);
    if (Math.abs(det) < 1e-12 * (uu * vv || 1)) return null;
    const cu = (vv * (uuu + uvv) - uv * (vvv + vuu)) / det, cv = (uu * (vvv + vuu) - uv * (uuu + uvv)) / det;
    const r = Math.sqrt(cu * cu + cv * cv + (uu + vv) / n);
    const off = Math.sqrt(list.reduce((s, [x, y]) => s + (Math.hypot(x - mx - cu, y - my - cv) - r) ** 2, 0) / n);
    return { x: mx + cu, y: my + cv, r, off };
  }

  function cylinder(topo, faces) {
    // The axis is the direction every normal of the region is perpendicular to.
    const first = faces[0].normal;
    let axis = null, best = 0;
    for (const f of faces) { const c = cross(first, f.normal), l = len(c); if (l > best) { best = l; axis = mul(c, 1 / l); } }
    if (best < 0.3 || faces.some((f) => Math.abs(dot(f.normal, axis)) > 0.05)) return null;
    const used = [...new Set(faces.flatMap((f) => f.v))].map((i) => topo.points[i]);
    const u = unit(cross(axis, Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(axis, u);
    const fit = used.length >= 5 && circle(used.map((p) => [dot(p, u), dot(p, v)]));
    if (!fit || fit.off > fit.r * 0.02) return null;
    const along = used.map((p) => dot(p, axis)), middle = (Math.min(...along) + Math.max(...along)) / 2;
    return { type: "cylinder", center: add(add(mul(u, fit.x), mul(v, fit.y)), mul(axis, middle)), axis, radius: fit.r };
  }

  const edgeKey = (a, b) => (a < b ? a + ":" + b : b + ":" + a);
  // Edges around a set of triangles: those with only one of their two sides inside it.
  function boundary(faces) {
    const count = new Map();
    faces.forEach((f) => { for (let k = 0; k < 3; k++) { const a = f.v[k], b = f.v[(k + 1) % 3], key = edgeKey(a, b); count.set(key, count.has(key) ? null : [a, b]); } });
    return [...count.values()].filter(Boolean);
  }
  // A flat face is round when its outline is one or two circles around the centre (disc or ring).
  function isRound(points, edges, center) {
    const d = [...new Set(edges.flat())].map((i) => len(sub(points[i], center)));
    if (d.length < 8) return false;
    const lo = Math.min(...d), hi = Math.max(...d);
    return d.every((v) => Math.abs(v - lo) < hi * 0.01 || Math.abs(v - hi) < hi * 0.01);
  }

  function faceOf(topo, triangle) {
    if (!topo.tris[triangle]) return null;
    const corners = (faces) => faces.map((f) => f.v.map((i) => topo.points[i]));
    const smooth = region(topo, triangle, (next, from) => dot(next.normal, from.normal) > Math.cos(Math.PI / 6));
    const round = cylinder(topo, smooth);
    if (round) return { ...round, round: true, triangles: corners(smooth), outline: boundary(smooth) };
    const seed = topo.tris[triangle].normal;
    const flat = region(topo, triangle, (next) => dot(next.normal, seed) > 0.9995);
    let area = 0, sum = [0, 0, 0];
    for (const f of flat) {
      area += f.area;
      sum = add(sum, mul(f.v.reduce((s, i) => add(s, topo.points[i]), [0, 0, 0]), f.area / 3));
    }
    const center = mul(sum, 1 / (area || 1)), outline = boundary(flat);
    return { type: "plane", center, axis: seed, round: isRound(topo.points, outline, center), triangles: corners(flat), outline };
  }
  const faceAt = (positions, index, triangle) => faceOf(topology(positions, index), triangle);

  const toSegment = (p, a, b) => {
    const d = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), d) / (dot(d, d) || 1)));
    return len(sub(p, add(a, mul(d, t))));
  };
  function circleThrough(points) {
    if (points.length < 5) return null;
    const o = points[0];
    let normal = null, best = 0;
    for (let i = 1; i < points.length; i++) for (let j = i + 1; j < points.length; j += Math.max(1, points.length >> 4)) {
      const c = cross(sub(points[i], o), sub(points[j], o));
      if (len(c) > best) { best = len(c); normal = unit(c); }
    }
    if (!normal) return null;
    const u = unit(sub(points[1], o)), v = cross(normal, u);
    const fit = circle(points.map((p) => [dot(sub(p, o), u), dot(sub(p, o), v)]));
    if (!fit || fit.off > fit.r * 0.015 || points.some((p) => Math.abs(dot(sub(p, o), normal)) > fit.r * 0.015)) return null;
    return { type: "circle", center: add(o, add(mul(u, fit.x), mul(v, fit.y))), axis: normal, radius: fit.r };
  }
  const collinear = (points) => {
    const d = unit(sub(points[points.length - 1], points[0]));
    return points.every((p) => len(cross(sub(p, points[0]), d)) < len(sub(points[points.length - 1], points[0])) * 0.005);
  };
  // The edge of the face nearest to the point (within reach): a straight line or a circle.
  function edgeAt(topo, face, point, reach) {
    const { points } = topo;
    let seed = null, nearest = reach;
    for (const e of face.outline) { const d = toSegment(point, points[e[0]], points[e[1]]); if (d <= nearest) { nearest = d; seed = e; } }
    if (!seed) return null;
    const at = new Map();
    face.outline.forEach((e) => e.forEach((i) => { if (!at.has(i)) at.set(i, []); at.get(i).push(e); }));
    const used = new Set([seed]);
    // Follow the outline while it continues without a corner.
    const walk = (limit) => {
      const chain = [seed[0], seed[1]], taken = new Set([seed]);
      for (const front of [false, true]) {
        for (;;) {
          const end = front ? chain[0] : chain[chain.length - 1], before = front ? chain[1] : chain[chain.length - 2];
          const heading = unit(sub(points[end], points[before]));
          const next = at.get(end).filter((e) => !taken.has(e)).map((e) => ({ e, to: e[0] === end ? e[1] : e[0] }))
            .map((x) => ({ ...x, turn: dot(heading, unit(sub(points[x.to], points[end]))) })).sort((a, b) => b.turn - a.turn)[0];
          if (!next || next.turn < limit || chain.includes(next.to)) break;
          taken.add(next.e);
          if (front) chain.unshift(next.to); else chain.push(next.to);
        }
      }
      return chain.map((i) => points[i]);
    };
    const smooth = walk(Math.cos(Math.PI / 6));
    const round = !collinear(smooth) && circleThrough(smooth);
    if (round) return { ...round, points: smooth };
    const run = collinear(smooth) ? smooth : walk(0.9998);
    const from = run[0], to = run[run.length - 1];
    return { type: "line", center: mul(add(from, to), 0.5), axis: unit(sub(to, from)), points: run };
  }

  const api = { faceAt, faceOf, edgeAt, topology };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.H871Pick = api;
})(typeof window !== "undefined" ? window : globalThis);

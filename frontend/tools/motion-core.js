/* Motion Simulator: Time Chart operations drive 3D parts. Pure, no DOM.
 * A link is { node, type: "move" | "rotate" | "none", axis: "x" | "y" | "z", value } with value in mm or degrees,
 * relative to where the previous operation left the part. Times are seconds. */
(function (root) {
  "use strict";
  const AXES = ["x", "y", "z"];
  const num = (v) => {
    if (typeof v === "number") return Number.isFinite(v) ? v : null;
    const n = Number.parseFloat(String(v ?? "").trim().replace(",", "."));
    return Number.isFinite(n) ? n : null;
  };
  const ease = (x) => x * x * (3 - 2 * x);

  // Keys survive row moves: mechanism + operation + how many times that pair appeared before.
  function withKeys(rows) {
    const seen = new Map(), out = [];
    rows.forEach((r, i) => {
      const start = num(r.start);
      let duration = num(r.duration);
      const end = num(r.end);
      if (duration === null && start !== null && end !== null) duration = end - start;
      if (start === null || duration === null || duration < 0) return;
      const mechanism = String(r.mechanism ?? "").trim() || "Unassigned";
      const operation = String(r.operation ?? "").trim() || "Operation " + (i + 1);
      const base = mechanism + "|" + operation, n = seen.get(base) || 0;
      seen.set(base, n + 1);
      out.push({ key: base + "|" + n, mechanism, operation, start, duration, end: start + duration });
    });
    return out;
  }

  const column = (letters) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

  // Saved chart_data: prefer the worksheet with the user's mapped ranges, else the legacy rows.
  function recordsFromChart(data) {
    const snap = data?.univerSnapshot, ranges = data?.dataRangeConfig;
    if (snap && ranges?.start) {
      const sheet = snap.sheets?.[snap.sheetOrder?.[0] || Object.keys(snap.sheets || {})[0]];
      const parse = (text) => {
        const m = String(text || "").replace(/\$/g, "").toUpperCase().match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/);
        return m ? { col: column(m[1]), first: m[2] - 1, length: m[4] - m[2] + 1 } : null;
      };
      const map = {};
      ["cluster", "operation", "start", "duration", "end"].forEach((k) => { map[k] = parse(ranges[k]); });
      if (map.start) {
        const count = Math.max(...Object.values(map).filter(Boolean).map((r) => r.length));
        const at = (r, i) => (r && i < r.length ? sheet?.cellData?.[r.first + i]?.[r.col]?.v ?? null : null);
        return withKeys(Array.from({ length: count }, (_, i) => ({
          mechanism: at(map.cluster, i), operation: at(map.operation, i),
          start: at(map.start, i), duration: at(map.duration, i), end: at(map.end, i)
        })));
      }
    }
    return withKeys((data?.rows || []).map((r) => ({ mechanism: r.cluster, operation: r.activity, start: r.start, duration: r.duration, end: r.end })));
  }

  // Rows copied from Excel: Mechanism, Operation, Start, Duration (tab or ; separated).
  function recordsFromText(text) {
    return withKeys(String(text || "").split(/\r?\n/).map((line) => {
      const c = line.split(/\t|;/);
      return { mechanism: c[0], operation: c[1], start: c[2], duration: c[3] };
    }));
  }

  const cycleTime = (records) => records.reduce((m, r) => Math.max(m, r.end), 0);
  const moving = (link) => link && link.node && (link.type === "move" || link.type === "rotate") && AXES.includes(link.axis);

  // Offset of every linked part at time t: { node: { move: [x, y, z] mm, turn: [x, y, z] deg } }.
  function poseAt(records, links, t) {
    const pose = {};
    records.forEach((r) => {
      const link = links[r.key];
      if (!moving(link)) return;
      const p = pose[link.node] || (pose[link.node] = { move: [0, 0, 0], turn: [0, 0, 0] });
      const x = r.duration > 0 ? Math.min(1, Math.max(0, (t - r.start) / r.duration)) : t >= r.start ? 1 : 0;
      (link.type === "move" ? p.move : p.turn)[AXES.indexOf(link.axis)] += (num(link.value) || 0) * ease(x);
    });
    return pose;
  }

  function checks(records, links, nodes) {
    const out = [], name = (r) => r.mechanism + " · " + r.operation;
    const open = records.filter((r) => !links[r.key]?.node && links[r.key]?.type !== "none");
    if (open.length) out.push({ level: "warn", text: open.length + " công đoạn chưa gắn cụm: " + open.slice(0, 5).map(name).join("; ") + (open.length > 5 ? "…" : "") });
    const byNode = new Map();
    records.forEach((r) => {
      const link = links[r.key];
      if (!link?.node || link.type === "none") return;
      if (nodes && !nodes.has(link.node)) { out.push({ level: "error", text: "Không tìm thấy cụm trong file 3D cho công đoạn " + name(r) }); return; }
      if (!num(link.value)) out.push({ level: "warn", text: "Chưa nhập hành trình hoặc góc: " + name(r) });
      if (!byNode.has(link.node)) byNode.set(link.node, []);
      byNode.get(link.node).push({ r, link });
    });
    byNode.forEach((list, node) => {
      const label = node.split("/").pop();
      list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
        const same = a.link.type === b.link.type && a.link.axis === b.link.axis;
        if (same && Math.min(a.r.end, b.r.end) - Math.max(a.r.start, b.r.start) > 1e-6)
          out.push({ level: "error", text: "Cụm " + label + " bị hai công đoạn cùng điều khiển một lúc: " + name(a.r) + " / " + name(b.r) });
      }));
      ["move", "rotate"].forEach((type) => AXES.forEach((axis) => {
        const sum = list.filter((x) => x.link.type === type && x.link.axis === axis).reduce((s, x) => s + (num(x.link.value) || 0), 0);
        const rest = type === "rotate" ? Math.abs(sum % 360) : Math.abs(sum);
        if (rest > 1e-6 && !(type === "rotate" && Math.abs(rest - 360) < 1e-6))
          out.push({ level: "warn", text: "Cụm " + label + " không về vị trí đầu sau một chu kỳ (lệch " + Number(sum.toFixed(3)) + (type === "move" ? " mm" : "°") + " theo " + axis.toUpperCase() + ")" });
      }));
    });
    return out;
  }

  // Parts ordered so that a carrier is placed before what it carries. carriedBy: { child: parent }.
  function carryChain(node, carriedBy, moved) {
    const chain = [], seen = new Set([node]);
    let cur = node;
    for (;;) {
      // Explicit carrier first, otherwise the nearest moving ancestor in the CAD tree.
      let next = carriedBy[cur];
      if (!next) {
        const parts = cur.split("/");
        while (parts.length > 1 && !next) { parts.pop(); if (moved.has(parts.join("/"))) next = parts.join("/"); }
      }
      if (!next || seen.has(next)) return chain;
      seen.add(next);
      chain.unshift(next);
      cur = next;
    }
  }

  // The model is turned +90° about a world axis: keep every link and pivot moving the same way on the model.
  function turnVector(v, about) {
    const [x, y, z] = v;
    return about === "x" ? [x, -z, y] : about === "y" ? [z, y, -x] : [-y, x, z];
  }
  function turnSetup(links, pivots, about) {
    const nextLinks = {}, nextPivots = {};
    Object.entries(links).forEach(([key, link]) => {
      const i = AXES.indexOf(link.axis);
      if (i < 0) { nextLinks[key] = link; return; }
      const v = [0, 0, 0];
      v[i] = 1;
      const turned = turnVector(v, about), j = turned.findIndex((n) => n !== 0);
      nextLinks[key] = { ...link, axis: AXES[j], value: (num(link.value) || 0) * turned[j] };
    });
    Object.entries(pivots).forEach(([node, v]) => { nextPivots[node] = turnVector(v, about).map((n) => n || 0); });
    return { links: nextLinks, pivots: nextPivots };
  }

  const api = { turnSetup, recordsFromChart, recordsFromText, withKeys, cycleTime, poseAt, checks, carryChain };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.H871Motion = api;
})(typeof window !== "undefined" ? window : globalThis);

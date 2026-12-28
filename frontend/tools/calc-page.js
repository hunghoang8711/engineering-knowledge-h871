/* Data-driven form, "?" explanations, results, checks and charts for calculators.
 * A page script sets window.H871_CALC = { id, tools: { key: {groups, calc, tiles, compute, note, tips} } } before this file. */
(() => {
  "use strict";
  const CFG = window.H871_CALC, TOOLS = CFG.tools;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const n = (v, d) => typeof v === "string" ? v : !Number.isFinite(v) ? "∞" : v.toLocaleString("en-US", { maximumFractionDigits: d != null ? d : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2 });
  const STORE = "h871:" + CFG.id + ":";
  const form = $("bs-form");
  const keys = Object.keys(TOOLS);
  let tool = keys[0], open = null, cursors = [];
  const T = () => TOOLS[tool];
  const fields = () => T().groups.flatMap((g) => g[1]);
  const fieldOf = (id) => $(T().calc[id] ? "c-" + id : id)?.closest(".bs-field");
  const helpButton = (id, label) => { const b = el("button", "bs-help", "?"); b.type = "button"; b.dataset.explain = id; b.setAttribute("aria-label", "Giải thích: " + label); b.setAttribute("aria-expanded", "false"); return b; };
  const options = (f) => typeof f.options === "function" ? f.options((k) => $(k)?.value) : f.options;

  function build() {
    open = null;
    form.replaceChildren(...T().groups.map(([title, inputs, calcs, closed]) => {
      const g = el("details", "bs-group"); g.open = !closed; g.append(el("summary", "", title));
      inputs.forEach((f) => {
        const row = el("div", "bs-field" + (f.options ? " wide" : "")), name = el("span"), lab = el("label", "", f.label + " ");
        lab.htmlFor = f.k; name.append(lab); if (f.hint) name.append(helpButton(f.k, f.label));
        let input;
        if (f.options) { input = el("select"); input.id = f.k; row.append(name, input); g.append(row); (Array.isArray(f.options) ? f.options : []).forEach(([v, t]) => input.add(new Option(t, v))); }
        else { input = el("input"); input.type = "number"; input.step = "any"; input.min = f.min; if (f.max != null) input.max = f.max; input.id = f.k; row.append(name, input, el("span", "bs-unit", f.unit)); g.append(row); }
        input.value = f.def;
      });
      (calcs || []).forEach((id) => {
        const c = T().calc[id], row = el("div", "bs-field bs-locked"), name = el("span");
        name.append(el("span", "", c.label + " "), helpButton(id, c.label));
        const o = el("output", "bs-calc", "—"); o.id = "c-" + id;
        row.append(name, o, el("span", "bs-unit", c.unit)); g.append(row);
      });
      return g;
    }));
    fields().forEach(refreshOptions);
  }
  function refreshOptions(f) {
    if (typeof f.options !== "function") return;
    const s = $(f.k), keep = s.value || f.def, list = options(f);
    s.replaceChildren(...list.map(([v, t]) => new Option(t, v)));
    s.value = list.some(([v]) => String(v) === String(keep)) ? keep : f.def;
  }

  const serialize = () => new URLSearchParams([...(keys.length > 1 ? [["tool", tool]] : []), ...fields().map((f) => [f.k, $(f.k).value])]).toString();
  function restore(query) {
    const q = new URLSearchParams(query);
    fields().forEach((f) => { if (q.has(f.k)) { $(f.k).value = q.get(f.k); if (typeof f.options === "function") { refreshOptions(f); $(f.k).value = q.get(f.k); } } });
    fields().forEach(refreshOptions);
    // Saved before the auto factor existed: a value the user had changed stays manual.
    if ($("sfMode") && q.has("sf") && !q.has("sfMode") && Number(q.get("sf")) !== 1.5) $("sfMode").value = "manual";
  }
  function read() {
    const p = {}, bad = [];
    fields().forEach((f) => {
      const raw = $(f.k).value.trim();
      if (f.options) { p[f.k] = raw; return; }
      const v = Number(raw);
      if (raw === "" || !Number.isFinite(v) || v < f.min || (f.max != null && v > f.max)) bad.push(f.label);
      p[f.k] = v;
    });
    return { p, bad };
  }

  const NS = "http://www.w3.org/2000/svg";
  const svgEl = (tag, attrs, text) => { const x = document.createElementNS(NS, tag); for (const k in attrs) x.setAttribute(k, attrs[k]); if (text != null) x.textContent = text; return x; };
  function chart(host, title, pts, cycle, color) {
    const W = Math.max(320, host.clientWidth || 700), H = 150, L = 46, R = 8, Tp = 22, B = 20;
    let lo = Math.min(0, ...pts.map((q) => q[1])), hi = Math.max(0, ...pts.map((q) => q[1])); if (hi === lo) hi = lo + 1;
    const X = (t) => L + t / cycle * (W - L - R), Y = (v) => Tp + (hi - v) / (hi - lo) * (H - Tp - B);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": title });
    svg.append(svgEl("text", { x: 0, y: 11 }, title));
    [...new Set([lo, 0, hi])].forEach((v) => {
      svg.append(svgEl("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: v === 0 ? "#475569" : "#1e2a3d" }));
      svg.append(svgEl("text", { x: L - 6, y: Y(v) + 4, "text-anchor": "end" }, n(v)));
    });
    svg.append(svgEl("polyline", { points: pts.map((q) => X(q[0]) + "," + Y(q[1])).join(" "), fill: "none", stroke: color, "stroke-width": 2 }));
    svg.append(svgEl("text", { x: W - R, y: H - 4, "text-anchor": "end" }, n(cycle, 2) + " s"));
    const cur = svgEl("line", { y1: Tp, y2: H - B, stroke: "#fbbf24", "stroke-width": 1.5 }); svg.append(cur);
    host.replaceChildren(svg); cursors.push((t) => { cur.setAttribute("x1", X(t)); cur.setAttribute("x2", X(t)); });
  }
  const row = (cells, cls) => { const tr = el("tr"); cells.forEach((c, i) => tr.append(el("td", cls && i === cells.length - 1 ? cls : "", c))); return tr; };

  // Input-column rows behind each check; ids missing from the current tool are ignored.
  const MARK = {
    speed: ["c-nMotor", "c-n1", "nRated", "ratio", "v", "n2"], trun: ["c-Trun", "c-tRated", "motor"], trms: ["c-Trms", "c-tRated", "motor"],
    tpeak: ["c-Tpeak", "kMax", "ta", "motor"], inertia: ["c-jr", "jRatioMax", "jMotor", "motor"],
    belt: ["c-Td", "c-Tmax", "c-allow", "width", "ply", "c-wsel", "type"], mesh: ["c-mesh", "C", "z1"], center: ["c-center", "C"]
  };
  // The belt tools check the smaller pulley: mark whichever input holds that tooth count.
  const markIds = (c) => c.key === "zmin" ? ["z1", "z2"].filter((id) => Number($(id)?.value) === c.value) : MARK[c.key] || [];
  function render() {
    fields().forEach(refreshOptions);
    const { p, bad } = read(), err = $("bs-error");
    err.hidden = !bad.length; $("bs-results").hidden = !!bad.length;
    if (bad.length) { err.textContent = "Kiểm tra lại giá trị: " + bad.join("; "); window.h871CALC = null; window.H871Mark([], null); return; }
    // compute() may resolve Auto selections; it returns the values it really used.
    const out = T().compute(p), r = out.r, state = { p: out.p, r };
    Object.entries(out.set || {}).forEach(([k, v]) => { if ($(k)) $(k).value = v; });
    (out.lock || []).forEach(([k, locked]) => { if ($(k)) $(k).readOnly = locked; });
    window.h871CALC = { tool, p: out.p, r };
    form.querySelectorAll(".sf-why").forEach((x) => x.remove());
    Object.entries(out.why || {}).forEach(([k, t]) => $(k)?.closest(".bs-field").after(el("p", "bs-legend sf-why", t)));
    Object.entries(T().calc).forEach(([id, c]) => { const o = $("c-" + id); if (o) o.textContent = n(c.v(state)); });
    const fails = r.checks.filter((c) => !c.ok);
    window.H871Mark(fails, markIds);
    const verdict = $("bs-verdict"); verdict.classList.toggle("ng", !!fails.length);
    verdict.replaceChildren(el("strong", "", fails.length ? "KHÔNG ĐẠT – " + fails.length + " hạng mục" : "ĐẠT – tất cả " + r.checks.length + " điều kiện"));
    const ul = el("ul");
    fails.forEach((c) => ul.append(el("li", "", c.label + ": " + c.hint)));
    (r.warnings || []).forEach((w) => ul.append(el("li", "", "Lưu ý: " + w)));
    if (ul.children.length) verdict.append(ul);
    $("bs-tiles").replaceChildren(...T().tiles.map((id) => {
      const c = T().calc[id], t = el("div", "bs-tile"), name = el("span", "", c.label + " ");
      name.append(helpButton(id, c.label)); t.append(name, el("strong", "", n(c.v(state))), el("small", "", c.unit)); return t;
    }));
    $("bs-checks").replaceChildren(...r.checks.map((c) => row([c.label, n(c.value) + " " + c.unit, (c.min ? "≥ " : "≤ ") + n(c.limit) + " " + c.unit, c.ok ? "Đạt" : "Không đạt"], c.ok ? "bs-ok" : "bs-ng")));
    $("bs-phases").replaceChildren(...r.phases.map((q) => row([q.name, n(q.t, 3), n(q.F), n(q.T, 3)])));
    let t = 0; const vp = [], tp = [];
    r.phases.forEach((q) => { vp.push([t, q.v0]); tp.push([t, q.T]); t += q.t; vp.push([t, q.v1]); tp.push([t, q.T]); });
    cursors = [];
    chart($("bs-chart-v"), T().speedLabel, vp, r.cycle, "#22d3ee");
    chart($("bs-chart-t"), "Motor torque (moment motor, N·m)", tp, r.cycle, "#a78bfa");
    $("pn-note").textContent = T().note;
    $("bs-tips").replaceChildren(...T().tips.map(([h, items]) => { const d = el("div"); d.append(el("strong", "", h)); const u = el("ul"); items.forEach((x) => u.append(el("li", "", x))); d.append(u); return d; }));
    if (open && T().calc[open]) { const box = fieldOf(open)?.querySelector(".bs-explain"); if (box) fill(box, open); }
    window.dispatchEvent(new CustomEvent("h871:calc"));
    try { localStorage.setItem(STORE + tool, serialize()); localStorage.setItem(STORE + "tool", tool); } catch (e) {}
  }
  window.h871Cursor = (t) => cursors.forEach((c) => c(t));

  function close() {
    document.querySelectorAll(".bs-explain").forEach((x) => x.remove());
    document.querySelectorAll(".bs-hl,.bs-hl-soft,.bs-hl-target").forEach((x) => x.classList.remove("bs-hl", "bs-hl-soft", "bs-hl-target"));
    document.querySelectorAll(".bs-help[aria-expanded=true]").forEach((x) => x.setAttribute("aria-expanded", "false"));
    open = null;
  }
  function fill(box, id) {
    box.replaceChildren();
    const c = T().calc[id];
    if (c) {
      box.append(el("div", "", "= " + c.f));
      if (window.h871CALC && c.s) box.append(el("code", "", c.s(window.h871CALC, n)));
      box.append(el("small", "", "Ô tô vàng đậm: dùng trực tiếp. Viền vàng nhạt: thông số gốc của giá trị trung gian."));
      return;
    }
    const [text, chips] = fields().find((f) => f.k === id).hint;
    box.append(el("div", "", "Gợi ý: " + text));
    const bar = el("div", "bs-chips");
    (chips || []).forEach((v) => {
      const b = el("button", "", String(v)); b.type = "button";
      b.addEventListener("click", () => { if (id === "sf" && $("sfMode")) $("sfMode").value = "manual"; $(id).value = v; $(id).dispatchEvent(new Event("input", { bubbles: true })); });
      bar.append(b);
    });
    box.append(bar);
  }
  function leaves(id, set) { const calc = T().calc; calc[id].deps.forEach((d) => (calc[d] ? leaves(d, set) : set.add(d))); return set; }
  function show(id, scroll) {
    const same = open === id; close(); if (same && !scroll) return;
    const r = fieldOf(id);
    if (!r) return;
    open = id;
    const box = el("div", "bs-explain"); fill(box, id); r.append(box);
    r.querySelector(".bs-help").setAttribute("aria-expanded", "true");
    const calc = T().calc, reveal = (x) => { const d = x?.closest("details"); if (d) d.open = true; };
    reveal(r);
    if (calc[id]) {
      r.classList.add("bs-hl-target");
      const direct = new Set(calc[id].deps);
      direct.forEach((d) => { fieldOf(d)?.classList.add("bs-hl"); reveal(fieldOf(d)); });
      leaves(id, new Set()).forEach((d) => { if (!direct.has(d)) fieldOf(d)?.classList.add("bs-hl-soft"); });
    }
    if (scroll) r.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function switchTool(next, query) {
    tool = TOOLS[next] ? next : keys[0];
    document.querySelectorAll("[data-tool]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tool === tool)));
    build();
    let saved = query;
    if (saved && [...new URLSearchParams(saved).keys()].every((k) => k === "tool")) saved = "";
    if (!saved) { try { saved = localStorage.getItem(STORE + tool) || ""; } catch (e) { saved = ""; } }
    restore(saved);
    render();
  }

  document.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-tool]");
    if (tab) { history.replaceState(null, "", location.pathname); switchTool(tab.dataset.tool); return; }
    const b = e.target.closest("[data-explain]");
    if (b) { e.preventDefault(); show(b.dataset.explain, !!b.closest("#bs-tiles")); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  form.addEventListener("input", (e) => { T().onInput?.(e.target.id, $); render(); });
  $("bs-reset").addEventListener("click", () => { close(); fields().forEach((f) => { $(f.k).value = f.def; refreshOptions(f); $(f.k).value = f.def; }); history.replaceState(null, "", location.pathname); render(); });
  $("bs-share").addEventListener("click", async (e) => {
    const url = location.origin + location.pathname + "#" + serialize(), b = e.currentTarget;
    try { await navigator.clipboard.writeText(url); b.textContent = "Đã sao chép"; } catch (err) { location.hash = serialize(); b.textContent = "Link ở thanh địa chỉ"; }
    setTimeout(() => (b.textContent = "Copy link (sao chép)"), 2000);
  });
  let resizeTimer; window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 200); });

  // Saved project sheets (tools/calc-sheets.js): switchTool rebuilds the fields, so a sheet starts from the defaults.
  const fromSheet = (q) => { const next = new URLSearchParams(q).get("tool") || tool; try { localStorage.removeItem(STORE + next); } catch (e) {} switchTool(next, q); };
  window.h871Sheet = { kind: CFG.id, tool: () => (Object.keys(TOOLS).length > 1 ? tool : ""), serialize, load: fromSheet };
  window.h871SheetBlocked = () => !window.h871CALC;
  const hash = location.hash.slice(1);
  let first = new URLSearchParams(hash).get("tool");
  if (!first) { try { first = localStorage.getItem(STORE + "tool"); } catch (e) {} }
  switchTool(first, hash);
})();

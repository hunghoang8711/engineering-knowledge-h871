/* Form, results and charts for the ball screw calculator. */
(() => {
  "use strict";
  const BS = window.H871BallScrew;
  const $ = (id) => document.getElementById(id);
  // [key, label, unit, default, min, max, sliderMax]
  const GROUPS = [
    ["Tải trọng & lắp đặt", true, [
      ["mTool", "Khối lượng bàn trượt + tool", "kg", 15, 0], ["mWork", "Khối lượng sản phẩm", "kg", 35, 0],
      ["angle", "Góc nghiêng trục (0 ngang, 90 đứng)", "°", 0, -90, 90, 90],
      ["mu", "Hệ số ma sát dẫn hướng μ", "", 0.01, 0], ["fGuide", "Lực cản ray + phớt", "N", 20, 0],
      ["fExt", "Lực công tác khi đi tới", "N", 0, -1e6]]],
    ["Chuyển động", true, [
      ["stroke", "Hành trình", "mm", 600, 1, 1e5], ["vmax", "Vận tốc lớn nhất", "mm/s", 300, 1, 5000, 1000],
      ["ta", "Thời gian tăng tốc", "s", 0.2, 0.01, 60, 1], ["td", "Thời gian giảm tốc", "s", 0.2, 0.01, 60, 1],
      ["dwell", "Thời gian dừng mỗi đầu", "s", 0.5, 0, 3600]]],
    ["Vít me bi", true, [
      ["lead", "Bước vít (lead)", "mm", 10, 1, 200], ["dia", "Đường kính danh nghĩa", "mm", 25, 4, 200],
      ["root", "Đường kính chân ren d1", "mm", 21.9, 3, 200], ["pcd", "Đường kính tâm bi (PCD)", "mm", 25.75, 4, 220],
      ["screwLength", "Chiều dài tổng trục vít", "mm", 900, 10, 1e5], ["lb", "Khoảng cách gối / chiều dài không đỡ", "mm", 800, 10, 1e5],
      ["ca", "Tải động Ca", "N", 16000, 1], ["c0a", "Tải tĩnh C0a", "N", 33000, 1],
      ["preload", "Lực preload", "N", 800, 0], ["eta", "Hiệu suất vít me η", "", 0.9, 0.1, 1],
      ["tBearing", "Moment cản ổ đỡ + phớt", "N·m", 0.1, 0]]],
    ["Motor & truyền động", true, [
      ["ratio", "Tỉ số giảm tốc i (motor/vít)", "", 1, 0.1, 100], ["etaGear", "Hiệu suất hộp số / đai", "", 0.95, 0.1, 1],
      ["jCoupling", "Quán tính khớp nối / puly", "kg·cm²", 0.1, 0], ["jMotor", "Quán tính rotor J_M", "kg·cm²", 1.26, 0.001],
      ["nRated", "Tốc độ định mức", "rpm", 3000, 1], ["tRated", "Moment định mức", "N·m", 2.39, 0.001],
      ["tMax", "Moment cực đại", "N·m", 7.16, 0.001]]],
    ["Tiêu chuẩn đánh giá", false, [
      ["sf", "Hệ số an toàn moment", "", 1.2, 1], ["jRatioMax", "Tỉ số quán tính cho phép", "lần", 10, 1],
      ["fw", "Hệ số tải f_w (êm 1.0–1.2, rung 1.5–3)", "", 1.2, 1], ["fsMin", "Hệ số an toàn tĩnh tối thiểu", "", 2, 1],
      ["dnMax", "Giới hạn DN của nut", "", 70000, 1000], ["lifeReq", "Tuổi thọ yêu cầu", "h", 20000, 1]]]
  ];
  const FIELDS = GROUPS.flatMap((g) => g[2]);
  // Example values only; every maker differs.
  const SCREWS = { "1605": [16, 5, 13.2, 16.5, 8000, 15000], "1610": [16, 10, 13.2, 16.75, 7000, 13000], "2005": [20, 5, 17.2, 20.5, 10000, 22000], "2010": [20, 10, 17, 20.75, 10500, 21000], "2510": [25, 10, 21.9, 25.75, 16000, 33000], "3210": [32, 10, 27.3, 33.25, 30000, 65000], "4010": [40, 10, 35.3, 41.25, 35000, 90000] };
  // Typical low/medium inertia AC servo classes: [J kg·cm², rated N·m, max N·m, rpm]
  const MOTORS = { "100 W": [0.045, 0.32, 0.95, 3000], "200 W": [0.22, 0.64, 1.91, 3000], "400 W": [0.37, 1.27, 3.82, 3000], "750 W": [1.26, 2.39, 7.16, 3000], "1 kW": [2.0, 3.18, 9.55, 3000], "1.5 kW": [2.9, 4.77, 14.3, 3000], "2 kW": [3.8, 6.37, 19.1, 3000] };

  const form = $("bs-form");
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  function selectRow(id, label, options, value) {
    const row = el("label", "bs-field wide", label), s = el("select"); s.id = id;
    options.forEach(([v, t]) => s.add(new Option(t, v))); s.value = value; row.append(s); return row;
  }
  GROUPS.forEach(([title, open, fields]) => {
    const g = el("details", "bs-group"); g.open = open; g.append(el("summary", "", title));
    if (title === "Vít me bi") {
      g.append(selectRow("screwPreset", "Chọn nhanh cỡ vít (số liệu ví dụ, thay bằng catalog)", [["", "Tự nhập"], ...Object.keys(SCREWS).map((k) => [k, k + " (Ø" + SCREWS[k][0] + ", lead " + SCREWS[k][1] + ")"])], ""));
      g.append(selectRow("mount", "Kiểu lắp gối đỡ", Object.entries(BS.MOUNTS).map(([k, m]) => [k, m.label]), "fixed-supported"));
    }
    if (title === "Motor & truyền động") g.append(selectRow("motorPreset", "Chọn nhanh servo (giá trị điển hình)", [["", "Tự nhập"], ...Object.keys(MOTORS).map((k) => [k, k])], "750 W"));
    fields.forEach(([key, label, unit, def, min, max, slider]) => {
      const row = el("label", "bs-field"), input = el("input");
      input.type = "number"; input.id = key; input.step = "any"; input.value = def; input.min = min; if (max != null) input.max = max;
      row.append(el("span", "", label), input, el("span", "bs-unit", unit));
      if (slider) {
        const r = el("input"); r.type = "range"; r.min = min; r.max = slider; r.step = key === "ta" || key === "td" ? 0.01 : 1; r.value = def; r.dataset.for = key;
        r.setAttribute("aria-label", label); row.append(r);
      }
      g.append(row);
    });
    form.append(g);
  });

  function setValue(key, v) {
    const input = $(key); if (!input) return; input.value = v;
    const r = form.querySelector('[data-for="' + key + '"]'); if (r) r.value = v;
  }
  const KEYS = () => [...FIELDS.map((f) => f[0]), "mount"];
  const STORE = "h871:ballscrew";
  function restore() {
    let saved = location.hash.slice(1);
    if (!saved) { try { saved = localStorage.getItem(STORE) || ""; } catch (e) {} }
    const q = new URLSearchParams(saved);
    KEYS().forEach((k) => { if (q.has(k)) setValue(k, q.get(k)); });
    if (saved) $("motorPreset").value = "";
  }
  const serialize = () => new URLSearchParams(KEYS().map((k) => [k, $(k).value])).toString();

  function read() {
    const p = { mount: $("mount").value }, bad = [];
    FIELDS.forEach(([key, label, , , min, max]) => {
      const raw = $(key).value.trim(), v = Number(raw);
      if (raw === "" || !Number.isFinite(v) || v < min || (max != null && v > max)) bad.push(label);
      p[key] = v;
    });
    p.jMotor *= 1e-4; p.jCoupling *= 1e-4; // kg·cm² -> kg·m²
    if (!bad.length && p.root >= p.pcd) bad.push("Đường kính chân ren phải nhỏ hơn PCD");
    return { p, bad };
  }

  const fmt = (v, d) => !Number.isFinite(v) ? "∞" : v.toLocaleString("en-US", { maximumFractionDigits: d != null ? d : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2 });
  const row = (cells, cls) => { const tr = el("tr"); cells.forEach((c, i) => tr.append(el("td", cls && i === cells.length - 1 ? cls : "", c))); return tr; };

  const NS = "http://www.w3.org/2000/svg";
  const svgEl = (tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; return n; };
  const cursors = [];
  function chart(host, title, pts, cycle, color) {
    const W = Math.max(320, host.clientWidth || 700), H = 150, L = 46, R = 8, T = 22, B = 20;
    let lo = Math.min(0, ...pts.map((q) => q[1])), hi = Math.max(0, ...pts.map((q) => q[1])); if (hi === lo) hi = lo + 1;
    const X = (t) => L + t / cycle * (W - L - R), Y = (v) => T + (hi - v) / (hi - lo) * (H - T - B);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": title });
    svg.append(svgEl("text", { x: 0, y: 11 }, title));
    [...new Set([lo, 0, hi])].forEach((v) => {
      svg.append(svgEl("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: v === 0 ? "#475569" : "#1e2a3d" }));
      svg.append(svgEl("text", { x: L - 6, y: Y(v) + 4, "text-anchor": "end" }, fmt(v)));
    });
    svg.append(svgEl("polyline", { points: pts.map((q) => X(q[0]) + "," + Y(q[1])).join(" "), fill: "none", stroke: color, "stroke-width": 2 }));
    svg.append(svgEl("text", { x: W - R, y: H - 4, "text-anchor": "end" }, fmt(cycle, 2) + " s"));
    svg.append(svgEl("text", { x: L, y: H - 4 }, "0"));
    const cur = svgEl("line", { y1: T, y2: H - B, stroke: "#fbbf24", "stroke-width": 1.5 }); svg.append(cur);
    host.replaceChildren(svg); cursors.push((t) => { cur.setAttribute("x1", X(t)); cur.setAttribute("x2", X(t)); });
  }

  function render() {
    const { p, bad } = read(), err = $("bs-error");
    err.hidden = !bad.length; $("bs-results").hidden = !!bad.length;
    if (bad.length) { err.textContent = "Kiểm tra lại giá trị: " + bad.join("; "); window.h871BS = null; return; }
    const r = BS.compute(p);
    window.h871BS = { p, r };
    const fails = r.checks.filter((c) => !c.ok);
    const verdict = $("bs-verdict"); verdict.classList.toggle("ng", !!fails.length);
    verdict.replaceChildren(el("strong", "", fails.length ? "KHÔNG ĐẠT – " + fails.length + " hạng mục" : "ĐẠT – tất cả " + r.checks.length + " điều kiện"));
    const ul = el("ul");
    fails.forEach((c) => ul.append(el("li", "", c.label + ": " + c.hint)));
    if (r.profile.triangular) ul.append(el("li", "", "Hành trình ngắn: biên dạng tam giác, vận tốc đỉnh chỉ đạt " + fmt(r.profile.v) + " mm/s."));
    if (Math.abs(r.Fg) > 1) ul.append(el("li", "", "Trục nghiêng/đứng: dùng motor có phanh; moment giữ " + fmt(r.Thold) + " N·m."));
    if (ul.children.length) verdict.append(ul);

    $("bs-tiles").replaceChildren(...[
      ["Tốc độ motor", r.nMotor, "rpm"], ["Moment đỉnh", r.Tpeak, "N·m"], ["Moment hiệu dụng", r.Trms, "N·m"],
      ["Công suất đỉnh", r.power, "W"], ["Lực dọc trục lớn nhất", r.Fmax, "N"], ["Tỉ số quán tính", r.inertiaRatio, "lần"],
      ["Tuổi thọ L10h", r.Lh, "h"], ["Thời gian chu kỳ", r.cycle, "s"]
    ].map(([label, v, unit]) => { const t = el("div", "bs-tile"), s = el("strong", "", fmt(v)); t.append(el("span", "", label), s, el("small", "", unit)); return t; }));

    $("bs-checks").replaceChildren(...r.checks.map((c) => row([c.label, fmt(c.value) + " " + c.unit, (c.min ? "≥ " : "≤ ") + fmt(c.limit) + " " + c.unit, c.ok ? "Đạt" : "Không đạt"], c.ok ? "bs-ok" : "bs-ng")));
    $("bs-phases").replaceChildren(...r.phases.map((q) => row([q.name, fmt(q.t, 3), fmt(q.F), fmt(q.T, 3)])));

    let t = 0; const vp = [], tp = [];
    r.phases.forEach((q) => { vp.push([t, q.v0]); tp.push([t, q.T]); t += q.t; vp.push([t, q.v1]); tp.push([t, q.T]); });
    cursors.length = 0;
    chart($("bs-chart-v"), "Vận tốc (mm/s)", vp, r.cycle, "#22d3ee");
    chart($("bs-chart-t"), "Moment motor (N·m)", tp, r.cycle, "#a78bfa");

    const F = [
      ["Lực dọc trục", `F = m·a + m·g·sinθ ± (μ·m·g·cosθ + f) + F_công tác\nm = ${fmt(r.m)} kg ; m·g·sinθ = ${fmt(r.Fg)} N ; ma sát + cản = ${fmt(r.Ff)} N`],
      ["Moment tại trục vít", `T_vít = F·Ph/(2π·η) (khi dẫn động) hoặc F·Ph·η/(2π) (khi bị kéo ngược) + J_vít·α + T_preload + T_ổ\nT_preload = 0.05·(tanβ)^-0.5·F_preload·Ph/2π = ${fmt(r.Tpre, 3)} N·m ; β = ${fmt(r.leadAngle)}°`],
      ["Moment tại motor", `T_M = T_vít/(i·η_g) + (J_M + J_khớp)·α_motor\nT_rms = √(ΣT²·t / t_chu kỳ)`],
      ["Quán tính quy về motor", `J_L = (π·ρ·L·d⁴/32 + m·(Ph/2π)²)/i² + J_khớp\nJ_vít = ${fmt(r.Js * 1e4)} ; J_tải = ${fmt(r.Jmass * 1e4)} ; J_L = ${fmt(r.JL * 1e4)} kg·cm²`],
      ["Tuổi thọ", `Fm = ∛(Σ|F|³·n·t / Σn·t) = ${fmt(r.Fm)} N\nL = (Ca/(f_w·Fm))³·10⁶ vòng = ${fmt(r.Lkm)} km ; L10h = L/(60·n_tb), n_tb = ${fmt(r.nMean)} rpm (tính cả thời gian dừng)`],
      ["Tốc độ tới hạn", `n_c = 0.8·(60·λ²/(2π·lb²))·√(E·I/(γ·A)) = ${fmt(r.Ncrit)} rpm`],
      ["Buckling / kéo nén", `P1 = 0.5·η·π²·E·I/lb² = ${fmt(r.Pbuck)} N ; P2 = 147·π·d1²/4 = ${fmt(r.Pyield)} N`]
    ];
    const box = $("bs-formulas"); box.replaceChildren();
    F.forEach(([h, body]) => box.append(el("strong", "", h), el("code", "", body)));
    box.append(el("p", "", "Giả thiết: biên dạng vận tốc hình thang; lực công tác chỉ tác dụng ở hành trình đi; tải Fm chưa cộng ảnh hưởng preload; chưa xét moment lật lên ray dẫn hướng, độ cứng, sai số định vị và nhiệt."));
    window.dispatchEvent(new CustomEvent("h871:ballscrew"));
    try { localStorage.setItem(STORE, serialize()); } catch (e) {}
  }
  window.h871Cursor = (t) => cursors.forEach((c) => c(t));

  form.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.for) $(t.dataset.for).value = t.value;
    else if (t.type === "number") { const r = form.querySelector('[data-for="' + t.id + '"]'); if (r) r.value = t.value; }
    if (t.id === "screwPreset" && SCREWS[t.value]) ["dia", "lead", "root", "pcd", "ca", "c0a"].forEach((k, i) => setValue(k, SCREWS[t.value][i]));
    else if (["dia", "lead", "root", "pcd", "ca", "c0a"].includes(t.id)) $("screwPreset").value = "";
    if (t.id === "motorPreset" && MOTORS[t.value]) ["jMotor", "tRated", "tMax", "nRated"].forEach((k, i) => setValue(k, MOTORS[t.value][i]));
    else if (["jMotor", "tRated", "tMax", "nRated"].includes(t.id)) $("motorPreset").value = "";
    render();
  });
  $("bs-reset").addEventListener("click", () => {
    FIELDS.forEach(([k, , , d]) => setValue(k, d)); $("mount").value = "fixed-supported"; $("screwPreset").value = ""; $("motorPreset").value = "750 W";
    history.replaceState(null, "", location.pathname); render();
  });
  $("bs-share").addEventListener("click", async (e) => {
    const url = location.origin + location.pathname + "#" + serialize(), b = e.currentTarget;
    try { await navigator.clipboard.writeText(url); b.textContent = "Đã sao chép"; } catch (err) { location.hash = serialize(); b.textContent = "Link ở thanh địa chỉ"; }
    setTimeout(() => (b.textContent = "Sao chép link"), 2000);
  });
  let resizeTimer; window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 200); });
  restore(); render();
})();

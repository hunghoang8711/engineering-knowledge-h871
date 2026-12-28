/* Form, results and charts for the ball screw calculator. */
(() => {
  "use strict";
  const BS = window.H871BallScrew, X = window.H871Explain;
  const $ = (id) => document.getElementById(id);
  // [key, label, unit, default, min, max, sliderMax]
  const GROUPS = [
    ["Load & mounting (tải trọng và lắp đặt)", true, [
      ["mTool", "Table + tool mass (khối lượng bàn trượt và đồ gá)", "kg", 15, 0], ["mWork", "Workpiece mass (khối lượng sản phẩm)", "kg", 35, 0],
      ["angle", "Tilt angle (góc nghiêng: 0 ngang, 90 đứng)", "°", 0, -90, 90, 90],
      ["mu", "Friction coefficient μ (hệ số ma sát dẫn hướng)", "", 0.01, 0], ["fGuide", "Guide resistance (lực cản ray và phớt)", "N", 20, 0],
      ["fExt", "External force (lực công tác khi đi tới)", "N", 0, -1e6]]],
    ["Motion (chuyển động)", true, [
      ["stroke", "Stroke (hành trình)", "mm", 600, 1, 1e5], ["vmax", "Max velocity (vận tốc lớn nhất)", "mm/s", 300, 1, 5000, 1000],
      ["ta", "Accel time (thời gian tăng tốc)", "s", 0.2, 0.01, 60, 1], ["td", "Decel time (thời gian giảm tốc)", "s", 0.2, 0.01, 60, 1],
      ["dwell", "Dwell time (thời gian dừng mỗi đầu)", "s", 0.5, 0, 3600]]],
    ["Ball screw (vít me bi)", true, [
      ["lead", "Lead (bước vít)", "mm", 10, 1, 200], ["dia", "Nominal diameter (đường kính danh nghĩa)", "mm", 25, 4, 200],
      ["root", "Root diameter d1 (đường kính chân ren)", "mm", 21.9, 3, 200], ["pcd", "Ball PCD (đường kính tâm bi)", "mm", 25.75, 4, 220],
      ["screwLength", "Shaft length (chiều dài tổng trục vít)", "mm", 900, 10, 1e5], ["lb", "Unsupported length (khoảng cách gối đỡ)", "mm", 800, 10, 1e5],
      ["ca", "Dynamic load rating Ca (tải động)", "N", 14300, 1], ["c0a", "Static load rating C0a (tải tĩnh)", "N", 29200, 1],
      ["preload", "Preload (lực căng trước)", "N", 800, 0], ["eta", "Efficiency η (hiệu suất vít me)", "", 0.9, 0.1, 1],
      ["tBearing", "Bearing drag torque (moment cản ổ đỡ và phớt)", "N·m", 0.1, 0]]],
    ["Linear guide (ray trượt dẫn hướng)", true, [
      ["railSpan", "Rail spacing l1 (khoảng cách tâm 2 ray)", "mm", 300, 10],
      ["blockSpan", "Block spacing l0 (khoảng cách tâm 2 block trên 1 ray)", "mm", 200, 10],
      ["wx", "Workpiece offset X (trọng tâm sản phẩm lệch dọc trục)", "mm", 0, -1e5],
      ["wy", "Workpiece offset Y (lệch ngang)", "mm", 0, -1e5],
      ["wz", "Workpiece height Z (cao hơn tâm block)", "mm", 150, -1e5],
      ["hTool", "Table + tool CG height (độ cao trọng tâm bàn và đồ gá)", "mm", 50, -1e5],
      ["hScrew", "Screw height (độ cao tâm vít so với tâm block)", "mm", 40, -1e5],
      ["gC", "Selected block C (tải động của block đang chọn)", "N", 27100, 1],
      ["gC0", "Selected block C0 (tải tĩnh của block đang chọn)", "N", 36680, 1],
      ["gfw", "Guide load factor f_w (hệ số tải của ray)", "", 1.5, 1],
      ["gFsMin", "Min. guide static safety factor (hệ số an toàn tĩnh tối thiểu của ray)", "", 2, 1]]],
    ["Motor & transmission (motor và truyền động)", true, [
      ["ratio", "Gear ratio i (tỉ số truyền motor/vít)", "", 1, 0.1, 100], ["etaGear", "Gear efficiency (hiệu suất hộp số, đai)", "", 0.95, 0.1, 1],
      ["jCoupling", "Coupling inertia (quán tính khớp nối, puly)", "kg·cm²", 0.1, 0], ["jMotor", "Rotor inertia J_M (quán tính rotor)", "kg·cm²", 1.26, 0.001],
      ["pRated", "Rated power (công suất định mức)", "W", 750, 1],
      ["nRated", "Rated speed (tốc độ định mức theo hãng)", "rpm", 3000, 1],
      ["tMax", "Max torque (moment cực đại)", "N·m", 7.16, 0.001]]],
    ["Design criteria (tiêu chuẩn đánh giá)", false, [
      ["sf", "Safety factor (hệ số an toàn moment)", "", 1.5, 1], ["jRatioMax", "Inertia ratio limit (tỉ số quán tính cho phép)", "lần", 10, 1],
      ["fw", "Load factor f_w (hệ số tải: êm 1.0–1.2, rung 1.5–3)", "", 1.2, 1], ["fsMin", "Min. static safety factor (hệ số an toàn tĩnh tối thiểu)", "", 2, 1],
      ["dnMax", "DN limit (giới hạn DN của đai ốc)", "", 70000, 1000], ["lifeReq", "Required life (tuổi thọ yêu cầu)", "h", 20000, 1]]]
  ];
  const FIELDS = GROUPS.flatMap((g) => g[2]);
  // Example values only; every maker differs.
  const SCREWS = { "1605": [16, 5, 13.2, 16.5, 6600, 12000], "1610": [16, 10, 13.2, 16.75, 6500, 11700], "2005": [20, 5, 17.2, 20.5, 7300, 14900], "2010": [20, 10, 17, 20.75, 10500, 21000], "2510": [25, 10, 21.9, 25.75, 14300, 29200], "3210": [32, 10, 27.3, 33.25, 23700, 50700], "4010": [40, 10, 35.3, 41.25, 35000, 90000] };
  // HIWIN HGH..CA standard blocks [C, C0] in N, from HIWIN's linear guideway catalog; older editions list lower values.
  const GUIDES = { "HGH15CA": [14700, 23470], "HGH20CA": [27100, 36680], "HGH25CA": [34900, 52820], "HGH30CA": [48500, 71870], "HGH35CA": [64600, 93880], "HGH45CA": [103800, 146710] };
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
    if (title.startsWith("Ball screw")) {
      g.append(selectRow("screwPreset", "Screw preset (chọn nhanh cỡ vít; Ca, C0a lấy mức thấp: đai ốc ít vòng bi theo catalog HIWIN cán; nhập lại theo đai ốc bạn mua)", [["", "Tự nhập"], ...Object.keys(SCREWS).map((k) => [k, k + " (Ø" + SCREWS[k][0] + ", lead " + SCREWS[k][1] + ")"])], ""));
      g.append(selectRow("mount", "Mounting type (kiểu lắp gối đỡ)", Object.entries(BS.MOUNTS).map(([k, m]) => [k, m.label]), "fixed-supported"));
    }
    if (title.startsWith("Linear guide")) g.append(el("p", "bs-legend", "Cấu hình tính: 2 ray, mỗi ray 2 block, trục vít nằm giữa. Dùng khối lượng, góc nghiêng, gia tốc và lực công tác đã nhập ở trên."),
      selectRow("guidePreset", "Block selection (chọn block HIWIN; kiểm tra lại catalog)", [["auto", "Auto (tự chọn block nhỏ nhất đạt)"], ...Object.keys(GUIDES).map((k) => [k, k]), ["", "Tự nhập C, C0 theo catalog khác"]], "auto"));
    if (title.startsWith("Motor")) g.append(selectRow("motorPreset", "Servo preset (chọn nhanh servo; giá trị điển hình)", [["", "Tự nhập"], ...Object.keys(MOTORS).map((k) => [k, k])], "750 W"));
    if (title.startsWith("Design")) g.append(selectRow("sfMode", "Safety factor mode (cách lấy hệ số an toàn moment)", [["auto", "Auto theo góc trục"], ["manual", "Nhập tay"]], "auto"));
    fields.forEach(([key, label, unit, def, min, max, slider]) => {
      const row = el("div", "bs-field"), input = el("input"), name = el("span"), lab = el("label", "", label + " ");
      input.type = "number"; input.id = key; input.step = "any"; input.value = def; input.min = min; if (max != null) input.max = max;
      lab.htmlFor = key; name.append(lab);
      if (X.HINTS[key]) name.append(X.helpButton(key, label));
      row.append(name, input, el("span", "bs-unit", unit));
      if (slider) {
        const r = el("input"); r.type = "range"; r.min = min; r.max = slider; r.step = key === "ta" || key === "td" ? 0.01 : 1; r.value = def; r.dataset.for = key;
        r.setAttribute("aria-label", label); row.append(r);
      }
      g.append(row);
    });
    const group = title.startsWith("Load") ? "load" : title.startsWith("Motion") ? "motion" : title.startsWith("Ball screw") ? "screw" : title.startsWith("Linear guide") ? "guide" : title.startsWith("Motor") ? "motor" : "";
    Object.keys(X.CALC).filter((id) => X.CALC[id].g === group).forEach((id) => g.append(X.calcRow(id)));
    form.append(g);
  });

  function setValue(key, v) {
    const input = $(key); if (!input) return; input.value = v;
    const r = form.querySelector('[data-for="' + key + '"]'); if (r) r.value = v;
  }
  const KEYS = () => [...FIELDS.map((f) => f[0]), "mount", "guidePreset", "sfMode"];
  const STORE = "h871:ballscrew";
  function restore(query) {
    let saved = query || location.hash.slice(1);
    if (!saved) { try { saved = localStorage.getItem(STORE) || ""; } catch (e) {} }
    const q = new URLSearchParams(saved);
    KEYS().forEach((k) => { if (q.has(k)) setValue(k, q.get(k)); });
    if (saved) $("motorPreset").value = "";
    // Saved before the auto factor existed: a value the user had changed stays manual.
    if (q.has("sf") && !q.has("sfMode") && Number(q.get("sf")) !== 1.2) $("sfMode").value = "manual";
    // Saved before block selection existed: the old default becomes Auto, other values stay as typed.
    if (saved && !q.has("guidePreset") && q.has("gC")) {
      const C = Number($("gC").value), C0 = Number($("gC0").value);
      $("guidePreset").value = C === 27100 && C0 === 36680 ? "auto" : "";
    }
  }
  const serialize = () => new URLSearchParams(KEYS().map((k) => [k, $(k).value])).toString();

  function read() {
    const p = { mount: $("mount").value }, bad = [];
    FIELDS.forEach(([key, label, , , min, max]) => {
      const raw = $(key).value.trim(), v = Number(raw);
      if (raw === "" || !Number.isFinite(v) || v < min || (max != null && v > max)) bad.push(label);
      p[key] = v;
    });
    p.tRated = p.pRated * 60 / (2 * Math.PI * p.nRated);
    p.jMotor *= 1e-4; p.jCoupling *= 1e-4; // kg·cm² -> kg·m²
    if (!bad.length && p.root >= p.pcd) bad.push("Đường kính chân ren phải nhỏ hơn PCD");
    return { p, bad };
  }

  const fmt = (v, d) => typeof v === "string" ? v : !Number.isFinite(v) ? "∞" : v.toLocaleString("en-US", { maximumFractionDigits: d != null ? d : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2 });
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

  // Input-column rows behind each check: [computed rows first, then the values to change].
  const MARK = {
    speed: ["c-nMotor", "nRated", "lead", "ratio", "vmax"], trms: ["c-TrmsReq", "c-tRated", "motorPreset", "pRated"],
    tpeak: ["c-TpeakReq", "tMax", "motorPreset", "ta", "td"], inertia: ["c-jRatio", "jRatioMax", "jMotor", "motorPreset"],
    ncrit: ["c-nScrew", "c-Ncrit", "dia", "lb"], dn: ["c-nScrew", "dnMax", "dia", "lead"], buckling: ["c-Fmax", "c-Paxial", "root", "lb"],
    static: ["c0a", "fsMin", "c-c0aReq"], life: ["c-Lh", "lifeReq", "ca", "c-caReq"],
    gfs: ["c-gFs", "gFsMin", "gC0", "c-gC0req", "guidePreset"], glife: ["c-gLh", "lifeReq", "gC", "c-gCreq", "guidePreset"]
  };
  function render() {
    // Gear efficiency only matters when there is a transmission (i ≠ 1).
    const direct = Number($("ratio").value) === 1;
    $("etaGear").disabled = direct; $("etaGear").closest(".bs-field").classList.toggle("bs-off", direct);
    // Safety factor follows the axis angle unless typed by hand.
    const manual = $("sfMode").value === "manual", s = manual ? { why: "Hệ số nhập tay." } : window.H871Safety.motor(Math.abs(Number($("angle").value)) > 5);
    if (!manual) setValue("sf", s.v);
    $("sf").readOnly = !manual;
    form.querySelectorAll(".sf-why").forEach((x) => x.remove());
    $("sf").closest(".bs-field").after(el("p", "bs-legend sf-why", s.why));
    const { p, bad } = read(), err = $("bs-error");
    err.hidden = !bad.length; $("bs-results").hidden = !!bad.length;
    if (bad.length) { err.textContent = "Kiểm tra lại giá trị: " + bad.join("; "); window.h871BS = null; X.update(); window.H871Mark([], null); return; }
    let r = BS.compute(p);
    // Block: the required ratings do not depend on the block, so pick from them and recompute.
    const mode = $("guidePreset").value;
    const fit = Object.keys(GUIDES).find((k) => GUIDES[k][0] >= r.guide.Creq && GUIDES[k][1] >= r.guide.C0req);
    const chosen = mode === "auto" ? fit || Object.keys(GUIDES).pop() : mode;
    if (GUIDES[chosen]) {
      [p.gC, p.gC0] = GUIDES[chosen];
      setValue("gC", p.gC); setValue("gC0", p.gC0);
      r = BS.compute(p);
    }
    $("gC").readOnly = $("gC0").readOnly = mode !== "";
    r.blockPick = fit || "Không có cỡ đạt";
    window.h871BS = { p, r };
    X.update();
    const fails = r.checks.filter((c) => !c.ok);
    window.H871Mark(fails, (c) => MARK[c.key] || []);
    const verdict = $("bs-verdict"); verdict.classList.toggle("ng", !!fails.length);
    verdict.replaceChildren(el("strong", "", fails.length ? "KHÔNG ĐẠT – " + fails.length + " hạng mục" : "ĐẠT – tất cả " + r.checks.length + " điều kiện"));
    const ul = el("ul");
    fails.forEach((c) => ul.append(el("li", "", c.label + ": " + c.hint)));
    if (r.profile.triangular) ul.append(el("li", "", "Hành trình ngắn: biên dạng tam giác, vận tốc đỉnh chỉ đạt " + fmt(r.profile.v) + " mm/s."));
    if (Math.abs(r.Fg) > 1) ul.append(el("li", "", "Trục nghiêng/đứng: dùng motor có phanh; moment giữ " + fmt(r.Thold) + " N·m."));
    if (ul.children.length) verdict.append(ul);

    $("bs-tiles").replaceChildren(...["Fmax", "nMotor", "TpeakReq", "TrmsReq", "power", "jRatio", "Lh", "gCreq", "gC0req", "gPick", "gLh", "cycle"].map((id) => {
      const c = X.CALC[id], t = el("div", "bs-tile"), name = el("span", "", c.label + " ");
      name.append(X.helpButton(id, c.label));
      t.append(name, el("strong", "", fmt(c.v({ p, r }))), el("small", "", c.unit)); return t;
    }));

    $("bs-checks").replaceChildren(...r.checks.map((c) => row([c.label, fmt(c.value) + " " + c.unit, (c.min ? "≥ " : "≤ ") + fmt(c.limit) + " " + c.unit, c.ok ? "Đạt" : "Không đạt"], c.ok ? "bs-ok" : "bs-ng")));
    $("bs-phases").replaceChildren(...r.phases.map((q) => row([q.name, fmt(q.t, 3), fmt(q.F), fmt(q.T, 3)])));

    let t = 0; const vp = [], tp = [];
    r.phases.forEach((q) => { vp.push([t, q.v0]); tp.push([t, q.T]); t += q.t; vp.push([t, q.v1]); tp.push([t, q.T]); });
    cursors.length = 0;
    chart($("bs-chart-v"), "Velocity (vận tốc, mm/s)", vp, r.cycle, "#22d3ee");
    chart($("bs-chart-t"), "Motor torque (moment motor, N·m)", tp, r.cycle, "#a78bfa");

    const F = [
      ["Axial force (lực dọc trục)", `F = m·a + m·g·sinθ ± (μ·m·g·cosθ + f) + F_công tác\nm = ${fmt(r.m)} kg ; m·g·sinθ = ${fmt(r.Fg)} N ; ma sát + cản = ${fmt(r.Ff)} N`],
      ["Screw torque (moment tại trục vít)", `T_vít = F·Ph/(2π·η) (khi dẫn động) hoặc F·Ph·η/(2π) (khi bị kéo ngược) + J_vít·α + T_preload + T_ổ\nT_preload = 0.05·(tanβ)^-0.5·F_preload·Ph/2π = ${fmt(r.Tpre, 3)} N·m ; β = ${fmt(r.leadAngle)}°`],
      ["Motor torque (moment tại motor)", `T_M = T_vít/(i·η_g) + (J_M + J_khớp)·α_motor\nT_rms = √(ΣT²·t / t_chu kỳ)`],
      ["Reflected inertia (quán tính quy về motor)", `J_L = (π·ρ·L·d⁴/32 + m·(Ph/2π)²)/i² + J_khớp\nJ_vít = ${fmt(r.Js * 1e4)} ; J_tải = ${fmt(r.Jmass * 1e4)} ; J_L = ${fmt(r.JL * 1e4)} kg·cm²`],
      ["Life (tuổi thọ)", `Fm = ∛(ΣF_eq³·n·t / Σn·t) = ${fmt(r.Fm)} N ; có preload: F_eq = Fp·(1+|F|/(2.83·Fp))^1.5 (ISO 3408-5, phía chịu tải nặng)\nL = (Ca/(f_w·Fm))³·10⁶ vòng = ${fmt(r.Lkm)} km ; L10h = L/(60·n_tb), n_tb = ${fmt(r.nMean)} rpm (tính cả thời gian dừng)`],
      ["Critical speed (tốc độ tới hạn)", `n_c = 0.8·(60·λ²/(2π·lb²))·√(E·I/(γ·A)) = ${fmt(r.Ncrit)} rpm`],
      ["Buckling / tension-compression (mất ổn định, kéo nén)", `P1 = 0.5·η·π²·E·I/lb² = ${fmt(r.Pbuck)} N ; P2 = 147·π·d1²/4 = ${fmt(r.Pyield)} N`]
    ];
    F.splice(3, 0, ["Motor rated torque (moment định mức motor)", `T_rated = P·60/(2π·n_rated) ; n_rated là tốc độ định mức của hãng, không phải tốc độ cơ cấu yêu cầu\nMax torque tạm lấy ≈ 3·T_rated khi nhập công suất, cần kiểm tra lại theo catalog`]);
    F.push(["Linear guide (ray trượt)", `R = N/4 ∓ Mx/(2·l1) ± My/(2·l0) ; S = |Mz|/(2·l0) ; P = |R| + |S|\nL = (C/(f_w·Pm))³ × 50 km = ${fmt(r.guide.Lkm)} km ; f_s = C0/P_max = ${fmt(r.guide.fs)}`]);
    const box = $("bs-formulas"); box.replaceChildren();
    F.forEach(([h, body]) => box.append(el("strong", "", h), el("code", "", body)));
    box.append(el("p", "", "Giả thiết: biên dạng vận tốc hình thang; lực công tác chỉ tác dụng ở hành trình đi; ray dẫn hướng coi bàn trượt cứng tuyệt đối, chưa xét lắp treo tường; chưa xét độ cứng, sai số định vị và nhiệt."));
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
    if (t.id === "motorPreset" && MOTORS[t.value]) { ["jMotor", "", "tMax", "nRated"].forEach((k, i) => k && setValue(k, MOTORS[t.value][i])); setValue("pRated", parseFloat(t.value) * (t.value.includes("kW") ? 1000 : 1)); }
    else if (["jMotor", "pRated", "tMax", "nRated"].includes(t.id)) $("motorPreset").value = "";
    // Rated torque follows the maker's rated speed, never the speed the axis requires.
    if (t.id === "pRated" || t.id === "nRated") {
      const T = Number($("pRated").value) * 60 / (2 * Math.PI * Number($("nRated").value));
      if (Number.isFinite(T) && T > 0) setValue("tMax", +(3 * T).toFixed(3));
    }
    render();
  });
  $("bs-reset").addEventListener("click", () => {
    FIELDS.forEach(([k, , , d]) => setValue(k, d)); $("mount").value = "fixed-supported"; $("screwPreset").value = ""; $("guidePreset").value = "auto"; $("motorPreset").value = "750 W"; $("sfMode").value = "auto";
    history.replaceState(null, "", location.pathname); render();
  });
  $("bs-share").addEventListener("click", async (e) => {
    const url = location.origin + location.pathname + "#" + serialize(), b = e.currentTarget;
    try { await navigator.clipboard.writeText(url); b.textContent = "Đã sao chép"; } catch (err) { location.hash = serialize(); b.textContent = "Link ở thanh địa chỉ"; }
    setTimeout(() => (b.textContent = "Copy link (sao chép)"), 2000);
  });
  let resizeTimer; window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 200); });
  // Saved project sheets (tools/calc-sheets.js): a loaded sheet starts from the defaults.
  const defaults = serialize();
  window.h871Sheet = { kind: "ballscrew", serialize, load: (q) => { restore(defaults); restore(q); render(); } };
  window.h871SheetBlocked = () => !window.h871BS;
  restore(); render();
})();

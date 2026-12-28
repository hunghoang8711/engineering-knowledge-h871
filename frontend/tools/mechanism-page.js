/* Form, results and per-stage formulas for the stacked mechanism simulator. */
(() => {
  "use strict";
  const C = window.H871Mech, B = window.H871Belt;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const n = (v, d) => v.toLocaleString("en-US", { maximumFractionDigits: d != null ? d : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2 });
  const STORE = "h871:mechanism2";
  const num = (k, label, unit, def, min, max, show) => ({ k, label, unit, def, min, max, show });
  const sel = (k, label, def, options, show) => ({ k, label, def, options, show });
  const KINDS = { rot: "Xoay (rotary)", z: "Tịnh tiến đứng Z", x: "Tịnh tiến ngang X", y: "Tịnh tiến ngang Y" };
  const MAX_JOINTS = 6;
  const toolIs = (t) => (p) => p.tool === t;
  const TOOL = ["Khớp 1 · Kẹp / giữ sản phẩm", [
    sel("tool", "Holding method (loại cơ cấu kẹp)", "gripper", [["gripper", "Air gripper (tay kẹp khí)"], ["clamp", "Clamp cylinder (xylanh kẹp ép vào ngàm cố định)"], ["vacuum", "Vacuum pad (giác hút)"]]),
    num("mWork", "Product mass (khối lượng sản phẩm)", "kg", 1.5, 0.001), num("wA", "Product size A, mặt quay (kích thước A)", "mm", 100, 0), num("wB", "Product size B, mặt quay (kích thước B)", "mm", 60, 0),
    num("mUnit", "Cylinder / gripper mass (khối lượng xylanh, tay kẹp)", "kg", 0.8, 0), num("mAcc", "Accessories (ngàm, gá, cảm biến, van, ống)", "kg", 0.5, 0),
    num("mu", "Friction coefficient μ (hệ số ma sát ngàm / pad)", "", 0.2, 0.05, 2),     num("toolRx", "Tool mount angle Rx (góc đặt tay kẹp / giác hút, quay quanh trục X)", "°", 0, -180, 180),
    num("toolRy", "Tool mount angle Ry (quay quanh trục Y)", "°", 0, -180, 180),
    num("toolRz", "Tool mount angle Rz (quay quanh trục đứng Z)", "°", 0, -180, 180),
    sel("vacStd", "Vacuum sizing method (cách tính giác hút)", "schmalz", [["schmalz", "Schmalz: tính gia tốc rồi nhân S"], ["smc", "SMC: trọng lượng tĩnh × 4 (ngang) hoặc × 8 (đứng)"]], toolIs("vacuum")),
    sel("surface", "Workpiece surface (bề mặt phôi)", "smooth", [["smooth", "Nhẵn, kín khí"], ["rough", "Xốp, nhám hoặc dính dầu"]], toolIs("vacuum")),
    sel("sfGripMode", "Grip safety factor mode (cách lấy hệ số an toàn giữ phôi)", "auto", [["auto", "Auto theo trường hợp"], ["manual", "Nhập tay"]]),
    num("sfGrip", "Grip safety factor S (hệ số an toàn giữ phôi)", "", 4, 1, 20, (p) => p.sfGripMode === "manual"),
    num("fingers", "Number of fingers (số ngón)", "", 2, 2, 6, toolIs("gripper")), num("fSel", "Selected gripper force per finger (lực mỗi ngón của cỡ đang chọn)", "N", 300, 0, null, toolIs("gripper")),
    num("etaClamp", "Clamp efficiency (hiệu suất xylanh kẹp)", "", 0.7, 0.1, 1, toolIs("clamp")),
    num("pads", "Number of pads (số giác hút)", "", 4, 1, 100, toolIs("vacuum")), num("vac", "Vacuum level (độ chân không)", "kPa", 60, 10, 90, toolIs("vacuum")),
    num("P", "Air pressure (áp suất khí)", "MPa", 0.5, 0.1, 1), num("tGrip", "Clamp / release time (thời gian kẹp, nhả)", "s", 0.3, 0.05, 10)]];
  const rotFields = (inner) => {
    const air = (j) => j.type === "pneumatic", ele = (j) => j.type === "servo";
    return [
      sel("type", "Rotary drive (loại cơ cấu xoay)", "pneumatic", [["pneumatic", "Pneumatic rotary actuator (cơ cấu xoay khí)"], ["servo", "Servo + gear reducer (servo và hộp giảm tốc)"]]),
      sel("rAxis", "Rotation axis (trục xoay của khớp)", "horizontal", [["x", "Quanh trục X (nằm ngang, chịu trọng lực)"], ["horizontal", "Quanh trục Y (nằm ngang, chịu trọng lực)"], ["vertical", "Quanh trục Z (thẳng đứng, xoay trên mặt phẳng ngang)"]]),
      sel("rDir", "Rotation direction (chiều quay)", "1", [["1", "Chiều dương (+, quy tắc bàn tay phải)"], ["-1", "Chiều âm (−)"]]),
      num("angle", "Rotation angle (góc quay)", "°", 90, 1, 360), num("rTime", "Rotation time (thời gian quay)", "s", 0.8, 0.05, 30),
      num("rTa", "Accel time (thời gian tăng tốc)", "s", 0.2, 0.01, 10, ele), num("rRatio", "Reducer ratio (tỉ số hộp giảm tốc)", "", 50, 1, 500, ele),
      num("rWork", "Product CG from axis (trọng tâm sản phẩm đến trục quay)", "mm", 120, -2000, 2000), num("rUnit", "Gripper CG from axis (trọng tâm cụm kẹp đến trục)", "mm", 60, -2000, 2000),
      num("uSize", "Gripper unit size (kích thước bao cụm kẹp)", "mm", 80, 0, 2000),
      ...(inner ? [num("rInner", "Inner joints CG from axis (trọng tâm các khớp bên trong đến trục)", "mm", 100, -3000, 3000), num("inSize", "Inner joints size (kích thước bao các khớp bên trong)", "mm", 150, 0, 3000)] : []),
      num("rOverhang", "Overhang along axis (trọng tâm nhô dọc trục xoay)", "mm", 50, 0, 2000),
      num("mRot", "Rotary unit mass (khối lượng cơ cấu xoay và gá)", "kg", 2, 0),
      num("ki", "Inertia torque factor (hệ số moment quán tính)", "", 10, 1, 20, air), num("kr", "Gravity torque factor (hệ số moment trọng lực)", "", 5, 1, 20, air),
      num("tSel", "Selected actuator torque (moment của cỡ đang chọn)", "N·m", 20, 0, null, air), num("eAllow", "Allowable kinetic energy (động năng cho phép)", "J", 0.5, 0, null, air)];
  };
  const linFields = (kind) => {
    const d = kind === "z" ? { type: "cylinder", stroke: 150, v: 300, mass: 1.5, body: 6, rail: 80 } : { type: "screw", stroke: 600, v: 500, mass: 3, body: 8, rail: 150 };
    const is = (t) => (j) => j.type === t;
    return [
      sel("type", "Drive type (loại truyền động)", d.type, [["screw", "Ball screw (vít me bi) + servo"], ["belt", "Timing belt (đai răng) + servo"], ["cylinder", "Air cylinder (xylanh khí)"]]),
      num("stroke", "Stroke (hành trình)", "mm", d.stroke, 1, 5000), num("v", "Max velocity (vận tốc lớn nhất)", "mm/s", d.v, 1, 5000),
      num("ta", "Accel time (thời gian tăng tốc)", "s", 0.2, 0.01, 10),
      num("mass", "Carriage + bracket mass (bàn trượt và gá, phần chạy)", "kg", d.mass, 0),
      num("body", "Axis body + motor (thân trục và motor, khớp ngoài phải mang)", "kg", d.body, 0),
      sel("screw", "Ball screw size (cỡ vít me)", "auto", [["auto", "Auto (nhỏ nhất đạt)"], ...Object.keys(C.SCREWS).map((s) => [s, s])], is("screw")),
      num("offset", "Load CG offset (trọng tâm tải lệch ngang)", "mm", 80, -2000, 2000, is("screw")), num("height", "Load CG height (trọng tâm tải cao so với block)", "mm", 100, 0, 2000, is("screw")),
      num("railSpan", "Rail spacing (khoảng cách 2 ray)", "mm", d.rail, 20, 2000, is("screw")), num("blockSpan", "Block spacing (khoảng cách 2 block)", "mm", 120, 20, 2000, is("screw")),
      sel("belt", "Belt profile (loại đai)", "S8M", Object.keys(B.BELTS).map((t) => [t, t]), is("belt")),
      num("z1", "Pulley teeth (số răng puly)", "răng", 24, 12, 100, is("belt")), num("ratio", "Gear ratio i (tỉ số giảm tốc)", "", 5, 1, 100, is("belt")),
      sel("cchain", "Plastic cable chain (xích nhựa dẫn dây, ống)", "1", [["1", "Có xích nhựa"], ["0", "Không"]]),
      num("cq", "Chain + cables mass per metre (khối lượng xích, dây, ống trên mét)", "kg/m", 1, 0, 30, (j) => j.cchain === "1"),
      num("cR", "Chain bend radius R (bán kính uốn xích)", "mm", 55, 20, 500, (j) => j.cchain === "1"),
      num("cF", "Chain drag force (lực kéo, cản của xích và dây)", "N", 5, 0, 500, (j) => j.cchain === "1"),
      sel("etaMode", "Load factor mode (cách lấy hệ số tải)", "auto", [["auto", "Auto theo trường hợp"], ["manual", "Nhập tay"]], is("cylinder")),
      num("eta", "Cylinder load factor η (hệ số tải xylanh)", "", 0.5, 0.1, 1, (j) => j.type === "cylinder" && j.etaMode === "manual")];
  };
  const GENERAL = ["Điều kiện chung (design criteria)", [
    sel("together", "Motion sequence (trình tự chuyển động)", "0", [["0", "Lần lượt từng khớp"], ["1", "Các khớp xoay, X, Y chạy cùng lúc (cộng gia tốc, an toàn hơn)"]]),
    sel("sfMotorMode", "Motor safety factor mode (cách lấy hệ số an toàn motor)", "auto", [["auto", "Auto theo hướng trục"], ["manual", "Nhập tay, dùng chung mọi trục"]]),
    num("sfMotor", "Motor safety factor (hệ số an toàn moment motor)", "", 1.5, 1, 5, (p) => p.sfMotorMode === "manual"), num("lifeReq", "Required life (tuổi thọ yêu cầu)", "h", 20000, 1)]];

  // state: the joint chain (inside to outside) and every typed value
  const defaultsOf = (list) => Object.fromEntries(list.map((f) => [f.k, f.def]));
  const fieldsFor = (kind, k) => (kind === "rot" ? rotFields(k > 0) : linFields(kind));
  const newJoint = (kind) => ({ kind, v: defaultsOf(kind === "rot" ? rotFields(true) : linFields(kind)) });
  let base = {}, chain = [];
  function reset() { base = defaultsOf([...TOOL[1], ...GENERAL[1]]); chain = ["rot", "z", "x"].map(newJoint); }

  const serialize = () => new URLSearchParams([["chain", chain.map((j) => j.kind).join(",")], ...Object.entries(base), ...chain.flatMap((j, k) => fieldsFor(j.kind, k).map((f) => ["j" + k + "_" + f.k, j.v[f.k]]))]).toString();
  function restore(query) {
    let saved = query || location.hash.slice(1);
    if (!saved) { try { saved = localStorage.getItem(STORE) || ""; } catch (e) {} }
    const q = new URLSearchParams(saved);
    reset();
    if (!q.has("chain")) return;
    chain = q.get("chain").split(",").filter((k) => KINDS[k]).slice(0, MAX_JOINTS).map(newJoint);
    Object.keys(base).forEach((k) => { if (q.has(k)) base[k] = q.get(k); });
    chain.forEach((j, k) => Object.keys(j.v).forEach((key) => { if (q.has("j" + k + "_" + key)) j.v[key] = q.get("j" + k + "_" + key); }));
    // Links saved with the old single tilt angle: it was a turn about Y, in the opposite sense.
    const oldTilt = Number(q.get(base.tool === "vacuum" ? "tiltPad" : "tiltGrip"));
    if (!q.has("toolRy") && oldTilt) base.toolRy = String(-oldTilt);
    // Links saved before the auto factors existed: a value the user had changed stays manual.
    const keep = (store, key, mode, old, prefix) => { if (!q.has(prefix + mode) && q.has(prefix + key) && q.get(prefix + key) !== old) store[mode] = "manual"; };
    keep(base, "sfGrip", "sfGripMode", "2", ""); keep(base, "sfMotor", "sfMotorMode", "1.5", "");
    chain.forEach((j, k) => { if (j.kind !== "rot") keep(j.v, "eta", "etaMode", "0.5", "j" + k + "_"); });
  }

  // ---- top section: the principle chain
  function buildChain() {
    const list = el("ol", "ms-chain");
    const li0 = el("li"); li0.append(el("strong", "", "Khớp 1"), el("span", "ms-fixed", "Kẹp / giữ sản phẩm")); list.append(li0);
    chain.forEach((j, k) => {
      const li = el("li"), pick = el("select");
      pick.setAttribute("aria-label", "Loại khớp " + (k + 2));
      Object.entries(KINDS).forEach(([v, t]) => pick.add(new Option(t, v)));
      pick.value = j.kind;
      pick.addEventListener("change", () => { chain[k] = newJoint(pick.value); rebuild(); });
      const btn = (text, label, off, fn) => { const b = el("button", "ms-btn", text); b.type = "button"; b.disabled = off; b.setAttribute("aria-label", label + " khớp " + (k + 2)); b.addEventListener("click", () => { fn(); rebuild(); }); return b; };
      const swap = (a, b) => () => ([chain[a], chain[b]] = [chain[b], chain[a]]);
      li.append(el("strong", "", "Khớp " + (k + 2)), pick, btn("↑", "Chuyển vào trong", k === 0, swap(k, k - 1)), btn("↓", "Chuyển ra ngoài", k === chain.length - 1, swap(k, k + 1)), btn("✕", "Xoá", false, () => chain.splice(k, 1)));
      list.append(li);
    });
    const add = el("div", "ms-add"); add.append(el("span", "", "Thêm khớp ngoài cùng:"));
    Object.entries(KINDS).forEach(([v, t]) => { const b = el("button", "ms-btn", "+ " + t); b.type = "button"; b.disabled = chain.length >= MAX_JOINTS; b.addEventListener("click", () => { chain.push(newJoint(v)); rebuild(); }); add.append(b); });
    const flow = el("p", "ms-flow", "Đế máy → " + [...chain.map((j, k) => "Khớp " + (k + 2) + " (" + (j.kind === "rot" ? "xoay" : j.kind.toUpperCase()) + ")").reverse(), "Khớp 1 (kẹp)", "Sản phẩm"].join(" → "));
    $("ms-principle").replaceChildren(list, add, flow);
  }

  // ---- detail groups, one per joint
  const form = $("bs-form");
  let bindings = [];
  function buildForm() {
    bindings = [];
    const group = (title, list, store, prefix) => {
      const g = el("details", "bs-group"); g.open = true; g.append(el("summary", "", title));
      list.forEach((f) => {
        const row = el("div", "bs-field" + (f.options ? " wide" : "")), lab = el("label", "", f.label); lab.htmlFor = prefix + f.k;
        const input = el(f.options ? "select" : "input"); input.id = prefix + f.k;
        if (f.options) f.options.forEach(([v, t]) => input.add(new Option(t, v)));
        else { input.type = "number"; input.step = "any"; }
        input.value = store[f.k]; if (f.options && !input.value) { input.value = f.def; store[f.k] = f.def; }
        input.addEventListener("input", () => { store[f.k] = input.value; render(); });
        row.append(lab, input); if (!f.options) row.append(el("span", "bs-unit", f.unit)); g.append(row);
        bindings.push({ f, input, store, row, title });
      });
      return g;
    };
    const name = (j, k) => "Khớp " + (k + 2) + " · " + KINDS[j.kind];
    form.replaceChildren(group(TOOL[0], TOOL[1], base, ""), ...chain.map((j, k) => group(name(j, k), fieldsFor(j.kind, k), j.v, "j" + k + "_")), group(GENERAL[0], GENERAL[1], base, ""));
  }
  function rebuild() { buildChain(); buildForm(); render(); }

  // [label, value, unit, formula]
  function card(title, rows, link) {
    const s = el("section", "bs-panel"); s.append(el("h2", "", title));
    const t = el("table", "bs-table"), body = el("tbody"); t.append(body);
    rows.filter(Boolean).forEach(([label, value, unit, f]) => {
      const tr = el("tr"), name = el("td", "", label), val = el("td", "", (typeof value === "number" ? n(value) : value) + (unit ? " " + unit : ""));
      if (f) { const b = el("button", "bs-help", "?"); b.type = "button"; b.setAttribute("aria-label", "Công thức: " + label); b.setAttribute("aria-expanded", "false"); const d = el("code", "ms-formula", f); d.hidden = true; b.addEventListener("click", () => { d.hidden = !d.hidden; b.setAttribute("aria-expanded", String(!d.hidden)); }); name.append(" ", b, d); }
      tr.append(name, val); body.append(tr);
    });
    const wrap = el("div", "bs-scroll"); wrap.append(t); s.append(wrap);
    if (link) { const a = el("a", "back-button", "Mở bảng tính chi tiết của trục này →"); a.href = link; a.target = "_blank"; a.rel = "noopener"; s.append(a); }
    return s;
  }
  const axisCard = (a, j) => card("Khớp " + a.no + " · Trục " + a.kind.toUpperCase(), [
    ["Total moving mass (khối lượng khớp này phải mang)", a.mass, "kg", `Mọi thứ bên trong ${n(a.carried)} kg + bàn trượt và gá ${n(Number(j.mass))} kg` + (a.chain ? ` + nửa xích ${n(a.chain.moving)} kg` : "")],
    a.chain && ["Cable chain length (chiều dài xích nhựa)", a.chain.L, "mm", `S ÷ 2 + π × R + 2 × bước mắt 33 mm (igus, đầu cố định ở giữa hành trình). Khối lượng cả xích ${n(a.chain.mass)} kg; lực cản ${n(a.chain.drag)} N đã cộng vào lực trục`],
    ["Acceleration (gia tốc)", a.a, "m/s²", "Vận tốc ÷ Thời gian tăng tốc (hành trình ngắn thì biên dạng tam giác)"],
    ["Max drive force (lực truyền động lớn nhất)", a.force, "N", a.kind === "z" ? "m × (g + a), cộng ma sát và phớt" : "m × a + lực ma sát, cản ray"],
    a.type === "cylinder" ? ["Required thrust (lực xylanh yêu cầu)", a.Freq, "N", "Lực ÷ hệ số tải η = " + a.sfUsed] : ["Motor speed (tốc độ motor)", a.nMotor, "rpm"],
    a.type !== "cylinder" && ["Required RMS torque (moment hiệu dụng)", a.Trms, "N·m", "Đã nhân hệ số an toàn"],
    a.type !== "cylinder" && ["Required peak torque (moment đỉnh)", a.Tpeak, "N·m", "Đã nhân hệ số an toàn"],
    a.type === "cylinder" && ["Impact energy (động năng cuối hành trình)", a.E, "J", "½ × m × (1.4 × vận tốc trung bình)². So với giảm chấn của xylanh"],
    ["Selected (cỡ đề xuất)", a.size, ""],
    a.motor && ["Motor (cỡ điển hình)", a.motor, ""],
    ["Move time (thời gian một hành trình)", a.time, "s"]
  ], a.link);

  // Inputs behind each check. Joint 1 is the holder; joint n >= 2 uses the prefix "j(n-2)_".
  const MOTOR_ROT = ["rRatio", "rTa", "rTime", "angle"], MOTOR_LIN = ["ratio", "screw", "v", "ta", "mass"];
  const SCREW_IDS = ["screw", "v", "stroke"], GUIDE_IDS = ["railSpan", "blockSpan", "offset", "height", "lifeReq"];
  const MARK = {
    pad: ["pads", "vac"], clamp: ["P", "mu", "etaClamp"], grip: ["fSel", "mu", "fingers", "sfGrip"],
    rt: ["tSel", "rTime"], rE: ["eAllow", "rTime"], thrust: ["P", "mass", "ta", "eta"],
    ncrit: SCREW_IDS, dn: SCREW_IDS, buckling: SCREW_IDS, static: SCREW_IDS, life: [...SCREW_IDS, "lifeReq"], gfs: GUIDE_IDS, glife: GUIDE_IDS
  };
  const markIds = (c) => {
    const rot = c.joint > 1 && chain[c.joint - 2]?.kind === "rot";
    const ids = MARK[c.key] || (rot ? MOTOR_ROT : MOTOR_LIN);
    // lifeReq is a general condition and has no joint prefix.
    return ids.map((id) => c.joint === 1 || id === "lifeReq" ? id : "j" + (c.joint - 2) + "_" + id);
  };
  function render() {
    const bad = [], values = new Map();
    const toNumbers = (store) => { if (!values.has(store)) values.set(store, { ...store }); return values.get(store); };
    bindings.forEach(({ f, input, store }) => { if (!f.options) toNumbers(store)[f.k] = Number(input.value); else toNumbers(store)[f.k] = input.value; });
    bindings.forEach(({ f, input, store, row, title }) => {
      const shown = !f.show || f.show(toNumbers(store));
      row.hidden = !shown;
      const v = Number(input.value);
      if (shown && !f.options && (input.value.trim() === "" || !Number.isFinite(v) || (f.min != null && v < f.min) || (f.max != null && v > f.max))) bad.push(title + " – " + f.label);
    });
    $("bs-error").hidden = !bad.length; $("bs-results").hidden = !!bad.length;
    if (bad.length) { $("bs-error").textContent = "Kiểm tra lại giá trị: " + bad.join("; "); window.h871MS = null; window.H871Mark([], null); return; }
    const p = { ...toNumbers(base), joints: chain.map((j) => ({ kind: j.kind, ...toNumbers(j.v) })) };
    p.together = p.together === "1";
    const r = C.compute(p); window.h871MS = { p, r };

    const fails = r.checks.filter((c) => !c.ok), verdict = $("bs-verdict");
    window.H871Mark(fails, markIds);
    verdict.classList.toggle("ng", !!fails.length);
    verdict.replaceChildren(el("strong", "", fails.length ? "KHÔNG ĐẠT – " + fails.length + " hạng mục" : "ĐẠT – tất cả " + r.checks.length + " điều kiện"));
    const ul = el("ul"); fails.forEach((c) => ul.append(el("li", "", c.label + ": " + c.hint))); r.warnings.forEach((w) => ul.append(el("li", "", "Lưu ý: " + w))); if (ul.children.length) verdict.append(ul);

    const t = r.tool;
    const tiles = [["Khớp 1 · lực kẹp / hút", t.F, t.type === "vacuum" ? "N (tổng)" : "N mỗi mặt"],
      ...r.joints.map((q) => q.kind === "rot" ? ["Khớp " + q.no + " · moment xoay", q.Treq, "N·m"] : ["Khớp " + q.no + " · lực trục " + q.kind.toUpperCase(), q.force, "N"]),
      ["Cycle time (chu kỳ)", r.cycle, "s"]];
    $("bs-tiles").replaceChildren(...tiles.map(([a, v, u]) => { const d = el("div", "bs-tile"); d.append(el("span", "", a), el("strong", "", n(v)), el("small", "", u)); return d; }));

    const vec = (v) => "(" + v.map((x) => n(Math.abs(x) < 0.005 ? 0 : x, 2)).join(", ") + ")";
    const acc = `g + gia tốc Z (${n(r.up)}), ngang (${n(r.side)}), xoay (${n(r.spin)})`;
    const cards = [card("Khớp 1 · " + (t.type === "vacuum" ? "Giác hút" : t.type === "clamp" ? "Xylanh kẹp" : "Tay kẹp"), [
      ["Carried head mass (cụm kẹp + sản phẩm)", r.mHead, "kg", `${n(p.mWork)} + ${n(p.mUnit)} + ${n(p.mAcc)}`],
      ["Worst acceleration on product, gồm g (gia tốc bất lợi nhất)", t.A, "m/s²", p.together ? "Cộng vectơ: " + acc : "Trường hợp lớn nhất của từng khớp: " + acc],
      t.type === "vacuum" ? ["Holding force (lực hút yêu cầu)", t.F, "N", t.method === "smc" ? `Khối lượng × g × S = ${n(p.mWork)} × 9.81 × ${n(t.sfUsed)} (cách SMC, không cộng gia tốc)` : `m × S × (a_kéo + a_trượt ÷ μ) = ${n(p.mWork)} × ${n(t.sfUsed)} × (${n(Math.max(0, t.worstAlong))} + ${n(t.worstAcross)} ÷ ${n(p.mu)}). a_kéo theo pháp tuyến pad, a_trượt trong mặt pad, gồm g`]
        : ["Force per contact face (lực kẹp mỗi mặt)", t.F, "N", `S × m × [a_ngang trục ÷ (số mặt × μ) + a_dọc trục] = ${n(t.sfUsed)} × ${n(p.mWork)} × [${n(t.worstAcross)} ÷ (${t.faces} × ${n(p.mu)}) + ${n(Math.abs(t.worstAlong))}]. Gia tốc gồm g, so với trục kẹp`],
      [t.type === "vacuum" ? "Pad normal as mounted (hướng pháp tuyến pad khi đặt)" : "Gripping axis as mounted (hướng trục kẹp khi đặt)", vec(t.setDir), "", "Thành phần (X, Y, Z) sau khi quay Rx, rồi Ry, rồi Rz"],
      [t.type === "vacuum" ? "Pad normal at worst pose (hướng pad lúc bất lợi nhất)" : "Gripping axis at worst pose (hướng trục kẹp lúc bất lợi nhất)", vec(t.worstDir), ""],
      t.worstPose.length && ["Worst rotary position (vị trí xoay bất lợi nhất)", t.worstPose.map((q) => "khớp " + q.no + ": " + n(q.angle, 0) + "°").join(", "), ""],
      ["Safety factor S (hệ số an toàn đang dùng)", t.sfUsed, ""],
      t.type === "vacuum" && [t.alt.method === "smc" ? "So sánh: lực theo cách SMC" : "So sánh: lực theo cách Schmalz", t.alt.F, "N", "Hai cách định nghĩa hệ số khác nhau, không trộn số của hãng này vào công thức hãng kia"],
      t.type === "clamp" && ["Cylinder bore (đường kính xylanh kẹp)", t.bore ? "Ø" + t.bore : "Vượt Ø200", "", "Tiết diện × Áp suất × Hiệu suất ≥ Lực kẹp"],
      t.type === "vacuum" && ["Pad diameter (đường kính giác hút)", t.d ? "Ø" + t.d : "Vượt Ø200", "", `d ≥ √[4F ÷ (số pad × π × độ chân không)] = ${n(t.dReq)} mm`]])];
    r.joints.forEach((rt, k) => {
      const j = p.joints[k];
      if (rt.kind !== "rot") { cards.push(axisCard(rt, j)); return; }
      cards.push(card("Khớp " + rt.no + " · " + (rt.type === "servo" ? "Xoay bằng servo" : "Cơ cấu xoay khí"), [
        ["Rotating mass (khối lượng quay)", rt.mass, "kg", "Sản phẩm + cụm kẹp + các khớp bên trong"],
        ["Moment of inertia J (quán tính)", rt.J * 1e4, "kg·cm²", "Σ m × [(A² + B²) ÷ 12 + r²]"],
        ["Gravity torque (moment trọng lực)", rt.Tg, "N·m", j.rAxis !== "vertical" ? "g × Σ(m × r), lấy tại vị trí tay đòn nằm ngang" : "Trục đứng: trọng lực không tạo moment quay"],
        ["Inertia torque (moment quán tính)", rt.Ta, "N·m", rt.type === "pneumatic" ? `J × α, α = 2θ ÷ t² = ${n(rt.alpha)} rad/s²` : `J × α, α = ${n(rt.alpha)} rad/s²`],
        ["Required torque (moment xoay yêu cầu)", rt.Treq, "N·m", rt.type === "pneumatic" ? `${n(j.ki)} × ${n(rt.Ta, 3)} + ${n(j.kr)} × ${n(rt.Tg, 3)} (hệ số theo cách chọn của SMC)` : `(T_trọng lực + T_quán tính) × ${n(rt.sfUsed)}, tại trục xoay`],
        ["Kinetic energy (động năng)", rt.E, "J", "½ × J × ω²"],
        ["Bearing moment load (moment uốn lên ổ trục xoay)", rt.bearing, "N·m", "m × g × độ nhô dọc trục. So với moment cho phép trong catalog"],
        rt.motor && ["Motor (cỡ điển hình)", rt.motor, ""], rt.motor && ["Motor peak torque (moment đỉnh motor)", rt.Tpeak, "N·m", "Đã nhân hệ số an toàn"]]));
    });
    // Which factor each stage uses, and why.
    const factors = [["Khớp 1 · " + (t.type === "vacuum" ? "giác hút" : "lực kẹp"), "S = " + n(t.sfUsed, 2), t.sfWhy],
      ...r.joints.map((q, k) => {
        const name = "Khớp " + q.no + " · " + (q.kind === "rot" ? "xoay" : "trục " + q.kind.toUpperCase()), j = p.joints[k];
        if (q.kind === "rot" && q.type === "pneumatic") return [name, "Ta × " + n(j.ki) + " + Tg × " + n(j.kr), j.rAxis !== "vertical" ? "Trục ngang: có moment trọng lực nên cộng phần Tg theo hệ số tải cản (SMC: 3–5), phần quán tính × 10 (SMC)." : "Trục đứng: Tg = 0, chỉ còn moment quán tính × 10 (SMC)."];
        return [name, (q.type === "cylinder" ? "η = " : "S = ") + n(q.sfUsed, 2), q.sfWhy];
      })];
    const why = el("section", "bs-panel"), tb = el("table", "bs-table ms-sf"), body = el("tbody"); why.append(el("h2", "", "Safety factors (hệ số an toàn theo trường hợp)"));
    factors.forEach((row) => { const tr = el("tr"); row.forEach((v) => tr.append(el("td", "", v))); body.append(tr); });
    tb.append(body); const wrap = el("div", "bs-scroll"); wrap.append(tb); why.append(wrap);
    $("ms-stages").replaceChildren(why, ...cards);

    $("bs-checks").replaceChildren(...r.checks.map((c) => { const tr = el("tr"); [c.label, n(c.value) + " " + c.unit, "≤ " + n(c.limit) + " " + c.unit, c.ok ? "Đạt" : "Không đạt"].forEach((v, i) => tr.append(el("td", i === 3 ? (c.ok ? "bs-ok" : "bs-ng") : "", v))); return tr; }));
    $("bs-phases").replaceChildren(...r.seq.map((q) => { const tr = el("tr"); tr.append(el("td", "", q.name), el("td", "", n(q.t, 2))); return tr; }));
    window.dispatchEvent(new CustomEvent("h871:mechanism"));
    try { localStorage.setItem(STORE, serialize()); } catch (e) {}
  }

  $("bs-reset").addEventListener("click", () => { reset(); history.replaceState(null, "", location.pathname); rebuild(); });
  $("bs-share").addEventListener("click", async (e) => {
    const url = location.origin + location.pathname + "#" + serialize(), b = e.currentTarget;
    try { await navigator.clipboard.writeText(url); b.textContent = "Đã sao chép"; } catch (err) { location.hash = serialize(); b.textContent = "Link ở thanh địa chỉ"; }
    setTimeout(() => (b.textContent = "Copy link (sao chép)"), 2000);
  });
  // Saved project sheets (tools/calc-sheets.js).
  window.h871Sheet = { kind: "mechanism", serialize, load: (q) => { restore(q); rebuild(); } };
  window.h871SheetBlocked = () => !window.h871MS;
  restore(); rebuild();
})();

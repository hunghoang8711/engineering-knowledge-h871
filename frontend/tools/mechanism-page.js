/* Form, results and per-stage formulas for the stacked mechanism simulator. */
(() => {
  "use strict";
  const C = window.H871Mech, B = window.H871Belt;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const n = (v, d) => v.toLocaleString("en-US", { maximumFractionDigits: d != null ? d : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2 });
  const STORE = "h871:mechanism";
  const num = (k, label, unit, def, min, max, show) => ({ k, label, unit, def, min, max, show });
  const sel = (k, label, def, options, show) => ({ k, label, def, options, show });
  const isPick = (p) => p.tool !== "vacuum", hasRot = (p) => p.rotary !== "none", air = (p) => p.rotary === "pneumatic", ele = (p) => p.rotary === "servo";
  const axis = (k, title, d) => {
    const on = (p) => p[k + "_type"] !== "none", is = (t) => (p) => p[k + "_type"] === t;
    return [title, [
      sel(k + "_type", "Drive type (loại truyền động)", d.type, [["none", "Không dùng tầng này"], ["screw", "Ball screw (vít me bi) + servo"], ["belt", "Timing belt (đai răng) + servo"], ["cylinder", "Air cylinder (xylanh khí)"]]),
      num(k + "_stroke", "Stroke (hành trình)", "mm", d.stroke, 1, 5000, on), num(k + "_v", "Max velocity (vận tốc lớn nhất)", "mm/s", d.v, 1, 5000, on),
      num(k + "_ta", "Accel time (thời gian tăng tốc)", "s", 0.2, 0.01, 10, on),
      num(k + "_mass", "Carriage + bracket mass (khối lượng bàn trượt và gá)", "kg", d.mass, 0, null, on),
      ...(k === "z" ? [num("z_body", "Z axis body + motor (thân trục Z và motor, trục X phải mang)", "kg", 6, 0, null, on)] : []),
      sel(k + "_screw", "Ball screw size (cỡ vít me)", "auto", [["auto", "Auto (nhỏ nhất đạt)"], ...Object.keys(C.SCREWS).map((s) => [s, s])], is("screw")),
      num(k + "_offset", "Load CG offset (trọng tâm tải lệch ngang so với bàn trượt)", "mm", d.offset, -2000, 2000, is("screw")),
      num(k + "_height", "Load CG height (trọng tâm tải cao so với block)", "mm", 100, 0, 2000, is("screw")),
      num(k + "_railSpan", "Rail spacing (khoảng cách 2 ray)", "mm", d.rail, 20, 2000, is("screw")), num(k + "_blockSpan", "Block spacing (khoảng cách 2 block)", "mm", 120, 20, 2000, is("screw")),
      sel(k + "_belt", "Belt profile (loại đai)", "S8M", Object.keys(B.BELTS).map((t) => [t, t]), is("belt")),
      num(k + "_z1", "Pulley teeth (số răng puly)", "răng", 24, 12, 100, is("belt")), num(k + "_ratio", "Gear ratio i (tỉ số giảm tốc)", "", 5, 1, 100, is("belt")),
      num(k + "_eta", "Cylinder load factor η (hệ số tải xylanh)", "", 0.5, 0.1, 1, is("cylinder"))
    ]];
  };
  const GROUPS = [
    ["1. Đầu kẹp và sản phẩm (end tool & product)", [
      sel("tool", "Holding method (cơ cấu giữ sản phẩm)", "gripper", [["gripper", "Air gripper (tay kẹp khí)"], ["clamp", "Clamp cylinder (xylanh kẹp ép vào ngàm cố định)"], ["vacuum", "Vacuum pad (giác hút)"]]),
      num("mWork", "Product mass (khối lượng sản phẩm)", "kg", 1.5, 0.001), num("wA", "Product size A, mặt quay (kích thước A)", "mm", 100, 0), num("wB", "Product size B, mặt quay (kích thước B)", "mm", 60, 0),
      num("mUnit", "Cylinder / gripper mass (khối lượng xylanh, tay kẹp)", "kg", 0.8, 0), num("mAcc", "Accessories (ngàm, gá, cảm biến, van, ống)", "kg", 0.5, 0),
      num("mu", "Friction coefficient μ (hệ số ma sát ngàm / pad)", "", 0.2, 0.05, 2), num("sfGrip", "Grip safety factor (hệ số an toàn kẹp)", "", 2, 1, 10),
      num("fingers", "Number of fingers (số ngón)", "", 2, 2, 6, (p) => p.tool === "gripper"), num("fSel", "Selected gripper force per finger (lực mỗi ngón của cỡ đang chọn)", "N", 100, 0, null, (p) => p.tool === "gripper"),
      num("etaClamp", "Clamp efficiency (hiệu suất xylanh kẹp)", "", 0.7, 0.1, 1, (p) => p.tool === "clamp"),
      num("pads", "Number of pads (số giác hút)", "", 4, 1, 100, (p) => p.tool === "vacuum"), num("vac", "Vacuum level (độ chân không)", "kPa", 60, 10, 90, (p) => p.tool === "vacuum"),
      num("P", "Air pressure (áp suất khí)", "MPa", 0.5, 0.1, 1), num("tGrip", "Clamp / release time (thời gian kẹp, nhả)", "s", 0.3, 0.05, 10)]],
    ["2. Khớp xoay (rotary joint)", [
      sel("rotary", "Rotary drive (cơ cấu xoay)", "pneumatic", [["none", "Không xoay"], ["pneumatic", "Pneumatic rotary actuator (cơ cấu xoay khí)"], ["servo", "Servo + gear reducer (servo và hộp giảm tốc)"]]),
      sel("rAxis", "Rotation case (trường hợp quay)", "horizontal", [["horizontal", "Trục nằm ngang: lật, gắp đứng sang ngang (chịu trọng lực)"], ["vertical", "Trục thẳng đứng: xoay trên mặt phẳng ngang"]], hasRot),
      num("angle", "Rotation angle (góc quay)", "°", 90, 1, 360, hasRot), num("rTime", "Rotation time (thời gian quay)", "s", 0.8, 0.05, 30, hasRot),
      num("rTa", "Accel time (thời gian tăng tốc khớp xoay)", "s", 0.2, 0.01, 10, ele), num("rRatio", "Reducer ratio (tỉ số hộp giảm tốc)", "", 50, 1, 500, ele),
      num("rWork", "Product CG distance from axis (trọng tâm sản phẩm đến trục quay)", "mm", 120, -2000, 2000, hasRot), num("rUnit", "Gripper CG distance from axis (trọng tâm tay kẹp đến trục)", "mm", 60, -2000, 2000, hasRot),
      num("uSize", "Gripper unit size (kích thước bao cụm kẹp)", "mm", 80, 0, 2000, hasRot),
      num("rOverhang", "Overhang along axis (trọng tâm nhô dọc trục xoay)", "mm", 50, 0, 2000, hasRot),
      num("mRot", "Rotary unit mass (khối lượng cơ cấu xoay và gá, trục ngoài phải mang)", "kg", 2, 0, null, hasRot),
      num("ki", "Inertia torque factor (hệ số moment quán tính)", "", 10, 1, 20, air), num("kr", "Gravity torque factor (hệ số moment trọng lực)", "", 5, 1, 20, air),
      num("tSel", "Selected actuator torque (moment của cỡ đang chọn, ở áp suất dùng)", "N·m", 20, 0, null, air), num("eAllow", "Allowable kinetic energy (động năng cho phép theo catalog)", "J", 0.5, 0, null, air)]],
    axis("z", "3. Trục đứng Z (vertical axis)", { type: "cylinder", stroke: 150, v: 300, mass: 1.5, offset: 80, rail: 80 }),
    axis("x", "4. Trục ngang X (horizontal axis)", { type: "screw", stroke: 600, v: 500, mass: 3, offset: 80, rail: 150 }),
    ["Điều kiện chung (design criteria)", [
      sel("together", "Motion sequence (trình tự chuyển động)", "0", [["0", "Lần lượt từng trục"], ["1", "Xoay và đi ngang cùng lúc (cộng gia tốc, an toàn hơn)"]]),
      num("sfMotor", "Motor safety factor (hệ số an toàn moment motor)", "", 1.5, 1, 5), num("lifeReq", "Required life (tuổi thọ yêu cầu)", "h", 20000, 1)]]
  ];
  const FIELDS = GROUPS.flatMap((g) => g[1]);
  const form = $("bs-form");
  form.replaceChildren(...GROUPS.map(([title, list]) => {
    const g = el("details", "bs-group"); g.open = true; g.append(el("summary", "", title));
    list.forEach((f) => {
      const row = el("div", "bs-field" + (f.options ? " wide" : "")), lab = el("label", "", f.label); lab.htmlFor = f.k;
      const input = el(f.options ? "select" : "input"); input.id = f.k;
      if (f.options) f.options.forEach(([v, t]) => input.add(new Option(t, v)));
      else { input.type = "number"; input.step = "any"; }
      input.value = f.def; row.append(lab, input); if (!f.options) row.append(el("span", "bs-unit", f.unit)); g.append(row);
    });
    return g;
  }));

  const serialize = () => new URLSearchParams(FIELDS.map((f) => [f.k, $(f.k).value])).toString();
  function restore() {
    let saved = location.hash.slice(1);
    if (!saved) { try { saved = localStorage.getItem(STORE) || ""; } catch (e) {} }
    const q = new URLSearchParams(saved);
    FIELDS.forEach((f) => { if (q.has(f.k)) { $(f.k).value = q.get(f.k); if (f.options && !$(f.k).value) $(f.k).value = f.def; } });
  }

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
  const axisCard = (title, a, p, k) => card(title, [
    ["Total moving mass (khối lượng trục phải mang)", a.mass, "kg", k === "z" ? "Sản phẩm + tay kẹp + phụ kiện + cơ cấu xoay + bàn trượt Z" : "Sản phẩm + tay kẹp + phụ kiện + cơ cấu xoay + toàn bộ trục Z + bàn trượt X"],
    ["Acceleration (gia tốc)", a.a, "m/s²", "Vận tốc ÷ Thời gian tăng tốc (hành trình ngắn thì biên dạng tam giác)"],
    ["Max drive force (lực truyền động lớn nhất)", a.force, "N", k === "z" ? "m × (g + a), cộng ma sát và phớt" : "m × a + lực ma sát, cản ray"],
    a.type === "cylinder" ? ["Required thrust (lực xylanh yêu cầu)", a.Freq, "N", "Lực ÷ hệ số tải η = " + p[k + "_eta"]] : ["Motor speed (tốc độ motor)", a.nMotor, "rpm"],
    a.type !== "cylinder" && ["Required RMS torque (moment hiệu dụng)", a.Trms, "N·m", "Đã nhân hệ số an toàn"],
    a.type !== "cylinder" && ["Required peak torque (moment đỉnh)", a.Tpeak, "N·m", "Đã nhân hệ số an toàn"],
    a.type === "cylinder" && ["Impact energy (động năng cuối hành trình)", a.E, "J", "½ × m × (1.4 × vận tốc trung bình)². So với giảm chấn của xylanh"],
    ["Selected (cỡ đề xuất)", a.size, ""],
    a.motor && ["Motor (cỡ điển hình)", a.motor, ""],
    ["Move time (thời gian một hành trình)", a.time, "s"]
  ], a.link);

  function render() {
    const p = {}, bad = [];
    FIELDS.forEach((f) => (p[f.k] = f.options ? $(f.k).value : Number($(f.k).value)));
    p.together = p.together === "1";
    FIELDS.forEach((f) => {
      const shown = !f.show || f.show(p);
      $(f.k).closest(".bs-field").hidden = !shown;
      if (shown && !f.options && ($(f.k).value.trim() === "" || !Number.isFinite(p[f.k]) || (f.min != null && p[f.k] < f.min) || (f.max != null && p[f.k] > f.max))) bad.push(f.label);
    });
    $("bs-error").hidden = !bad.length; $("bs-results").hidden = !!bad.length;
    if (bad.length) { $("bs-error").textContent = "Kiểm tra lại giá trị: " + bad.join("; "); window.h871MS = null; return; }
    const r = C.compute(p); window.h871MS = { p, r };

    const fails = r.checks.filter((c) => !c.ok), verdict = $("bs-verdict");
    verdict.classList.toggle("ng", !!fails.length);
    verdict.replaceChildren(el("strong", "", fails.length ? "KHÔNG ĐẠT – " + fails.length + " hạng mục" : "ĐẠT – tất cả " + r.checks.length + " điều kiện"));
    const ul = el("ul"); fails.forEach((c) => ul.append(el("li", "", c.label + ": " + c.hint))); r.warnings.forEach((w) => ul.append(el("li", "", "Lưu ý: " + w))); if (ul.children.length) verdict.append(ul);

    const t = r.tool, rt = r.rotary;
    const tiles = [["Grip / holding force", t.F, t.type === "vacuum" ? "N (tổng)" : "N mỗi mặt"], rt && ["Rotary torque (moment xoay yêu cầu)", rt.Treq, "N·m"], r.z && ["Z drive force", r.z.force, "N"], r.x && ["X drive force", r.x.force, "N"], ["Cycle time (chu kỳ)", r.cycle, "s"]].filter(Boolean);
    $("bs-tiles").replaceChildren(...tiles.map(([a, v, u]) => { const d = el("div", "bs-tile"); d.append(el("span", "", a), el("strong", "", n(v)), el("small", "", u)); return d; }));

    const cards = [card("1. Đầu kẹp (" + (t.type === "vacuum" ? "giác hút" : t.type === "clamp" ? "xylanh kẹp" : "tay kẹp") + ")", [
      ["Carried head mass (cụm kẹp + sản phẩm)", r.mHead, "kg", `${n(p.mWork)} + ${n(p.mUnit)} + ${n(p.mAcc)}`],
      ["Worst acceleration on product, gồm g (gia tốc bất lợi nhất)", t.A, "m/s²", p.together ? `√[(g + a_z + a_xoay)² + (a_x + a_xoay)²], a_z=${n(r.az)}, a_x=${n(r.ax)}, a_xoay=${n(Math.hypot(r.at, r.ac))}` : `max(g + a_z ; √(g² + a_x²) ; g + a_xoay), a_z=${n(r.az)}, a_x=${n(r.ax)}, a_xoay=${n(Math.hypot(r.at, r.ac))}`],
      t.type === "vacuum" ? ["Holding force (lực hút yêu cầu)", t.F, "N", t.flipped ? "(m ÷ μ) × A × S (giác hút bị lật đứng, Schmalz trường hợp III)" : "m × (g + a_đứng + a_ngang ÷ μ) × S (Schmalz trường hợp II)"]
        : ["Force per contact face (lực kẹp mỗi mặt)", t.F, "N", `S × m × A ÷ (số mặt × μ) = ${n(p.sfGrip)} × ${n(p.mWork)} × ${n(t.A)} ÷ (${t.faces} × ${n(p.mu)})`],
      t.type === "clamp" && ["Cylinder bore (đường kính xylanh kẹp)", t.bore ? "Ø" + t.bore : "Vượt Ø200", "", "Tiết diện × Áp suất × Hiệu suất ≥ Lực kẹp"],
      t.type === "vacuum" && ["Pad diameter (đường kính giác hút)", t.d ? "Ø" + t.d : "Vượt Ø200", "", `d ≥ √[4F ÷ (số pad × π × độ chân không)] = ${n(t.dReq)} mm`]])];
    if (rt) cards.push(card("2. Khớp xoay (" + (rt.type === "servo" ? "servo" : "xoay khí") + ")", [
      ["Rotating mass (khối lượng quay)", rt.mass, "kg", "Sản phẩm + tay kẹp + phụ kiện"],
      ["Moment of inertia J (quán tính)", rt.J * 1e4, "kg·cm²", "Σ m × [(A² + B²) ÷ 12 + r²]"],
      ["Gravity torque (moment trọng lực)", rt.Tg, "N·m", p.rAxis === "horizontal" ? "g × Σ(m × r), lấy tại vị trí tay đòn nằm ngang" : "Trục đứng: trọng lực không tạo moment quay"],
      ["Inertia torque (moment quán tính)", rt.Ta, "N·m", rt.type === "pneumatic" ? `J × α, α = 2θ ÷ t² = ${n(rt.alpha)} rad/s²` : `J × α, α = ${n(rt.alpha)} rad/s²`],
      ["Required torque (moment xoay yêu cầu)", rt.Treq, "N·m", rt.type === "pneumatic" ? `${n(p.ki)} × ${n(rt.Ta, 3)} + ${n(p.kr)} × ${n(rt.Tg, 3)} (hệ số theo cách chọn của SMC)` : `(T_trọng lực + T_quán tính) × ${n(p.sfMotor)}, tại trục xoay`],
      ["Kinetic energy (động năng)", rt.E, "J", "½ × J × ω²"],
      ["Bearing moment load (moment uốn lên ổ trục xoay)", rt.bearing, "N·m", "m × g × độ nhô dọc trục. So với moment cho phép trong catalog"],
      rt.motor && ["Motor (cỡ điển hình)", rt.motor, ""], rt.motor && ["Motor peak torque (moment đỉnh motor)", rt.Tpeak, "N·m", "Đã nhân hệ số an toàn"]]));
    if (r.z) cards.push(axisCard("3. Trục đứng Z", r.z, p, "z"));
    if (r.x) cards.push(axisCard("4. Trục ngang X", r.x, p, "x"));
    $("ms-stages").replaceChildren(...cards);

    $("bs-checks").replaceChildren(...r.checks.map((c) => { const tr = el("tr"); [c.label, n(c.value) + " " + c.unit, "≤ " + n(c.limit) + " " + c.unit, c.ok ? "Đạt" : "Không đạt"].forEach((v, i) => tr.append(el("td", i === 3 ? (c.ok ? "bs-ok" : "bs-ng") : "", v))); return tr; }));
    $("bs-phases").replaceChildren(...r.seq.map((q) => { const tr = el("tr"); tr.append(el("td", "", q.name), el("td", "", n(q.t, 2))); return tr; }));
    window.dispatchEvent(new CustomEvent("h871:mechanism"));
    try { localStorage.setItem(STORE, serialize()); } catch (e) {}
  }

  form.addEventListener("input", render);
  $("bs-reset").addEventListener("click", () => { FIELDS.forEach((f) => ($(f.k).value = f.def)); history.replaceState(null, "", location.pathname); render(); });
  $("bs-share").addEventListener("click", async (e) => {
    const url = location.origin + location.pathname + "#" + serialize(), b = e.currentTarget;
    try { await navigator.clipboard.writeText(url); b.textContent = "Đã sao chép"; } catch (err) { location.hash = serialize(); b.textContent = "Link ở thanh địa chỉ"; }
    setTimeout(() => (b.textContent = "Copy link (sao chép)"), 2000);
  });
  restore(); render();
})();

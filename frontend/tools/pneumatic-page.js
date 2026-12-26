/* Pneumatic calculator: form, locked results with "?" formulas, checks and charts for four tools. */
(() => {
  "use strict";
  const C = window.H871Pneu;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const n = (v, d) => typeof v === "string" ? v : !Number.isFinite(v) ? "∞" : v.toLocaleString("en-US", { maximumFractionDigits: d != null ? d : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2 });

  // field: [key, label, unit, default, min, max, hint] ; select: {k, label, def, options}
  const num = (k, label, unit, def, min, max, hint) => ({ k, label, unit, def, min, max, hint });
  const sel = (k, label, def, options, hint) => ({ k, label, def, options, hint });
  const out = (id, label, unit, v, deps, f, s) => ({ id, label, unit, v, deps, f, s });
  const chk = (label, value, limit, unit, ok, hint, min) => ({ label, value, limit, unit, ok, hint, min });

  const boreOptions = [["auto", "Auto (tự chọn bore nhỏ nhất đạt)"], ...Object.keys(C.BORES).map((b) => [b, "Ø" + b + " (ti Ø" + C.BORES[b] + ")"])];
  const padOptions = [["auto", "Auto (tự chọn pad nhỏ nhất đạt)"], ...C.PADS.map((d) => [String(d), "Ø" + d])];

  const TOOLS = {
    cylinder: {
      groups: [
        ["Load (tải trọng)", [
          num("m", "Load mass (khối lượng tải)", "kg", 20, 0), num("angle", "Tilt angle (góc nghiêng: 0 ngang, 90 đẩy lên)", "°", 0, -90, 90),
          num("mu", "Friction coefficient μ (hệ số ma sát)", "", 0.2, 0, null, ["Con lăn, ray bi 0.01–0.1; trượt kim loại 0.15–0.3; trên nhựa kỹ thuật 0.2–0.4.", [0.02, 0.2, 0.3]]),
          num("fExt", "External force (lực công tác khi đẩy ra)", "N", 0, -1e6)],
          ["Fe", "Fr"]],
        ["Motion & air (chuyển động và khí)", [
          num("P", "Operating pressure (áp suất làm việc)", "MPa", 0.5, 0.05, 1.6, ["Nhà máy thường cấp 0.5–0.6 MPa; nên tính với áp thấp nhất tại máy.", [0.4, 0.5, 0.6]]),
          num("stroke", "Stroke (hành trình)", "mm", 200, 1), num("te", "Extend time (thời gian đẩy ra)", "s", 1, 0.05), num("tr", "Retract time (thời gian rút về)", "s", 1, 0.05),
          num("rate", "Cycle rate (số chu kỳ mỗi phút)", "1/min", 10, 0.01), num("qty", "Cylinder quantity (số xylanh)", "", 1, 1),
          num("tubeId", "Tube inner diameter (đường kính trong ống)", "mm", 4, 0.5, null, ["Ống Ø6 ngoài thường có đường kính trong 4; Ø8 là 5–6; Ø10 là 6.5–8.", [4, 6, 8]]),
          num("tubeLen", "Tube length (chiều dài ống từ van tới xylanh)", "m", 2, 0)], []],
        ["Selection (chọn xylanh)", [
          sel("bore", "Bore size (đường kính xylanh)", "auto", boreOptions),
          num("eta", "Load ratio η (hệ số tải)", "", 0.5, 0.05, 1, ["Theo SMC: kẹp tĩnh ≤ 0.7; chuyển động ≤ 0.5; đẩy ngang có ray dẫn hướng ≤ 1.", [0.5, 0.7, 1]]),
          num("eAllow", "Allowable kinetic energy (động năng cho phép)", "J", 1, 0, null, ["Tra catalog theo bore và kiểu giảm chấn. Nhập 0 nếu dùng giảm chấn/stopper ngoài.", []])],
          ["FeReq", "FrReq", "dExact", "bore_", "Te", "Tr", "loadE", "E", "Q", "Qcomp", "Qvalve"]]
      ],
      calc: {
        Fe: out("Fe", "Load force, extend (lực cản khi đẩy ra)", "N", ({ r }) => r.Fe, ["m", "angle", "mu", "fExt"], "Khối lượng × g × sin(Góc) + Hệ số ma sát × Khối lượng × g × cos(Góc) + Lực công tác", ({ p, r }) => `${n(r.Fg)} + ${n(r.Ff)} + ${n(p.fExt)} = ${n(r.Fe)} N`),
        Fr: out("Fr", "Load force, retract (lực cản khi rút về)", "N", ({ r }) => r.Fr, ["m", "angle", "mu"], "− Khối lượng × g × sin(Góc) + Hệ số ma sát × Khối lượng × g × cos(Góc) (nếu âm lấy 0)", ({ r }) => `−${n(r.Fg)} + ${n(r.Ff)} → ${n(r.Fr)} N`),
        FeReq: out("FeReq", "Required thrust (lực đẩy lý thuyết yêu cầu)", "N", ({ r }) => r.FeReq, ["Fe", "eta"], "Lực cản khi đẩy ra ÷ Hệ số tải η", ({ p, r }) => `${n(r.Fe)} ÷ ${n(p.eta)} = ${n(r.FeReq)} N`),
        FrReq: out("FrReq", "Required pull (lực kéo lý thuyết yêu cầu)", "N", ({ r }) => r.FrReq, ["Fr", "eta"], "Lực cản khi rút về ÷ Hệ số tải η", ({ p, r }) => `${n(r.Fr)} ÷ ${n(p.eta)} = ${n(r.FrReq)} N`),
        dExact: out("dExact", "Required bore (đường kính yêu cầu)", "mm", ({ r }) => r.dExact, ["FeReq", "FrReq", "P"], "√(4 × Lực yêu cầu ÷ (π × Áp suất)), lấy giá trị lớn hơn; khi chọn cỡ có trừ thêm tiết diện ti lúc rút", ({ p, r }) => `√(4 × ${n(Math.max(r.FeReq, r.FrReq))} ÷ (π × ${n(p.P)})) = ${n(r.dExact)} mm`),
        bore_: out("bore_", "Selected bore (bore đang dùng)", "mm", ({ r }) => "Ø" + r.bore, ["dExact", "bore"], "Auto: cỡ tiêu chuẩn nhỏ nhất đủ lực cả hai chiều", ({ r }) => `Ø${r.bore}, ti Ø${r.rod}`),
        Te: out("Te", "Theoretical thrust (lực đẩy của xylanh chọn)", "N", ({ r }) => r.Te, ["bore_", "P"], "π × Bore² ÷ 4 × Áp suất", ({ p, r }) => `π × ${r.bore}² ÷ 4 × ${n(p.P)} = ${n(r.Te)} N`),
        Tr: out("Tr", "Theoretical pull (lực kéo của xylanh chọn)", "N", ({ r }) => r.Tr, ["bore_", "P"], "π × (Bore² − Ti²) ÷ 4 × Áp suất", ({ p, r }) => `π × (${r.bore}² − ${r.rod}²) ÷ 4 × ${n(p.P)} = ${n(r.Tr)} N`),
        loadE: out("loadE", "Actual load ratio (hệ số tải thực tế)", "", ({ r }) => Math.max(r.loadE, r.loadR), ["Fe", "Te", "Fr", "Tr"], "Lực cản ÷ Lực lý thuyết, lấy chiều lớn hơn", ({ r }) => `đẩy ${n(r.loadE)} ; kéo ${n(r.loadR)}`),
        E: out("E", "Kinetic energy (động năng cuối hành trình)", "J", ({ r }) => r.E, ["m", "stroke", "te", "tr"], "½ × Khối lượng × V² , V = 1.4 × Hành trình ÷ Thời gian ngắn nhất", ({ p, r }) => `½ × ${n(p.m)} × ${n(r.vMax / 1000, 3)}² = ${n(r.E, 3)} J`),
        Q: out("Q", "Air consumption (lượng khí tiêu thụ)", "L/min ANR", ({ r }) => r.Q, ["bore_", "stroke", "P", "tubeId", "tubeLen", "rate", "qty"], "[ (Diện tích đẩy + Diện tích kéo) × Hành trình × (P + 0.101) ÷ 0.101 + Thể tích 2 đường ống × P ÷ 0.101 ] × Số chu kỳ × Số xylanh", ({ p, r }) => `(${n(r.qCyl, 3)} + ${n(r.qPipe, 3)}) L × ${n(p.rate)} × ${n(p.qty)} = ${n(r.Q)} L/min`),
        Qcomp: out("Qcomp", "Compressor capacity (lưu lượng máy nén nên có)", "L/min ANR", ({ r }) => r.Qcomp, ["Q"], "Lượng khí tiêu thụ × 1.4 (theo SMC)", ({ r }) => `${n(r.Q)} × 1.4 = ${n(r.Qcomp)}`),
        Qvalve: out("Qvalve", "Peak flow per cylinder (lưu lượng tức thời để chọn van)", "L/min ANR", ({ r }) => r.Qvalve, ["bore_", "stroke", "P", "te", "tr"], "Diện tích piston × Hành trình × (P + 0.101) ÷ 0.101 ÷ Thời gian × 60", ({ r }) => `${n(r.Qvalve)} L/min`)
      },
      tiles: ["dExact", "bore_", "Te", "loadE", "E", "Q", "Qcomp", "Qvalve"],
      checks: (p, r) => [
        chk("Thrust (lực đẩy ra)", r.Te, r.FeReq, "N", r.Te >= r.FeReq, "Tăng bore hoặc áp suất", true),
        chk("Pull (lực rút về)", r.Tr, r.FrReq, "N", r.Tr >= r.FrReq, "Tăng bore hoặc áp suất", true),
        ...(p.eAllow > 0 ? [chk("Kinetic energy (động năng)", r.E, p.eAllow, "J", r.E <= p.eAllow, "Giảm tốc độ, tăng bore hoặc dùng giảm chấn ngoài")] : []),
        chk("Cycle time (thời gian đẩy + rút)", p.te + p.tr, r.period, "s", p.te + p.tr <= r.period, "Giảm số chu kỳ hoặc tăng tốc độ")
      ],
      formulasNote: "Giả thiết: xylanh tác động kép; ti điển hình theo bore; động năng tính với tốc độ va chạm 1.4 lần tốc độ trung bình; chưa kiểm tra uốn dọc ti và tải ngang lên ti."
    },

    vacuum: {
      groups: [
        ["Workpiece & motion (phôi và chuyển động)", [
          num("m", "Workpiece mass (khối lượng phôi)", "kg", 5, 0.001),
          sel("lcase", "Load case (trường hợp tải)", "2", [["1", "I – pad nằm ngang, nâng thẳng đứng"], ["2", "II – pad nằm ngang, di chuyển ngang"], ["3", "III – pad thẳng đứng, nâng lên"]]),
          num("vz", "Lift velocity (vận tốc nâng)", "mm/s", 500, 0), num("tz", "Lift accel time (thời gian tăng tốc nâng)", "s", 0.3, 0.02),
          num("vh", "Transfer velocity (vận tốc di chuyển ngang)", "mm/s", 1000, 0), num("th", "Transfer accel time (thời gian tăng tốc ngang)", "s", 0.3, 0.02)],
          ["av", "ah"]],
        ["Pad & vacuum (giác hút và chân không)", [
          num("vac", "Vacuum pressure (áp chân không)", "kPa", 60, 1, 99, ["Phôi kín khí thường dùng 60–70 kPa (ejector); phôi xốp chỉ đạt 20–40 kPa.", [40, 60, 70]]),
          num("n", "Number of pads (số pad)", "pcs", 4, 1), sel("pad", "Pad diameter (đường kính pad)", "auto", padOptions),
          num("mu", "Friction coefficient μ (hệ số ma sát)", "", 0.5, 0.05, 2, ["Theo Schmalz: bề mặt ướt 0.2–0.3; gỗ, kim loại, kính, đá 0.5; nhám 0.6; dính dầu 0.1–0.3. Nên thử thực tế.", [0.2, 0.5, 0.6]]),
          num("sf", "Safety factor S (hệ số an toàn)", "", 2, 1, null, ["Schmalz: tối thiểu 1.5 với phôi nhẵn, kín; ≥ 2 với phôi xốp, nhám, dính dầu. Tay quay, đảo phôi nên 4.", [1.5, 2, 4]])],
          ["F", "dReq", "d_", "Fpad", "total", "nReq"]]
      ],
      calc: {
        av: out("av", "Lift acceleration (gia tốc nâng)", "m/s²", ({ r }) => r.av, ["vz", "tz"], "Vận tốc nâng ÷ Thời gian tăng tốc", ({ p, r }) => `${n(p.vz / 1000)} ÷ ${n(p.tz)} = ${n(r.av)} m/s²`),
        ah: out("ah", "Transfer acceleration (gia tốc ngang)", "m/s²", ({ r }) => r.ah, ["vh", "th"], "Vận tốc ngang ÷ Thời gian tăng tốc", ({ p, r }) => `${n(p.vh / 1000)} ÷ ${n(p.th)} = ${n(r.ah)} m/s²`),
        F: out("F", "Required holding force (lực giữ yêu cầu)", "N", ({ r }) => r.F, ["m", "av", "ah", "mu", "sf", "lcase"], "I: m × (g + a_nâng) × S ; II: m × (g + a_ngang ÷ μ) × S ; III: (m ÷ μ) × (g + a_nâng) × S", ({ p, r }) => p.lcase === "1" ? `${n(p.m)} × (9.81 + ${n(r.av)}) × ${n(p.sf)} = ${n(r.F)} N` : p.lcase === "2" ? `${n(p.m)} × (9.81 + ${n(r.ah)} ÷ ${n(p.mu)}) × ${n(p.sf)} = ${n(r.F)} N` : `(${n(p.m)} ÷ ${n(p.mu)}) × (9.81 + ${n(r.av)}) × ${n(p.sf)} = ${n(r.F)} N`),
        dReq: out("dReq", "Required pad diameter (đường kính pad yêu cầu)", "mm", ({ r }) => r.dReq, ["F", "n", "vac"], "√(4 × Lực giữ ÷ (Số pad × π × Áp chân không))", ({ p, r }) => `√(4 × ${n(r.F)} ÷ (${n(p.n)} × π × ${n(p.vac / 1000, 3)})) = ${n(r.dReq)} mm`),
        d_: out("d_", "Selected pad (pad đang dùng)", "mm", ({ r }) => "Ø" + r.d, ["dReq", "pad"], "Auto: cỡ tiêu chuẩn nhỏ nhất ≥ đường kính yêu cầu", ({ r }) => `Ø${r.d}`),
        Fpad: out("Fpad", "Force per pad (lực hút 1 pad)", "N", ({ r }) => r.Fpad, ["d_", "vac"], "Áp chân không × π × D² ÷ 4", ({ p, r }) => `${n(p.vac / 1000, 3)} × π × ${r.d}² ÷ 4 = ${n(r.Fpad)} N`),
        total: out("total", "Total holding force (tổng lực hút)", "N", ({ r }) => r.total, ["Fpad", "n"], "Lực hút 1 pad × Số pad", ({ p, r }) => `${n(r.Fpad)} × ${n(p.n)} = ${n(r.total)} N`),
        nReq: out("nReq", "Required number of pads (số pad cần với cỡ này)", "pcs", ({ r }) => r.nReq, ["F", "Fpad"], "Làm tròn lên (Lực giữ yêu cầu ÷ Lực hút 1 pad)", ({ r }) => `${n(r.F)} ÷ ${n(r.Fpad)} → ${r.nReq}`)
      },
      tiles: ["F", "d_", "Fpad", "total", "nReq"],
      checks: (p, r) => [
        chk("Holding force (lực giữ)", r.total, r.F, "N", r.total >= r.F, "Tăng cỡ pad, số pad hoặc áp chân không", true),
        chk("Pad size available (cỡ pad tiêu chuẩn)", r.dReq, C.PADS[C.PADS.length - 1], "mm", !!r.pick, "Tăng số pad")
      ],
      formulasNote: "Giả thiết: tải chia đều cho các pad và trọng tâm nằm giữa cụm pad; chưa tính moment lật, rò khí và thời gian tạo chân không."
    },

    gripper: {
      groups: [
        ["Workpiece & motion (phôi và chuyển động)", [
          num("m", "Workpiece mass (khối lượng phôi và tool kẹp kèm theo)", "kg", 2.5, 0.001),
          num("v", "Velocity (vận tốc di chuyển)", "mm/s", 400, 0), num("t", "Accel time (thời gian tăng tốc)", "s", 0.5, 0.02)],
          ["a"]],
        ["Gripper (tay kẹp)", [
          sel("grip", "Grip type (kiểu kẹp)", "friction", [["friction", "Friction grip (kẹp giữ bằng ma sát)"], ["form", "Form fit (ngàm đỡ dưới phôi)"]]),
          num("n", "Number of fingers (số ngón kẹp)", "", 2, 2, 6),
          num("mu", "Friction coefficient μ (hệ số ma sát)", "", 0.2, 0.05, 2, ["SMC thường lấy 0.1–0.2 giữa ngàm và phôi.", [0.1, 0.2, 0.5]]),
          num("sf", "Safety factor (hệ số an toàn)", "", 4, 1, null, ["SMC: a = 4 cho vận chuyển thông thường; gia tốc lớn hoặc va đập lấy cao hơn.", [3, 4, 6]]),
          num("fSel", "Gripper force per finger (lực kẹp mỗi ngón của tay kẹp chọn)", "N", 300, 0, null, ["Tra đồ thị catalog theo áp suất cấp và khoảng cách điểm kẹp.", []])],
          ["F", "Fstatic", "multiple", "margin"]]
      ],
      calc: {
        a: out("a", "Acceleration (gia tốc)", "m/s²", ({ r }) => r.a, ["v", "t"], "Vận tốc ÷ Thời gian tăng tốc", ({ p, r }) => `${n(p.v / 1000)} ÷ ${n(p.t)} = ${n(r.a)} m/s²`),
        F: out("F", "Required grip force per finger (lực kẹp yêu cầu mỗi ngón)", "N", ({ r }) => r.F, ["sf", "m", "a", "n", "mu", "grip"], "Hệ số an toàn × Khối lượng × (g + a) ÷ (Số ngón × μ). Ngàm đỡ: bỏ μ", ({ p, r }) => `${n(p.sf)} × ${n(p.m)} × (9.81 + ${n(r.a)}) ÷ (${n(p.n)}${p.grip === "friction" ? " × " + n(p.mu) : ""}) = ${n(r.F)} N`),
        Fstatic: out("Fstatic", "Static minimum (lực tối thiểu khi đứng yên)", "N", ({ r }) => r.Fstatic, ["m", "n", "mu", "grip"], "Khối lượng × g ÷ (Số ngón × μ)", ({ r }) => `${n(r.Fstatic)} N, chưa có hệ số an toàn`),
        multiple: out("multiple", "Force / weight ratio (bội số so với trọng lượng phôi)", "lần", ({ r }) => r.multiple, ["F", "m"], "Lực kẹp yêu cầu ÷ Trọng lượng phôi (SMC khuyến nghị 10–20 lần với kẹp ma sát)", ({ r }) => `${n(r.multiple)} lần`),
        margin: out("margin", "Force margin (tỉ lệ dư lực)", "lần", ({ r }) => r.margin, ["fSel", "F"], "Lực kẹp của tay kẹp chọn ÷ Lực yêu cầu", ({ p, r }) => `${n(p.fSel)} ÷ ${n(r.F)} = ${n(r.margin)}`)
      },
      tiles: ["F", "Fstatic", "multiple", "margin"],
      checks: (p, r) => [chk("Grip force per finger (lực kẹp mỗi ngón)", p.fSel, r.F, "N", p.fSel >= r.F, "Chọn tay kẹp lớn hơn, tăng μ hoặc giảm gia tốc", true)],
      formulasNote: "Giả thiết: trọng tâm phôi nằm giữa các ngón; chưa kiểm tra moment tại ngón khi điểm kẹp xa và tải đỡ cho phép của ray ngón."
    },

    rotary: {
      groups: [
        ["Load (tải quay)", [
          sel("shape", "Load shape (dạng tải)", "point", [["point", "Point mass (khối lượng tập trung)"], ["disc", "Disc (đĩa tròn)"], ["plate", "Rectangular plate (tấm chữ nhật)"]]),
          num("m", "Mass (khối lượng)", "kg", 2, 0.001), num("r", "CG radius r (khoảng cách trọng tâm tới trục quay)", "mm", 150, 0),
          num("D", "Disc diameter (đường kính đĩa)", "mm", 200, 0), num("a", "Plate length (chiều dài tấm)", "mm", 200, 0), num("b", "Plate width (chiều rộng tấm)", "mm", 100, 0),
          sel("axis", "Rotation axis (trục quay)", "vertical", [["vertical", "Vertical (trục đứng, không chịu trọng lực)"], ["horizontal", "Horizontal (trục ngang, có moment trọng lực)"]])],
          ["J"]],
        ["Motion & actuator (chuyển động và cơ cấu xoay)", [
          num("angle", "Rotation angle (góc quay)", "°", 180, 1, 360), num("t", "Rotation time (thời gian quay)", "s", 1.5, 0.05),
          num("ki", "Inertial load factor (hệ số cho tải quán tính)", "", 10, 1, null, ["Catalog SMC: T = Ta × 10 cho tải quán tính.", [10]]),
          num("kr", "Resistance load factor (hệ số cho tải trọng lực)", "", 5, 1, null, ["Catalog SMC: 3–5 cho tải cản (trọng lực, ma sát).", [3, 5]]),
          num("tSel", "Actuator torque (moment của cơ cấu xoay chọn)", "N·m", 10, 0, null, ["Tra catalog theo áp suất làm việc.", []]),
          num("eAllow", "Allowable kinetic energy (động năng cho phép)", "J", 0.5, 0, null, ["Tra catalog; loại có giảm chấn ngoài cho phép lớn hơn nhiều.", []])],
          ["alpha", "omega", "Ta", "Tg", "Treq", "E"]]
      ],
      calc: {
        J: out("J", "Moment of inertia (moment quán tính)", "kg·m²", ({ r }) => r.J, ["shape", "m", "r", "D", "a", "b"], "Tập trung: m × r² ; Đĩa: m × (D/2)² ÷ 2 + m × r² ; Tấm: m × (a² + b²) ÷ 12 + m × r²", ({ r }) => `${n(r.J, 5)} kg·m²`),
        alpha: out("alpha", "Angular acceleration (gia tốc góc)", "rad/s²", ({ r }) => r.alpha, ["angle", "t"], "2 × Góc quay (rad) ÷ Thời gian² (tăng tốc đều tới cữ chặn)", ({ p, r }) => `2 × ${n(r.th, 3)} ÷ ${n(p.t)}² = ${n(r.alpha)}`),
        omega: out("omega", "End angular velocity (vận tốc góc cuối)", "rad/s", ({ r }) => r.omega, ["angle", "t"], "2 × Góc quay ÷ Thời gian", ({ p, r }) => `2 × ${n(r.th, 3)} ÷ ${n(p.t)} = ${n(r.omega)}`),
        Ta: out("Ta", "Inertial torque Ta (moment quán tính lực)", "N·m", ({ r }) => r.Ta, ["J", "alpha"], "Moment quán tính × Gia tốc góc", ({ r }) => `${n(r.J, 5)} × ${n(r.alpha)} = ${n(r.Ta, 3)}`),
        Tg: out("Tg", "Gravity torque Tg (moment trọng lực)", "N·m", ({ r }) => r.Tg, ["axis", "m", "r"], "Trục ngang: m × g × r ; trục đứng: 0", ({ r }) => `${n(r.Tg, 3)} N·m`),
        Treq: out("Treq", "Required torque (moment yêu cầu)", "N·m", ({ r }) => r.Treq, ["Ta", "Tg", "ki", "kr"], "Hệ số quán tính × Ta + Hệ số tải cản × Tg", ({ p, r }) => `${n(p.ki)} × ${n(r.Ta, 3)} + ${n(p.kr)} × ${n(r.Tg, 3)} = ${n(r.Treq)} N·m`),
        E: out("E", "Kinetic energy (động năng)", "J", ({ r }) => r.E, ["J", "omega"], "½ × Moment quán tính × Vận tốc góc²", ({ r }) => `½ × ${n(r.J, 5)} × ${n(r.omega)}² = ${n(r.E, 3)} J`)
      },
      tiles: ["J", "alpha", "Ta", "Treq", "E"],
      checks: (p, r) => [
        chk("Torque (moment)", p.tSel, r.Treq, "N·m", p.tSel >= r.Treq, "Chọn cơ cấu xoay lớn hơn hoặc tăng thời gian quay", true),
        chk("Kinetic energy (động năng)", r.E, p.eAllow, "J", r.E <= p.eAllow, "Tăng thời gian quay hoặc dùng giảm chấn ngoài")
      ],
      formulasNote: "Công thức theo tài liệu chọn cơ cấu xoay của SMC; chưa kiểm tra tải dọc trục và moment uốn lên trục quay."
    }
  };

  const STORE = "h871:pneumatic:";
  const form = $("bs-form");
  let tool = "cylinder", open = null;
  const fields = () => TOOLS[tool].groups.flatMap((g) => g[1]);
  const fieldOf = (id) => $(TOOLS[tool].calc[id] ? "c-" + id : id)?.closest(".bs-field");
  const helpButton = (id, label) => { const b = el("button", "bs-help", "?"); b.type = "button"; b.dataset.explain = id; b.setAttribute("aria-label", "Giải thích: " + label); b.setAttribute("aria-expanded", "false"); return b; };

  function build() {
    open = null;
    form.replaceChildren(...TOOLS[tool].groups.map(([title, inputs, calcs]) => {
      const g = el("details", "bs-group"); g.open = true; g.append(el("summary", "", title));
      inputs.forEach((f) => {
        const row = el("div", "bs-field" + (f.options ? " wide" : "")), name = el("span"), lab = el("label", "", f.label + " ");
        lab.htmlFor = f.k; name.append(lab); if (f.hint) name.append(helpButton(f.k, f.label));
        let input;
        if (f.options) { input = el("select"); f.options.forEach(([v, t]) => input.add(new Option(t, v))); row.append(name, input); }
        else { input = el("input"); input.type = "number"; input.step = "any"; input.min = f.min; if (f.max != null) input.max = f.max; row.append(name, input, el("span", "bs-unit", f.unit)); }
        input.id = f.k; input.value = f.def; g.append(row);
      });
      calcs.forEach((id) => {
        const c = TOOLS[tool].calc[id], row = el("div", "bs-field bs-locked"), name = el("span");
        name.append(el("span", "", c.label + " "), helpButton(id, c.label));
        const o = el("output", "bs-calc", "—"); o.id = "c-" + id;
        row.append(name, o, el("span", "bs-unit", c.unit)); g.append(row);
      });
      return g;
    }));
  }

  const serialize = () => new URLSearchParams([["tool", tool], ...fields().map((f) => [f.k, $(f.k).value])]).toString();
  function restore(query) {
    const q = new URLSearchParams(query);
    fields().forEach((f) => { if (q.has(f.k)) $(f.k).value = q.get(f.k); });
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

  function render() {
    const T = TOOLS[tool], { p, bad } = read(), err = $("bs-error");
    err.hidden = !bad.length; $("bs-results").hidden = !!bad.length;
    if (bad.length) { err.textContent = "Kiểm tra lại giá trị: " + bad.join("; "); window.h871PN = null; return; }
    const r = C[tool](p), state = { p, r };
    window.h871PN = { tool, p, r };
    Object.values(T.calc).forEach((c) => { const o = $("c-" + c.id); if (o) o.textContent = n(c.v(state)); });
    const checks = T.checks(p, r), fails = checks.filter((c) => !c.ok);
    const verdict = $("bs-verdict"); verdict.classList.toggle("ng", !!fails.length);
    verdict.replaceChildren(el("strong", "", fails.length ? "KHÔNG ĐẠT – " + fails.length + " hạng mục" : "ĐẠT – tất cả " + checks.length + " điều kiện"));
    if (fails.length) { const ul = el("ul"); fails.forEach((c) => ul.append(el("li", "", c.label + ": " + c.hint))); verdict.append(ul); }
    $("bs-tiles").replaceChildren(...T.tiles.map((id) => {
      const c = T.calc[id], t = el("div", "bs-tile"), name = el("span", "", c.label + " ");
      name.append(helpButton(id, c.label)); t.append(name, el("strong", "", n(c.v(state))), el("small", "", c.unit)); return t;
    }));
    $("bs-checks").replaceChildren(...checks.map((c) => {
      const tr = el("tr");
      [c.label, n(c.value) + " " + c.unit, (c.min ? "≥ " : "≤ ") + n(c.limit) + " " + c.unit].forEach((x) => tr.append(el("td", "", x)));
      tr.append(el("td", c.ok ? "bs-ok" : "bs-ng", c.ok ? "Đạt" : "Không đạt")); return tr;
    }));
    $("pn-note").textContent = T.formulasNote;
    if (open) { const box = fieldOf(open)?.querySelector(".bs-explain"); if (box && T.calc[open]) fill(box, open); }
    window.dispatchEvent(new CustomEvent("h871:pneumatic"));
    try { localStorage.setItem(STORE + tool, serialize()); localStorage.setItem(STORE + "tool", tool); } catch (e) {}
  }

  function close() {
    document.querySelectorAll(".bs-explain").forEach((x) => x.remove());
    document.querySelectorAll(".bs-hl,.bs-hl-soft,.bs-hl-target").forEach((x) => x.classList.remove("bs-hl", "bs-hl-soft", "bs-hl-target"));
    document.querySelectorAll(".bs-help[aria-expanded=true]").forEach((x) => x.setAttribute("aria-expanded", "false"));
    open = null;
  }
  function fill(box, id) {
    box.replaceChildren();
    const c = TOOLS[tool].calc[id];
    if (c) {
      box.append(el("div", "", "= " + c.f));
      if (window.h871PN) box.append(el("code", "", c.s(window.h871PN)));
      box.append(el("small", "", "Ô tô vàng đậm: dùng trực tiếp. Viền vàng nhạt: thông số gốc của giá trị trung gian."));
      return;
    }
    const [text, chips] = fields().find((f) => f.k === id).hint;
    box.append(el("div", "", "Gợi ý: " + text));
    const bar = el("div", "bs-chips");
    chips.forEach((v) => {
      const b = el("button", "", String(v)); b.type = "button";
      b.addEventListener("click", () => { $(id).value = v; $(id).dispatchEvent(new Event("input", { bubbles: true })); });
      bar.append(b);
    });
    box.append(bar);
  }
  function leaves(id, set) { const calc = TOOLS[tool].calc; calc[id].deps.forEach((d) => (calc[d] ? leaves(d, set) : set.add(d))); return set; }
  function show(id, scroll) {
    const same = open === id; close(); if (same && !scroll) return;
    const row = fieldOf(id); if (!row) return;
    open = id;
    const box = el("div", "bs-explain"); fill(box, id); row.append(box);
    row.querySelector(".bs-help").setAttribute("aria-expanded", "true");
    const calc = TOOLS[tool].calc;
    if (calc[id]) {
      row.classList.add("bs-hl-target");
      const direct = new Set(calc[id].deps);
      direct.forEach((d) => fieldOf(d)?.classList.add("bs-hl"));
      leaves(id, new Set()).forEach((d) => { if (!direct.has(d)) fieldOf(d)?.classList.add("bs-hl-soft"); });
    }
    row.closest("details").open = true;
    if (scroll) row.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function switchTool(next, query) {
    tool = TOOLS[next] ? next : "cylinder";
    document.querySelectorAll("[data-tool]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tool === tool)));
    build();
    let saved = query;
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
  form.addEventListener("input", render);
  $("bs-reset").addEventListener("click", () => { close(); fields().forEach((f) => ($(f.k).value = f.def)); history.replaceState(null, "", location.pathname); render(); });
  $("bs-share").addEventListener("click", async (e) => {
    const url = location.origin + location.pathname + "#" + serialize(), b = e.currentTarget;
    try { await navigator.clipboard.writeText(url); b.textContent = "Đã sao chép"; } catch (err) { location.hash = serialize(); b.textContent = "Link ở thanh địa chỉ"; }
    setTimeout(() => (b.textContent = "Copy link (sao chép)"), 2000);
  });

  const hash = location.hash.slice(1);
  let first = new URLSearchParams(hash).get("tool");
  if (!first) { try { first = localStorage.getItem(STORE + "tool"); } catch (e) {} }
  switchTool(first, hash);
})();

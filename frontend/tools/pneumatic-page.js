/* Pneumatic calculator: form, locked results with "?" formulas, checks and charts for four tools. */
(() => {
  "use strict";
  const C = window.H871Pneu, SF = window.H871Safety;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const n = (v, d) => typeof v === "string" ? v : !Number.isFinite(v) ? "∞" : v.toLocaleString("en-US", { maximumFractionDigits: d != null ? d : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2 });

  // field: [key, label, unit, default, min, max, hint] ; select: {k, label, def, options}
  const num = (k, label, unit, def, min, max, hint) => ({ k, label, unit, def, min, max, hint });
  const sel = (k, label, def, options, hint) => ({ k, label, def, options, hint });
  const out = (id, label, unit, v, deps, f, s) => ({ id, label, unit, v, deps, f, s });
  const chk = (label, value, limit, unit, ok, hint, min) => ({ label, value, limit, unit, ok, hint, min });
  // Input-column rows behind a check (computed rows first), used to highlight failures.
  const at = (ids, c) => ({ ...c, at: ids });

  const boreOptions = [["auto", "Auto (tự chọn bore nhỏ nhất đạt)"], ...Object.keys(C.BORES).map((b) => [b, "Ø" + b + " (ti Ø" + C.BORES[b] + ")"])];
  const padOptions = [["auto", "Auto (tự chọn pad nhỏ nhất đạt)"], ...C.PADS.map((d) => [String(d), "Ø" + d])];

  // Typical dry-friction reference values; test the real surfaces before relying on them.
  const JAWMU = [[0.1, "thép – thép dính dầu"], [0.15, "thép – thép khô"], [0.18, "thép – nhôm"], [0.2, "thép – POM, nylon"], [0.35, "ngàm khía nhám – thép"], [0.4, "urethane – nhựa"], [0.5, "cao su – thép, nhôm"], [0.6, "cao su – kính khô"]];
  const SLIDE = [[0.01, "ray bi"], [0.05, "con lăn"], [0.1, "thép – đồng có dầu"], [0.15, "thép – thép khô, UHMW"], [0.2, "thép – POM, nhôm"], [0.3, "gỗ – thép"], [0.4, "carton – băng PVC"], [0.6, "cao su – thép"]];
  const PADMU = [[0.1, "dính dầu"], [0.25, "bề mặt ướt"], [0.5, "kim loại, kính, gỗ, đá"], [0.6, "bề mặt nhám"]];

  const TOOLS = {
    cylinder: {
      groups: [
        ["Load (tải trọng)", [
          num("m", "Load mass (khối lượng tải)", "kg", 20, 0), num("angle", "Tilt angle (góc nghiêng: 0 ngang, 90 đẩy lên)", "°", 0, -90, 90),
          num("mu", "Friction coefficient μ (hệ số ma sát)", "", 0.2, 0, null, ["Ma sát trượt/lăn giữa tải và mặt đỡ. Giá trị tham khảo, nên đo thực tế.", SLIDE]),
          num("fExt", "External force (lực công tác khi đẩy ra)", "N", 0, -1e6)],
          ["Fe", "Fr"]],
        ["Motion & air (chuyển động và khí)", [
          num("P", "Operating pressure (áp suất làm việc)", "MPa", 0.5, 0.05, 1.6, ["Nhà máy thường cấp 0.5–0.6 MPa; nên tính với áp thấp nhất tại máy.", [0.4, 0.5, 0.6]]),
          num("stroke", "Stroke (hành trình)", "mm", 200, 1), num("te", "Extend time (thời gian đẩy ra)", "s", 1, 0.05), num("tr", "Retract time (thời gian rút về)", "s", 1, 0.05),
          ], []],
        ["Selection (chọn xylanh)", [
          sel("bore", "Bore size (đường kính xylanh)", "auto", boreOptions),
          sel("duty", "Duty (kiểu làm việc)", "move", [["move", "Xylanh trực tiếp di chuyển tải"], ["guide", "Đẩy ngang, tải trên ray dẫn hướng"], ["static", "Kẹp, ép tĩnh"]]),
          sel("sfMode", "Load ratio mode (cách lấy hệ số tải)", "auto", [["auto", "Auto theo trường hợp"], ["manual", "Nhập tay"]]),
          num("eta", "Load ratio η (hệ số tải)", "", 0.5, 0.05, 1, ["Theo SMC: kẹp tĩnh ≤ 0.7; chuyển động ≤ 0.5; đẩy ngang có ray dẫn hướng ≤ 1.", [0.5, 0.7, 1]]),
          num("eAllow", "Allowable kinetic energy (động năng cho phép)", "J", 1, 0, null, ["Tra catalog theo bore và kiểu giảm chấn. Nhập 0 nếu dùng giảm chấn/stopper ngoài.", []])],
          ["FeReq", "FrReq", "dExact", "bore_", "Te", "Tr", "loadE", "E"]]
      ],
      calc: {
        Fe: out("Fe", "Load force, extend (lực cản khi đẩy ra)", "N", ({ r }) => r.Fe, ["m", "angle", "mu", "fExt"], "Khối lượng × g × sin(Góc) + Hệ số ma sát × Khối lượng × g × cos(Góc) + Lực công tác", ({ p, r }) => `${n(r.Fg)} + ${n(r.Ff)} + ${n(p.fExt)} = ${n(r.Fe)} N`),
        Fr: out("Fr", "Load force, retract (lực cản khi rút về)", "N", ({ r }) => r.Fr, ["m", "angle", "mu"], "− Khối lượng × g × sin(Góc) + Hệ số ma sát × Khối lượng × g × cos(Góc) (nếu âm lấy 0)", ({ r }) => `−${n(r.Fg)} + ${n(r.Ff)} → ${n(r.Fr)} N`),
        FeReq: out("FeReq", "Required thrust (lực đẩy lý thuyết yêu cầu)", "N", ({ r }) => r.FeReq, ["Fe", "eta"], "Lực cản khi đẩy ra ÷ Hệ số tải η", ({ p, r }) => `${n(r.Fe)} ÷ ${n(p.eta)} = ${n(r.FeReq)} N`),
        FrReq: out("FrReq", "Required pull (lực kéo lý thuyết yêu cầu)", "N", ({ r }) => r.FrReq, ["Fr", "eta"], "Lực cản khi rút về ÷ Hệ số tải η", ({ p, r }) => `${n(r.Fr)} ÷ ${n(p.eta)} = ${n(r.FrReq)} N`),
        dExact: out("dExact", "Required bore (đường kính yêu cầu)", "mm", ({ r }) => r.dExact, ["FeReq", "FrReq", "P"], "√(4 × Lực yêu cầu ÷ (π × Áp suất)), lấy giá trị lớn hơn; khi chọn cỡ có trừ thêm tiết diện ti lúc rút", ({ p, r }) => `√(4 × ${n(Math.max(r.FeReq, r.FrReq))} ÷ (π × ${n(p.P)})) = ${n(r.dExact)} mm`),
        bore_: out("bore_", "Selected bore (bore đang dùng)", "mm", ({ r }) => "Ø" + r.bore, ["dExact", "bore"], "Auto: cỡ tiêu chuẩn nhỏ nhất đủ lực cả hai chiều. Ti Ø16–32 lấy theo xylanh compact SMC CQ2 (ti to, lực kéo thấp nhất)", ({ r }) => `Ø${r.bore}, ti Ø${r.rod}`),
        Te: out("Te", "Theoretical thrust (lực đẩy của xylanh chọn)", "N", ({ r }) => r.Te, ["bore_", "P"], "π × Bore² ÷ 4 × Áp suất", ({ p, r }) => `π × ${r.bore}² ÷ 4 × ${n(p.P)} = ${n(r.Te)} N`),
        Tr: out("Tr", "Theoretical pull (lực kéo của xylanh chọn)", "N", ({ r }) => r.Tr, ["bore_", "P"], "π × (Bore² − Ti²) ÷ 4 × Áp suất", ({ p, r }) => `π × (${r.bore}² − ${r.rod}²) ÷ 4 × ${n(p.P)} = ${n(r.Tr)} N`),
        loadE: out("loadE", "Actual load ratio (hệ số tải thực tế)", "", ({ r }) => Math.max(r.loadE, r.loadR), ["Fe", "Te", "Fr", "Tr"], "Lực cản ÷ Lực lý thuyết, lấy chiều lớn hơn", ({ r }) => `đẩy ${n(r.loadE)} ; kéo ${n(r.loadR)}`),
        E: out("E", "Kinetic energy (động năng cuối hành trình)", "J", ({ r }) => r.E, ["m", "stroke", "te", "tr"], "½ × Khối lượng × V² , V = 1.4 × Hành trình ÷ Thời gian ngắn nhất", ({ p, r }) => `½ × ${n(p.m)} × ${n(r.vMax / 1000, 3)}² = ${n(r.E, 3)} J`)
      },
      tiles: ["dExact", "bore_", "Te", "loadE", "E"],
      checks: (p, r) => [
        at(["c-Te", "c-FeReq", "c-bore_", "bore", "P"], chk("Thrust (lực đẩy ra)", r.Te, r.FeReq, "N", r.Te >= r.FeReq, "Tăng bore hoặc áp suất", true)),
        at(["c-Tr", "c-FrReq", "c-bore_", "bore", "P"], chk("Pull (lực rút về)", r.Tr, r.FrReq, "N", r.Tr >= r.FrReq, "Tăng bore hoặc áp suất", true)),
        ...(p.eAllow > 0 ? [at(["c-E", "eAllow", "te", "tr"], chk("Kinetic energy (động năng)", r.E, p.eAllow, "J", r.E <= p.eAllow, "Giảm tốc độ, tăng bore hoặc dùng giảm chấn ngoài"))] : []),
        at(["te", "tr", "rate"], chk("Cycle time (thời gian đẩy + rút)", p.te + p.tr, r.period, "s", p.te + p.tr <= r.period, "Giảm số chu kỳ hoặc tăng tốc độ"))
      ],
      formulasNote: "Giả thiết: xylanh tác động kép; ti điển hình theo bore; động năng tính với tốc độ va chạm 1.4 lần tốc độ trung bình; chưa kiểm tra uốn dọc ti và tải ngang lên ti."
    },

    vacuum: {
      groups: [
        ["Workpiece & motion (phôi và chuyển động)", [
          num("m", "Workpiece mass (khối lượng phôi)", "kg", 5, 0.001),
          sel("lcase", "Load case (trường hợp tải)", "2", [["1", "I – pad nằm ngang, nâng thẳng đứng"], ["2", "II – pad nằm ngang, di chuyển ngang"], ["3", "III – pad thẳng đứng, nâng lên"], ["4", "IV – xoay, lật phôi (ví dụ cơ cấu xoay 90°)"], ["5", "V – pad đặt nghiêng góc θ, nâng và di chuyển"]]),
          num("tilt", "Pad tilt θ (góc nghiêng pad: 0 = hút từ trên, 90 = mặt pad đứng)", "°", 45, 0, 180),
          num("vz", "Lift velocity (vận tốc nâng)", "mm/s", 500, 0), num("tz", "Lift accel time (thời gian tăng tốc nâng)", "s", 0.3, 0.02),
          num("vh", "Transfer velocity (vận tốc di chuyển ngang)", "mm/s", 1000, 0), num("th", "Transfer accel time (thời gian tăng tốc ngang)", "s", 0.3, 0.02)],
          ["av", "ah"]],
        ["Pad & vacuum (giác hút và chân không)", [
          num("vac", "Vacuum pressure (áp chân không)", "kPa", 60, 1, 99, ["Phôi kín khí thường dùng 60–70 kPa (ejector); phôi xốp chỉ đạt 20–40 kPa.", [40, 60, 70]]),
          num("n", "Number of pads (số pad)", "pcs", 4, 1), sel("pad", "Pad diameter (đường kính pad)", "auto", padOptions),
          num("mu", "Friction coefficient μ (hệ số ma sát)", "", 0.5, 0.05, 2, ["Ma sát giữa pad và phôi (theo Schmalz). Nên thử thực tế.", PADMU]),
          sel("std", "Sizing method (cách tính)", "schmalz", [["schmalz", "Schmalz: tính gia tốc rồi nhân S"], ["smc", "SMC: trọng lượng tĩnh × 4 (ngang) hoặc × 8 (đứng)"]]),
          sel("surface", "Workpiece surface (bề mặt phôi)", "smooth", [["smooth", "Nhẵn, kín khí"], ["rough", "Xốp, nhám hoặc dính dầu"]]),
          sel("sfMode", "Safety factor mode (cách lấy hệ số an toàn)", "auto", [["auto", "Auto theo trường hợp"], ["manual", "Nhập tay"]]),
          num("sf", "Safety factor S (hệ số an toàn)", "", 2, 1, null, ["Schmalz: ≥ 1.5 phôi nhẵn kín; ≥ 2 xốp, nhám, dính dầu; ≥ 2.5 khi xoay đảo phôi. SMC (trên trọng lượng tĩnh): 4 nâng ngang, 8 nâng đứng.", [1.5, 2, 2.5, 4, 8]])],
          ["F", "byAngle", "dReq", "d_", "Fpad", "total", "nReq"]]
      ],
      calc: {
        av: out("av", "Lift acceleration (gia tốc nâng)", "m/s²", ({ r }) => r.av, ["vz", "tz"], "Vận tốc nâng ÷ Thời gian tăng tốc", ({ p, r }) => `${n(p.vz / 1000)} ÷ ${n(p.tz)} = ${n(r.av)} m/s²`),
        ah: out("ah", "Transfer acceleration (gia tốc ngang)", "m/s²", ({ r }) => r.ah, ["vh", "th"], "Vận tốc ngang ÷ Thời gian tăng tốc", ({ p, r }) => `${n(p.vh / 1000)} ÷ ${n(p.th)} = ${n(r.ah)} m/s²`),
        F: out("F", "Required holding force (lực giữ yêu cầu)", "N", ({ r }) => r.F, ["m", "av", "ah", "mu", "sf", "lcase", "std", "tilt"], "Schmalz I: m × (g + a_nâng) × S ; II: m × (g + a_ngang ÷ μ) × S ; III: (m ÷ μ) × (g + a_nâng) × S ; IV (xoay): (m ÷ μ) × (g + a lớn nhất) × S ; V (nghiêng θ): m × S × [ (g cos θ + a_nâng cos θ + a_ngang sin θ) + (g sin θ + a_nâng sin θ + a_ngang cos θ) ÷ μ ]. SMC: m × g × S", ({ p, r }) => p.std === "smc" ? `${n(p.m)} × 9.81 × ${n(p.sf)} = ${n(r.F)} N` : p.lcase === "5" ? `θ = ${n(p.tilt)}° → ${n(r.F)} N` : p.lcase === "4" ? `(${n(p.m)} ÷ ${n(p.mu)}) × (9.81 + ${n(Math.max(r.av, r.ah))}) × ${n(p.sf)} = ${n(r.F)} N` : p.lcase === "1" ? `${n(p.m)} × (9.81 + ${n(r.av)}) × ${n(p.sf)} = ${n(r.F)} N` : p.lcase === "2" ? `${n(p.m)} × (9.81 + ${n(r.ah)} ÷ ${n(p.mu)}) × ${n(p.sf)} = ${n(r.F)} N` : `(${n(p.m)} ÷ ${n(p.mu)}) × (9.81 + ${n(r.av)}) × ${n(p.sf)} = ${n(r.F)} N`),
        byAngle: out("byAngle", "Force at 0/30/45/60/90° (lực theo góc pad)", "N", ({ r }) => r.byAngle.map(([, F]) => n(F, 0)).join(" / "), ["m", "av", "ah", "mu", "sf", "std"], "Cùng phôi, gia tốc và hệ số S, chỉ đổi góc nghiêng pad", ({ r }) => r.byAngle.map(([d, F]) => `${d}°: ${n(F, 0)} N`).join(" ; ")),
        dReq: out("dReq", "Required pad diameter (đường kính pad yêu cầu)", "mm", ({ r }) => r.dReq, ["F", "n", "vac"], "√(4 × Lực giữ ÷ (Số pad × π × Áp chân không))", ({ p, r }) => `√(4 × ${n(r.F)} ÷ (${n(p.n)} × π × ${n(p.vac / 1000, 3)})) = ${n(r.dReq)} mm`),
        d_: out("d_", "Selected pad (pad đang dùng)", "mm", ({ r }) => "Ø" + r.d, ["dReq", "pad"], "Auto: cỡ tiêu chuẩn nhỏ nhất ≥ đường kính yêu cầu", ({ r }) => `Ø${r.d}`),
        Fpad: out("Fpad", "Force per pad (lực hút 1 pad)", "N", ({ r }) => r.Fpad, ["d_", "vac"], "Áp chân không × π × D² ÷ 4", ({ p, r }) => `${n(p.vac / 1000, 3)} × π × ${r.d}² ÷ 4 = ${n(r.Fpad)} N`),
        total: out("total", "Total holding force (tổng lực hút)", "N", ({ r }) => r.total, ["Fpad", "n"], "Lực hút 1 pad × Số pad", ({ p, r }) => `${n(r.Fpad)} × ${n(p.n)} = ${n(r.total)} N`),
        nReq: out("nReq", "Required number of pads (số pad cần với cỡ này)", "pcs", ({ r }) => r.nReq, ["F", "Fpad"], "Làm tròn lên (Lực giữ yêu cầu ÷ Lực hút 1 pad)", ({ r }) => `${n(r.F)} ÷ ${n(r.Fpad)} → ${r.nReq}`)
      },
      tiles: ["F", "d_", "Fpad", "total", "nReq"],
      checks: (p, r) => [
        at(["tSuc", "rate"], chk("Suction time (thời gian hút trong 1 chu kỳ)", p.tSuc, 60 / p.rate, "s", p.tSuc <= 60 / p.rate, "Giảm số chu kỳ hoặc thời gian hút")),
        at(["c-total", "c-F", "pad", "n", "vac"], chk("Holding force (lực giữ)", r.total, r.F, "N", r.total >= r.F, "Tăng cỡ pad, số pad hoặc áp chân không", true)),
        at(["c-dReq", "pad", "n"], chk("Pad size available (cỡ pad tiêu chuẩn)", r.dReq, C.PADS[C.PADS.length - 1], "mm", !!r.pick, "Tăng số pad"))
      ],
      formulasNote: "Giả thiết: tải chia đều cho các pad và trọng tâm nằm giữa cụm pad; chưa tính moment lật, rò khí và thời gian tạo chân không."
    },

    gripper: {
      groups: [
        ["Motion case (trường hợp chuyển động)", [
          sel("kase", "Case (trường hợp)", "lift", [["lift", "Vertical lift (nâng hạ thẳng đứng)"], ["transfer", "Horizontal transfer (di chuyển ngang)"], ["combined", "Lift + transfer (vừa nâng vừa đi ngang)"], ["estop", "Sudden stop (đang đi ngang thì dừng khựng)"], ["swing", "Swing (quay ngang quanh trục đứng, ví dụ 90°)"], ["flip", "Flip (quay dọc, lật phôi quanh trục ngang)"]]),
          sel("dir", "Inertia direction (hướng lực quán tính so với phương kẹp)", "perp", [["perp", "Perpendicular (vuông góc phương kẹp)"], ["along", "Along (dọc phương kẹp)"]], ["Đi thẳng: hướng lực quán tính so với phương đóng mở ngón. Swing: Perpendicular = ngón kẹp hướng kính, Along = ngón kẹp theo tiếp tuyến. Flip: Perpendicular = ngón kẹp song song trục quay, Along = theo tiếp tuyến.", []]),
          num("m", "Workpiece mass (khối lượng phôi)", "kg", 2.5, 0.001),
          num("v", "Velocity (vận tốc đi thẳng / ngang)", "mm/s", 400, 0), num("vz", "Lift velocity (vận tốc nâng, khi vừa nâng vừa đi)", "mm/s", 200, 0),
          num("ta", "Accel time (thời gian tăng tốc)", "s", 0.5, 0.01), num("td", "Decel time (thời gian giảm tốc)", "s", 0.3, 0.01),
          num("tStop", "Sudden stop time (thời gian dừng khựng)", "s", 0.05, 0.005, null, ["Dừng bằng stopper cứng, E-stop: 0.02–0.05 s; có giảm chấn: 0.1–0.2 s.", [0.03, 0.05, 0.15]]),
          num("angle", "Rotation angle (góc quay)", "°", 90, 1, 360), num("T", "Rotation time (tổng thời gian quay)", "s", 0.8, 0.05),
          num("R", "Swing radius (khoảng cách phôi tới tâm quay)", "mm", 250, 0)],
          ["av", "ah", "w", "alpha"]],
        ["Gripper (tay kẹp)", [
          num("tilt", "Gripping axis tilt θ (góc nghiêng trục kẹp: 0 = kẹp ngang, 90 = kẹp theo phương đứng)", "°", 0, 0, 90),
          sel("grip", "Grip type (kiểu kẹp)", "friction", [["friction", "Friction grip (kẹp giữ bằng ma sát)"], ["form", "Form fit (ngàm đỡ / ôm hình dạng phôi)"]]),
          num("n", "Number of fingers (số ngón kẹp)", "", 2, 2, 6),
          num("mu", "Friction coefficient μ (hệ số ma sát)", "", 0.2, 0.05, 2, ["Ma sát giữa ngàm và phôi. SMC thường lấy 0.1–0.2; giá trị tham khảo, nên thử thực tế.", JAWMU]),
          num("e", "CG offset e (trọng tâm lệch khỏi đường kẹp)", "mm", 0, 0),
          num("rc", "Contact pad radius (bán kính mặt tiếp xúc ngàm)", "mm", 10, 1),
          sel("sfMode", "Safety factor mode (cách lấy hệ số an toàn)", "auto", [["auto", "Auto theo trường hợp"], ["manual", "Nhập tay"]]),
          num("sf", "Safety factor (hệ số an toàn)", "", 4, 1, null, ["SMC: a = 4 cho vận chuyển thông thường; gia tốc lớn hoặc va đập lấy cao hơn.", [3, 4, 6]]),
          num("fSel", "Gripper force per finger (lực kẹp mỗi ngón của tay kẹp chọn)", "N", 300, 0, null, ["Tra đồ thị catalog theo áp suất cấp và khoảng cách điểm kẹp.", []])],
          ["F", "Fecc", "Fstatic", "multiple", "margin"]]
      ],
      calc: {
        av: out("av", "Vertical acceleration (gia tốc đứng)", "m/s²", ({ r }) => r.av, ["v", "vz", "ta", "td", "kase"], "Vận tốc ÷ Thời gian tăng hoặc giảm tốc (lấy lớn hơn)", ({ r }) => `${n(r.av)} m/s²`),
        ah: out("ah", "Horizontal acceleration (gia tốc ngang / quay)", "m/s²", ({ r }) => r.ah, ["v", "ta", "td", "tStop", "angle", "T", "R", "kase"], "Đi thẳng: Vận tốc ÷ Thời gian tăng hoặc giảm (dừng khựng) ; Quay: √((α × R)² + (ω² × R)²)", ({ r }) => r.rot ? `√(${n(r.rot.at)}² + ${n(r.rot.ac)}²) = ${n(r.ah)} m/s²` : `${n(r.ah)} m/s²`),
        w: out("w", "Max angular velocity ω (vận tốc góc lớn nhất)", "rad/s", ({ r }) => r.rot ? r.rot.w : "–", ["angle", "T", "ta", "td"], "Góc quay (rad) ÷ (Tổng thời gian − (Tăng tốc + Giảm tốc) ÷ 2)", ({ r }) => r.rot ? `${n(r.rot.w)} rad/s` : "Chỉ dùng cho trường hợp quay"),
        alpha: out("alpha", "Angular acceleration α (gia tốc góc, lúc khựng)", "rad/s²", ({ r }) => r.rot ? r.rot.alpha : "–", ["w", "ta", "td"], "ω ÷ Thời gian tăng hoặc giảm tốc ngắn hơn", ({ r }) => r.rot ? `${n(r.rot.alpha)} rad/s²` : "Chỉ dùng cho trường hợp quay"),
        F: out("F", "Required grip force per finger (lực kẹp yêu cầu mỗi ngón)", "N", ({ r }) => r.F, ["sf", "m", "av", "ah", "n", "mu", "grip", "dir", "kase", "angle", "tilt", "Fecc"], "Hệ số an toàn × [ Lực trong mặt tiếp xúc ÷ (Số ngón × μ) + Lực dọc phương kẹp + Lực bù lệch tâm ]. Góc nghiêng θ chia trọng lượng thành phần giữ bằng ma sát (cos θ) và phần đè dọc trục kẹp (sin θ). Ngàm đỡ: lấy μ = 1, không cộng lực lệch tâm. Trường hợp quay: tính từng thời điểm của cả hành trình đi và về, lấy giá trị lớn nhất", ({ p, r }) => `${n(p.sf)} × (${n(r.Ft)} + ${n(r.fn)} + ${n(r.Fecc)}) = ${n(r.F)} N` + (r.worstAngle != null ? ` (bất lợi nhất ở góc ${n(r.worstAngle, 0)}°)` : "")),
        Fecc: out("Fecc", "Offset grip force (lực bù khi kẹp lệch tâm)", "N", ({ r }) => r.Fecc, ["m", "e", "rc", "mu", "n"], "Moment lệch tâm ÷ (Số ngón × μ × ⅔ × Bán kính mặt tiếp xúc)", ({ p, r }) => `${n(r.Tecc, 3)} N·m ÷ (${n(p.n)} × ${n(p.mu)} × ⅔ × ${n(p.rc / 1000, 3)}) = ${n(r.Fecc)} N`),
        Fstatic: out("Fstatic", "Static minimum (lực tối thiểu khi đứng yên)", "N", ({ r }) => r.Fstatic, ["m", "n", "mu", "grip"], "Khối lượng × g ÷ (Số ngón × μ)", ({ r }) => `${n(r.Fstatic)} N, chưa có hệ số an toàn`),
        multiple: out("multiple", "Force / weight ratio (bội số so với trọng lượng phôi)", "lần", ({ r }) => r.multiple, ["F", "m"], "Lực kẹp yêu cầu ÷ Trọng lượng phôi (SMC khuyến nghị 10–20 lần với kẹp ma sát)", ({ r }) => `${n(r.multiple)} lần`),
        margin: out("margin", "Force margin (tỉ lệ dư lực)", "lần", ({ r }) => r.margin, ["fSel", "F"], "Lực kẹp của tay kẹp chọn ÷ Lực yêu cầu", ({ p, r }) => `${n(p.fSel)} ÷ ${n(r.F)} = ${n(r.margin)}`)
      },
      tiles: ["ah", "F", "multiple", "margin"],
      checks: (p, r) => [at(["c-F", "fSel"], chk("Grip force per finger (lực kẹp mỗi ngón)", p.fSel, r.F, "N", p.fSel >= r.F, "Chọn tay kẹp lớn hơn, tăng μ, đổi sang ngàm đỡ hoặc kéo dài thời gian tăng giảm tốc", true))],
      formulasNote: "Giả thiết: ngón kẹp nằm ngang ở tư thế đầu; lật phôi (flip) bắt đầu từ tư thế tay kẹp hướng xuống; nếu thời gian tăng + giảm tốc lớn hơn thời gian quay thì tự co theo tỉ lệ; ngàm đỡ tính gần đúng với μ = 1; chưa kiểm tra moment cho phép tại ray ngón khi điểm kẹp xa."
    },

    clamp: {
      groups: [
        ["Clamping case (trường hợp kẹp đồ gá)", [
          sel("kase", "Case (trường hợp)", "slide", [["slide", "Anti-slide (kẹp ép, chống trượt do lực gia công ngang)"], ["lift", "Anti-lift (chống lực nhấc phôi lên)"], ["push", "Locating push (đẩy định vị phôi vào cữ)"]]),
          num("tilt", "Fixture tilt θ (góc nghiêng mặt tựa so với phương ngang)", "°", 0, 0, 90),
          num("Fm", "Process force (lực gia công / lực tác dụng)", "N", 80, 0), num("m", "Workpiece mass (khối lượng phôi)", "kg", 2, 0),
          num("mu1", "μ1 clamp pad – workpiece (ma sát đầu kẹp)", "", 0.2, 0.01, 2, ["Ma sát giữa đầu kẹp và phôi.", JAWMU]),
          num("mu2", "μ2 workpiece – table (ma sát mặt tựa)", "", 0.15, 0.01, 2, ["Ma sát giữa phôi và mặt tựa.", SLIDE]),
          sel("proc", "Process (loại công việc)", "cutting", [["assembly", "Lắp ráp, kiểm tra"], ["cutting", "Cắt gọt liên tục"], ["impact", "Cắt gián đoạn, va đập, rung"]]),
          sel("sfMode", "Safety factor mode (cách lấy hệ số an toàn)", "auto", [["auto", "Auto theo trường hợp"], ["manual", "Nhập tay"]]),
          num("sf", "Safety factor (hệ số an toàn)", "", 2.5, 1, null, ["Lắp ráp, kiểm tra: 1.5–2; gia công cắt gọt: 2.5–3; cắt gián đoạn, va đập: ≥ 3.", [1.5, 2.5, 3]])], ["Fc"]],
        ["Mechanism & cylinder (cơ cấu và xylanh)", [
          sel("mech", "Mechanism (cơ cấu kẹp)", "direct", [["direct", "Direct (xylanh ép trực tiếp)"], ["lever", "Lever (kẹp đòn bẩy)"], ["toggle", "Toggle (cơ cấu khuỷu)"]]),
          num("L1", "Lever arm cylinder side (tay đòn phía xylanh)", "mm", 60, 1), num("L2", "Lever arm clamp side (tay đòn phía kẹp)", "mm", 60, 1),
          num("alpha", "Toggle end angle (góc khuỷu khi kẹp)", "°", 5, 1, 45), num("etaM", "Mechanism efficiency (hiệu suất cơ cấu)", "", 0.85, 0.1, 1),
          num("P", "Operating pressure (áp suất làm việc)", "MPa", 0.5, 0.05, 1.6, ["Nên tính với áp thấp nhất tại máy.", [0.4, 0.5, 0.6]]),
          num("eta", "Load ratio η (hệ số tải)", "", 0.7, 0.05, 1, ["SMC: kẹp tĩnh ≤ 0.7.", [0.5, 0.7]]),
          sel("bore", "Bore size (đường kính xylanh)", "auto", boreOptions), num("stroke", "Stroke (hành trình)", "mm", 30, 1)],
          ["Fcyl", "Freq", "dExact", "bore_", "actual"]]
      ],
      calc: {
        Fc: out("Fc", "Required clamp force (lực kẹp yêu cầu tại phôi)", "N", ({ r }) => r.Fc, ["kase", "Fm", "m", "mu1", "mu2", "sf", "tilt"], "Chống trượt: (S × (Lực gia công + m g sin θ) − μ2 × m g cos θ) ÷ (μ1 + μ2) ; Chống nhấc: lớn hơn trong hai giá trị S × Lực − m g cos θ và (S × m g sin θ − μ2 × m g cos θ) ÷ (μ1 + μ2) ; Đẩy định vị: S × (Lực + μ2 × m g cos θ + m g sin θ)", ({ r }) => `${n(r.Fc)} N`),
        Fcyl: out("Fcyl", "Cylinder force needed (lực xylanh cần sinh ra)", "N", ({ r }) => r.Fcyl, ["Fc", "mech", "L1", "L2", "alpha", "etaM"], "Trực tiếp: = Lực kẹp ; Đòn bẩy: Lực kẹp × L2 ÷ (L1 × Hiệu suất) ; Khuỷu: Lực kẹp × 2 × tan(Góc) ÷ Hiệu suất", ({ r }) => `${n(r.Fc)} ÷ ${n(r.gain, 3)} = ${n(r.Fcyl)} N`),
        Freq: out("Freq", "Required theoretical thrust (lực đẩy lý thuyết yêu cầu)", "N", ({ r }) => r.Freq, ["Fcyl", "eta"], "Lực xylanh cần ÷ Hệ số tải", ({ p, r }) => `${n(r.Fcyl)} ÷ ${n(p.eta)} = ${n(r.Freq)} N`),
        dExact: out("dExact", "Required bore (đường kính yêu cầu)", "mm", ({ r }) => r.dExact, ["Freq", "P"], "√(4 × Lực yêu cầu ÷ (π × Áp suất))", ({ r }) => `${n(r.dExact)} mm`),
        bore_: out("bore_", "Selected bore (bore đang dùng)", "mm", ({ r }) => "Ø" + r.bore, ["dExact", "bore"], "Auto: cỡ tiêu chuẩn nhỏ nhất đủ lực", ({ r }) => `Ø${r.bore}, ti Ø${r.rod}`),
        actual: out("actual", "Actual clamp force (lực kẹp đạt được)", "N", ({ r }) => r.actual, ["bore_", "P", "eta", "Fcyl"], "Lực đẩy lý thuyết × Hệ số tải × Hệ số khuếch đại của cơ cấu", ({ p, r }) => `${n(r.Te)} × ${n(p.eta)} × ${n(r.gain, 3)} = ${n(r.actual)} N`)
      },
      tiles: ["Fc", "Fcyl", "dExact", "bore_", "actual"],
      checks: (p, r) => [at(["c-actual", "c-Fc", "bore", "P"], chk("Clamp force (lực kẹp)", r.actual, r.Fc, "N", r.actual >= r.Fc - 1e-6, "Tăng bore, áp suất hoặc đổi tỉ số đòn bẩy", true))],
      formulasNote: "Giả thiết: một điểm kẹp, mặt tựa phẳng (nghiêng theo góc θ đã nhập); cơ cấu khuỷu chỉ lấy lực tại góc đã nhập và không được dùng khi góc gần 0° nếu chưa có cữ chặn."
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
        at(["c-Treq", "tSel", "t"], chk("Torque (moment)", p.tSel, r.Treq, "N·m", p.tSel >= r.Treq, "Chọn cơ cấu xoay lớn hơn hoặc tăng thời gian quay", true)),
        at(["c-E", "eAllow", "t"], chk("Kinetic energy (động năng)", r.E, p.eAllow, "J", r.E <= p.eAllow, "Tăng thời gian quay hoặc dùng giảm chấn ngoài"))
      ],
      formulasNote: "Công thức theo tài liệu chọn cơ cấu xoay của SMC; chưa kiểm tra tải dọc trục và moment uốn lên trục quay."
    }
  };

  // Shared "air supply & accessories" group.
  const tubeOptions = Object.keys(C.TUBES).map((k) => [k, "Ø" + C.TUBES[k][0] + " × " + C.TUBES[k][1]]);
  Object.entries(TOOLS).forEach(([key, T]) => {
    const byBore = key === "cylinder" || key === "clamp";
    const inputs = [], deps = [];
    if (key !== "cylinder" && key !== "clamp") inputs.push(num("P", "Supply pressure (áp suất cấp)", "MPa", 0.5, 0.05, 1.6, ["Nhà máy thường cấp 0.5–0.6 MPa.", [0.4, 0.5, 0.6]]));
    if (key === "gripper" || key === "rotary") {
      inputs.push(num("vol", "Internal volume per stroke (thể tích buồng mỗi hành trình)", "cm³", key === "gripper" ? 8 : 30, 0.01, null, ["Tra catalog của tay kẹp / xylanh xoay.", []]),
        num("tAct", "Actuation time (thời gian tác động)", "s", key === "gripper" ? 0.2 : 0.8, 0.02));
      deps.push("vol", "tAct");
    } else if (key === "clamp") { inputs.push(num("tAct", "Actuation time (thời gian kẹp)", "s", 0.5, 0.05)); deps.push("bore_", "stroke", "tAct"); }
    else if (key === "cylinder") deps.push("bore_", "stroke", "te", "tr");
    else {
      inputs.push(num("qEj", "Ejector air consumption (khí tiêu thụ của 1 ejector)", "L/min ANR", 45, 0, null, ["Tra catalog ejector. Cỡ nozzle 0.7 mm khoảng 25; 1.0 mm khoảng 45; 1.5 mm khoảng 100.", [25, 45, 100]]),
        num("nEj", "Number of ejectors (số ejector)", "pcs", 1, 1), num("tSuc", "Suction time per cycle (thời gian hút mỗi chu kỳ)", "s", 3, 0));
      deps.push("qEj");
    }
    inputs.push(num("rate", "Cycle rate (số chu kỳ mỗi phút)", "1/min", 10, 0.01));
    if (key !== "vacuum") inputs.push(num("qty", "Actuator quantity (số lượng cơ cấu chạy đồng thời)", "", 1, 1));
    inputs.push(sel("tube", "Tube size (cỡ ống đang dùng)", "6x4", tubeOptions),
      num("tubeLen", "Tube length (chiều dài ống từ van tới cơ cấu)", "m", 2, 0),
      num("dP", "Allowable pressure drop (sụt áp cho phép)", "MPa", 0.1, 0.01, 0.5, ["Thường lấy 0.05–0.1 MPa. Sụt áp nhỏ hơn thì phụ kiện phải lớn hơn.", [0.05, 0.1]]),
      num("kSeries", "Series factor (dự phòng do phụ kiện nối tiếp)", "", 1.7, 1, null, ["Van, tiết lưu, ống, co nối nằm nối tiếp nên mỗi món phải lớn hơn mức tính cho 1 món. Lấy khoảng 1.5–2.", [1.5, 1.7, 2]]));
    T.groups.push(["Air supply & accessories (cấp khí và phụ kiện)", inputs, ["aQ", "aQsim", "aAvg", "aComp", "aC", "aS", "aTube", "aCtube", "aValve", "aFRL"]]);
    Object.assign(T.calc, {
      aQ: out("aQ", "Required peak flow per actuator (lưu lượng cấp yêu cầu cho 1 cơ cấu)", "L/min ANR", ({ r }) => r.air.Qpeak, [...deps, "P"],
        key === "vacuum" ? "Bằng lượng khí tiêu thụ của 1 ejector" : byBore ? "Diện tích piston × Hành trình × (P + 0.101) ÷ 0.101 ÷ Thời gian × 60" : "Thể tích buồng × (P + 0.101) ÷ 0.101 ÷ Thời gian tác động × 60", ({ r }) => `${n(r.air.Qpeak)} L/min`),
      aQsim: out("aQsim", "Total peak flow (tổng lưu lượng tức thời, để chọn FRL)", "L/min ANR", ({ r }) => r.air.Qsim, ["aQ", key === "vacuum" ? "nEj" : "qty"], "Lưu lượng 1 cơ cấu × Số lượng chạy đồng thời", ({ r }) => `${n(r.air.Qsim)} L/min`),
      aAvg: out("aAvg", "Air consumption (khí tiêu thụ trung bình)", "L/min ANR", ({ r }) => r.air.Qavg, ["aQ", "rate", key === "vacuum" ? "tSuc" : "tube", key === "vacuum" ? "nEj" : "tubeLen"],
        key === "vacuum" ? "Khí 1 ejector × Thời gian hút ÷ 60 × Số chu kỳ × Số ejector" : "(Khí trong buồng 2 chiều + Khí trong 2 đường ống) × Số chu kỳ × Số lượng", ({ r }) => `${n(r.air.Qavg)} L/min`),
      aComp: out("aComp", "Compressor capacity (lưu lượng máy nén nên có)", "L/min ANR", ({ r }) => r.air.Qcomp, ["aAvg"], "Khí tiêu thụ trung bình × 1.4", ({ r }) => `${n(r.air.Qavg)} × 1.4 = ${n(r.air.Qcomp)}`),
      aC: out("aC", "Required conductance C (độ dẫn yêu cầu của mỗi phụ kiện)", "dm³/(s·bar)", ({ r }) => r.air.Creq, ["aQ", "P", "dP", "kSeries"],
        "Lưu lượng ÷ (600 × (P + 0.101) × √(1 − ((P2/P1 − 0.3) ÷ 0.7)²)) × Hệ số nối tiếp (ISO 6358, b = 0.3)", ({ p, r }) => `${n(r.air.C, 3)} × ${n(p.kSeries)} = ${n(r.air.Creq, 3)}`),
      aS: out("aS", "Effective area S (tiết diện hữu hiệu) / Cv", "mm²", ({ r }) => `${n(r.air.S)} / Cv ${n(r.air.Cv)}`, ["aC"], "S ≈ 5 × C ; Cv ≈ S ÷ 18", ({ r }) => `S = ${n(r.air.S)} mm² ; Cv = ${n(r.air.Cv)}`),
      aTube: out("aTube", "Suggested tube (ống đề xuất)", "mm", ({ r }) => r.air.tube ? "Ø" + r.air.tube.replace("x", " × ") : "Không có cỡ đạt", ["aC", "tubeLen"], "Ống nhỏ nhất có C ước tính (theo đường kính trong và chiều dài) ≥ C yêu cầu", ({ r }) => `C yêu cầu ${n(r.air.Creq, 3)} → ${r.air.tube || "tăng đường kính hoặc rút ngắn ống"}`),
      aCtube: out("aCtube", "Selected tube C (độ dẫn ống đang dùng)", "dm³/(s·bar)", ({ r }) => r.air.Ctube, ["tube", "tubeLen"], "Tiết diện trong ÷ √(1 + 0.02 × Chiều dài ÷ Đường kính trong) ÷ 5 (ước tính)", ({ r }) => `${n(r.air.Ctube, 3)}`),
      aValve: out("aValve", "Valve, speed controller, fitting port (cỡ ren van, tiết lưu, co nối tham khảo)", "", ({ r }) => r.air.valve, ["aC"], "Tra cỡ theo C yêu cầu (bảng tham khảo; xác nhận C của từng model)", ({ r }) => `C ≥ ${n(r.air.Creq, 3)} → ${r.air.valve}`),
      aFRL: out("aFRL", "FRL unit size (cỡ bộ lọc, điều áp, bôi trơn tham khảo)", "", ({ r }) => r.air.frl, ["aQsim"], "Tra cỡ theo tổng lưu lượng tức thời × 1.2 (xác nhận bằng đồ thị lưu lượng của hãng)", ({ r }) => `${n(r.air.Qsim)} × 1.2 → ${r.air.frl}`)
    });
    T.tiles.push("aQ", "aC", "aTube", "aValve", "aFRL");
    const base = T.checks;
    T.checks = (p, r) => [...base(p, r), at(["c-aC", "c-aCtube", "tube", "tubeLen"], chk("Tube capacity (khả năng cấp của ống)", r.air.Ctube, r.air.Creq, "dm³/(s·bar)", r.air.Ctube >= r.air.Creq, "Đổi sang ống lớn hơn hoặc rút ngắn ống", true))];
  });

  // Inputs a case does not use are locked (and not validated).
  const turns = (p) => p.kase === "swing" || p.kase === "flip", friction = (p) => p.grip === "friction";
  const USED = {
    vacuum: { vz: (p) => p.std !== "smc" && p.lcase !== "2", tz: (p) => p.std !== "smc" && p.lcase !== "2", vh: (p) => p.std !== "smc" && ["2", "4", "5"].includes(p.lcase), th: (p) => p.std !== "smc" && ["2", "4", "5"].includes(p.lcase), mu: (p) => p.std !== "smc" && p.lcase !== "1", surface: (p) => p.std !== "smc", tilt: (p) => p.lcase === "5" },
    gripper: { tilt: (p) => !turns(p), dir: (p) => p.kase !== "lift", v: (p) => !turns(p), vz: (p) => p.kase === "combined", td: (p) => p.kase !== "estop", tStop: (p) => p.kase === "estop",
      angle: turns, T: turns, R: turns, mu: friction, e: friction, rc: (p) => friction(p) && p.e > 0 },
    clamp: { mu1: (p) => p.kase === "slide" || (p.kase === "lift" && p.tilt > 0), mu2: (p) => p.kase !== "lift" || p.tilt > 0, L1: (p) => p.mech === "lever", L2: (p) => p.mech === "lever", alpha: (p) => p.mech === "toggle", etaM: (p) => p.mech !== "direct" },
    rotary: { D: (p) => p.shape === "disc", a: (p) => p.shape === "plate", b: (p) => p.shape === "plate", kr: (p) => p.axis === "horizontal" }
  };
  // Which input the case decides, per tool; the field is locked while its mode is "auto".
  const AUTO = {
    vacuum: ["sf", (p) => SF.vacuum(p.std, p.surface, p.lcase === "4", p.lcase === "3" || p.lcase === "4" || (p.lcase === "5" && Math.abs(Math.sin(Number($("tilt").value) * Math.PI / 180)) > 0.087))],
    gripper: ["sf", (p) => SF.grip(["estop", "swing", "flip"].includes(p.kase))],
    cylinder: ["eta", (p) => SF.cylinder(p.duty === "guide" && Number($("angle").value) !== 0 ? "move" : p.duty)],
    clamp: ["sf", (p) => SF.fixture(p.proc)]
  };
  function applyAuto() {
    form.querySelectorAll(".sf-why").forEach((x) => x.remove());
    if (!AUTO[tool]) return;
    const [key, pick] = AUTO[tool], p = {};
    ["std", "surface", "lcase", "kase", "duty", "proc", "sfMode"].forEach((k) => { if ($(k)) p[k] = $(k).value; });
    const input = $(key), auto = p.sfMode !== "manual", s = auto ? pick(p) : { why: "Hệ số nhập tay." };
    if (auto) input.value = s.v;
    input.readOnly = auto;
    input.closest(".bs-field").after(el("p", "bs-legend sf-why", s.why));
  }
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
    fields().forEach((f) => { if (q.has(f.k)) $(f.k).value = q.get(f.k); if (f.options && !$(f.k).value) $(f.k).value = f.def; });
    // Saved before the auto factors existed: a value the user had changed stays manual.
    const key = AUTO[tool]?.[0];
    if (key && q.has(key) && !q.has("sfMode") && Number(q.get(key)) !== fields().find((f) => f.k === key).def) $("sfMode").value = "manual";
  }
  function read() {
    const p = {}, bad = [];
    applyAuto();
    fields().forEach((f) => { const raw = $(f.k).value.trim(); p[f.k] = f.options ? raw : Number(raw); });
    fields().forEach((f) => {
      const input = $(f.k), used = USED[tool]?.[f.k]?.(p) ?? true;
      input.disabled = !used; input.closest(".bs-field").classList.toggle("bs-off", !used);
      if (f.options) return;
      const invalid = input.value.trim() === "" || !Number.isFinite(p[f.k]) || p[f.k] < f.min || (f.max != null && p[f.k] > f.max);
      if (!invalid) return;
      if (used) bad.push(f.label); else p[f.k] = f.def;
    });
    return { p, bad };
  }

  function render() {
    const T = TOOLS[tool], { p, bad } = read(), err = $("bs-error");
    err.hidden = !bad.length; $("bs-results").hidden = !!bad.length;
    if (bad.length) { err.textContent = "Kiểm tra lại giá trị: " + bad.join("; "); window.h871PN = null; window.H871Mark([], null); return; }
    const r = C[tool](p), state = { p, r };
    window.h871PN = { tool, p, r };
    Object.values(T.calc).forEach((c) => { const o = $("c-" + c.id); if (o) o.textContent = n(c.v(state)); });
    const checks = T.checks(p, r), fails = checks.filter((c) => !c.ok);
    window.H871Mark(fails, (c) => c.at || []);
    const verdict = $("bs-verdict"); verdict.classList.toggle("ng", !!fails.length);
    verdict.replaceChildren(el("strong", "", fails.length ? "KHÔNG ĐẠT – " + fails.length + " hạng mục" : "ĐẠT – tất cả " + checks.length + " điều kiện"));
    const notes = fails.map((c) => c.label + ": " + c.hint);
    if (tool === "vacuum" && p.std === "smc" && C.vacuum({ ...p, std: "schmalz", sf: SF.vacuum("schmalz", p.surface, p.lcase === "4").v }).F > r.F) notes.push("Lưu ý: gia tốc lớn, tính theo Schmalz (có gia tốc) ra lực lớn hơn cách SMC; nên chọn theo giá trị lớn hơn.");
    if (tool === "vacuum" && (p.lcase === "3" || p.lcase === "4")) notes.push("Lưu ý: nếu được, đổi bố trí để pad luôn nằm ngang (nâng từ trên xuống) hoặc thêm gờ đỡ phôi.");
    if (notes.length) { const ul = el("ul"); notes.forEach((t) => ul.append(el("li", "", t))); verdict.append(ul); }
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
    chips.forEach((chip) => {
      const [v, note] = Array.isArray(chip) ? chip : [chip];
      const b = el("button", "", note ? v + " · " + note : String(v)); b.type = "button";
      b.addEventListener("click", () => { if (AUTO[tool]?.[0] === id) $("sfMode").value = "manual"; $(id).value = v; $(id).dispatchEvent(new Event("input", { bubbles: true })); });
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
    // "#tool=…" alone only picks the tab; keep the typed values.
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
  form.addEventListener("input", render);
  $("bs-reset").addEventListener("click", () => { close(); fields().forEach((f) => ($(f.k).value = f.def)); history.replaceState(null, "", location.pathname); render(); });
  $("bs-share").addEventListener("click", async (e) => {
    const url = location.origin + location.pathname + "#" + serialize(), b = e.currentTarget;
    try { await navigator.clipboard.writeText(url); b.textContent = "Đã sao chép"; } catch (err) { location.hash = serialize(); b.textContent = "Link ở thanh địa chỉ"; }
    setTimeout(() => (b.textContent = "Copy link (sao chép)"), 2000);
  });

  // Saved project sheets (tools/calc-sheets.js): switchTool rebuilds the fields, so a sheet starts from the defaults.
  const fromSheet = (q) => { const next = new URLSearchParams(q).get("tool") || tool; try { localStorage.removeItem(STORE + next); } catch (e) {} switchTool(next, q); };
  window.h871Sheet = { kind: "pneumatic", tool: () => (Object.keys(TOOLS).length > 1 ? tool : ""), serialize, load: fromSheet };
  window.h871SheetBlocked = () => !window.h871PN;
  const hash = location.hash.slice(1);
  let first = new URLSearchParams(hash).get("tool");
  if (!first) { try { first = localStorage.getItem(STORE + "tool"); } catch (e) {} }
  switchTool(first, hash);
})();

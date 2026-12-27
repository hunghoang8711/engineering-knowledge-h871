/* Timing belt drive calculator configuration: rotary transmission and linear belt axis. */
(() => {
  "use strict";
  const B = window.H871Belt, { num, sel, calc, motorFields, motorCalc, withMotor } = window.H871Fields;
  const typeSel = sel("type", "Belt profile (loại đai)", "S5M", Object.keys(B.BELTS).map((k) => [k, k + " (bước " + B.BELTS[k].pitch + " mm, puly ≥ " + B.BELTS[k].zMin + " răng)"]));
  const widthSel = sel("width", "Belt width (bề rộng đai)", "auto", (get) => [["auto", "Auto (tự chọn bề rộng nhỏ nhất đạt)"], ...B.widths(get("type") || "S5M").map((w) => [String(w), w + " mm"])]);
  const beltCommon = [
    num("hours", "Daily operating hours (số giờ chạy mỗi ngày)", "h", 16, 1, 24),
    num("fAllow", "Maker's allowable tension (lực căng cho phép theo hãng; 0 = dùng bảng)", "N", 0, 0, null, ["Bảng mặc định: 2/3 giá trị đai nối (jointed belt) MISUMI, thiên về an toàn. Đai liền vòng truyền động thường chịu cao hơn: nhập số của hãng cho đúng bề rộng.", []])
  ];
  const beltCalc = (teethDeps) => ({
    L: calc("Belt length (chiều dài đai)", "mm", ({ r }) => r.L, teethDeps, "Số răng đai × Bước đai (làm tròn từ chiều dài lý thuyết)", ({ p, r }, n) => `${n(r.teeth)} × ${n(B.BELTS[p.type].pitch, 3)} = ${n(r.L)} mm`),
    teeth: calc("Belt teeth (số răng đai)", "răng", ({ r }) => r.teeth, ["L"], "Chiều dài đai ÷ Bước đai"),
    Te: calc("Effective tension Te (lực vòng lớn nhất)", "N", ({ r }) => r.Te, ["ta", "z1"], "Lực hoặc moment lớn nhất trong chu kỳ quy về bán kính puly", ({ r }, n) => `Te = ${n(r.Te)} N`),
    K: calc("Design factor K (hệ số thiết kế)", "", ({ r }) => r.K, ["hours", "L"], "K1 (giờ chạy) + K2 (chiều dài đai) + K3 (tốc độ đai), theo MISUMI", ({ p, r }, n) => `K = ${n(r.K)} (giờ chạy ${n(p.hours)} h, L = ${n(r.L)} mm, v = ${n(r.vmpm)} m/min)`),
    Td: calc("Design tension Td (lực căng thiết kế)", "N", ({ r }) => r.Td, ["K", "Te"], "K × Te", ({ r }, n) => `${n(r.K)} × ${n(r.Te)} = ${n(r.Td)} N`),
    allow: calc("Allowable tension (lực căng cho phép)", "N", ({ r }) => r.allow, ["type", "width", "fAllow", "mesh"], "Giá trị bảng × 2/3 (dùng truyền động) × hệ số răng ăn khớp (< 6 răng: trừ 0.2 cho mỗi răng thiếu)", ({ r }, n) => `${r.width} mm → ${n(r.allow)} N`),
    wsel: calc("Selected width (bề rộng đang dùng)", "mm", ({ r }) => r.fit ? r.width : r.width + " (chưa có cỡ đạt)", ["Td", "type"], "Auto: bề rộng nhỏ nhất có lực căng cho phép ≥ Td", ({ r }, n) => `${n(r.width)} mm`),
    mesh: calc("Teeth in mesh (số răng ăn khớp)", "răng", ({ r }) => r.mesh, ["z1"], "Số răng puly nhỏ × (0.5 − (D − d) ÷ (6 × Khoảng cách trục))", ({ r }, n) => `${n(r.mesh)} răng`),
    Ti: calc("Installation tension (lực căng lắp ban đầu)", "N", ({ r }) => r.Ti, ["type", "width"], "Tra bảng MISUMI theo loại và bề rộng đai", ({ r }, n) => `${n(r.Ti)} N`),
    shaft: calc("Shaft load (lực lên trục puly)", "N", ({ r }) => r.shaft, ["Ti"], "2 × Lực căng lắp", ({ r }, n) => `2 × ${n(r.Ti)} = ${n(r.shaft)} N`),
    pick: calc("Selected motor (motor đang dùng)", "", ({ p }) => p.motorName, ["Trun", "Trms", "Tpeak", "jr"], "Auto: cỡ nhỏ nhất trong danh sách đạt tốc độ, moment chạy, RMS, đỉnh và tỉ số quán tính"),
    ...motorCalc
  });
  const make = (fn) => (p) => {
    const m = withMotor(p, (q, family) => B.autoMotor(fn, q, family));
    return { r: fn(m.q), p: m.q, set: m.set, lock: m.lock, why: m.why };
  };
  const tips = [
    ["Chọn đai và puly", ["Định vị chính xác (servo): ưu tiên răng tròn S5M/S8M (HTD/STD) hoặc AT, khe hở nhỏ hơn đai L, H.", "Puly nhỏ nên nhiều hơn số răng tối thiểu; puly quá nhỏ làm đai mỏi nhanh.", "Puly chủ động hoặc bị động phải có gờ chặn (flange) để đai không trượt ra."]],
    ["Lắp đặt", ["Hai trục phải song song và hai puly thẳng hàng; lệch làm mòn cạnh đai và ồn.", "Chừa khoảng chỉnh khoảng cách trục hoặc dùng puly tăng đai (đặt ở nhánh chùng, phía ngoài càng ít càng tốt).", "Đo lực căng bằng máy đo tần số (sonic tension meter) sau khi lắp và kiểm tra lại sau vài ngày chạy rà."]],
    ["Lỗi hay gặp", ["Nhảy răng khi tăng tốc: lực căng thấp hoặc ít răng ăn khớp.", "Vị trí dao động sau khi dừng: đai dài và hẹp bị đàn hồi; tăng bề rộng, dùng lõi thép hoặc chuyển sang vít me.", "Đứt đai sớm: puly dưới số răng tối thiểu, lực căng quá cao hoặc đai bị gập khi bảo quản."]]
  ];
  const note = "Giả thiết: puly nhôm đặc (tính quán tính), lực căng cho phép lấy từ bảng đai nối MISUMI nhân 2/3; chưa tính độ giãn đai, sai số định vị, tải va đập bất thường và kiểm tra bền trục.";

  const rotary = {
    speedLabel: "Driven speed (tốc độ trục bị dẫn, rad/s)",
    groups: [
      ["Driven load (tải ở trục bị dẫn)", [
        num("tLoad", "Load torque (moment tải không đổi)", "N·m", 3, 0, null, ["Moment ma sát/công tác tại trục bị dẫn. Nên đo bằng cân lực × cánh tay đòn nếu có máy mẫu.", []]),
        num("jLoad", "Load inertia (quán tính tải)", "kg·cm²", 50, 0, null, ["Đĩa đặc: m × D² ÷ 8 (m tính kg, D tính cm).", []]),
        num("n2", "Driven speed (tốc độ trục bị dẫn)", "rpm", 300, 1, 1e4)], []],
      ["Motion (chuyển động)", [num("ta", "Accel / decel time (thời gian tăng, giảm tốc)", "s", 0.3, 0.01, 60), num("tRun", "Constant run time (thời gian chạy đều)", "s", 1, 0, 1e5), num("tStop", "Stop time (thời gian dừng)", "s", 1, 0, 1e5)], []],
      ["Pulley & belt (puly và đai)", [typeSel,
        num("z1", "Drive pulley teeth z1 (số răng puly motor)", "răng", 20, 8, 200), num("z2", "Driven pulley teeth z2 (số răng puly bị dẫn)", "răng", 60, 8, 400),
        num("C", "Target center distance (khoảng cách trục mong muốn)", "mm", 200, 10, 1e4, ["Thường lấy trong khoảng 0.7–2 × (D + d).", []]),
        widthSel, ...beltCommon, num("eta", "Belt drive efficiency (hiệu suất bộ truyền đai)", "", 0.95, 0.5, 1)],
        ["i", "center", "L", "teeth", "wrap", "mesh", "vmpm", "Te", "K", "Td", "wsel", "allow", "Ti", "shaft"]],
      ["Motor (động cơ)", motorFields("auto-servo", 10), ["n1", "pick", "tRated", "Trun", "Trms", "Tpeak", "jr"]]
    ],
    calc: {
      ...beltCalc(["C", "z1", "z2", "type"]),
      i: calc("Ratio i (tỉ số truyền)", "", ({ r }) => r.i, ["z1", "z2"], "z2 ÷ z1", ({ p, r }, n) => `${n(p.z2)} ÷ ${n(p.z1)} = ${n(r.i)}`),
      center: calc("Actual center distance (khoảng cách trục thực)", "mm", ({ r }) => r.center, ["L", "z1", "z2"], "[b + √(b² − 8(D − d)²)] ÷ 8, với b = 2L − π(D + d)", ({ r }, n) => `d = ${n(r.d1)} mm, D = ${n(r.d2)} mm → C = ${n(r.center)} mm`),
      wrap: calc("Wrap angle on small pulley (góc ôm puly nhỏ)", "°", ({ r }) => r.wrap, ["center", "z1", "z2"], "180 − 2 × arcsin((D − d) ÷ (2C))"),
      vmpm: calc("Belt speed (tốc độ đai)", "m/min", ({ r }) => r.vmpm, ["n1", "z1", "type"], "π × d1 × Tốc độ motor ÷ 1000", ({ r }, n) => `π × ${n(r.d1)} × ${n(r.n1)} ÷ 1000 = ${n(r.vmpm)} m/min`),
      n1: calc("Motor speed (tốc độ motor)", "rpm", ({ r }) => r.n1, ["n2", "i"], "Tốc độ trục bị dẫn × i", ({ p, r }, n) => `${n(p.n2)} × ${n(r.i)} = ${n(r.n1)} rpm`)
    },
    tiles: ["i", "center", "L", "n1", "Te", "Td", "wsel", "mesh", "pick", "Tpeak", "jr", "shaft"],
    compute: make(B.rotary), note, tips
  };

  const linear = {
    speedLabel: "Carriage speed (vận tốc bàn trượt, m/s)",
    groups: [
      ["Load (tải)", [num("m", "Carriage + workpiece mass (khối lượng bàn trượt và sản phẩm)", "kg", 10, 0.01), num("mBelt", "Belt mass (khối lượng đai)", "kg", 0.3, 0),
        num("angle", "Tilt angle (góc nghiêng: 0 ngang, 90 đứng)", "°", 0, -90, 90),
        num("mu", "Guide friction μ (hệ số ma sát dẫn hướng)", "", 0.05, 0, 1, ["Ray bi 0.01–0.05 (gồm phớt); con lăn V 0.05–0.1; trượt nhựa 0.2.", [0.02, 0.05, 0.2]]),
        num("fExt", "External force (lực công tác khi đi tới)", "N", 0, -1e6)], []],
      ["Motion (chuyển động)", [num("stroke", "Stroke (hành trình)", "mm", 1000, 1, 1e5), num("v", "Max velocity (vận tốc lớn nhất)", "mm/s", 1000, 1, 1e4), num("ta", "Accel / decel time (thời gian tăng, giảm tốc)", "s", 0.25, 0.01, 60), num("dwell", "Dwell time (thời gian dừng mỗi đầu)", "s", 0.5, 0, 3600)], []],
      ["Pulley & belt (puly và đai)", [typeSel, num("z1", "Pulley teeth (số răng puly, 2 puly bằng nhau)", "răng", 24, 8, 200),
        num("overhang", "Extra center distance (khoảng cách trục cộng thêm ngoài hành trình)", "mm", 200, 0, 1e4), widthSel, ...beltCommon, num("eta", "Belt drive efficiency (hiệu suất bộ truyền đai)", "", 0.95, 0.5, 1),
        num("ratio", "Gear ratio i (hộp giảm tốc motor/puly)", "", 5, 1, 100), num("etaGear", "Gear efficiency (hiệu suất hộp số)", "", 0.9, 0.3, 1)],
        ["d", "L", "teeth", "vmpm", "Fg", "Ff", "Te", "K", "Td", "mesh", "wsel", "allow", "Ti", "shaft"]],
      ["Motor (động cơ)", motorFields("auto-servo", 10), ["nMotor", "pick", "tRated", "Trun", "Trms", "Tpeak", "jr"]]
    ],
    calc: {
      ...beltCalc(["stroke", "overhang", "z1", "type"]),
      d: calc("Pitch diameter (đường kính vòng chia puly)", "mm", ({ r }) => r.d, ["z1", "type"], "Số răng × Bước đai ÷ π", ({ p, r }, n) => `${n(p.z1)} × ${n(B.BELTS[p.type].pitch, 3)} ÷ π = ${n(r.d)} mm`),
      vmpm: calc("Belt speed (tốc độ đai)", "m/min", ({ r }) => r.vmpm, ["v"], "Vận tốc (mm/s) × 60 ÷ 1000"),
      Fg: calc("Gravity force (lực trọng trường dọc trục)", "N", ({ r }) => r.Fg, ["m", "angle"], "m × g × sinθ", ({ p, r }, n) => `${n(p.m)} × 9.81 × sin(${n(p.angle)}°) = ${n(r.Fg)} N`),
      Ff: calc("Friction force (lực ma sát)", "N", ({ r }) => r.Ff, ["mu", "m", "angle"], "μ × m × g × cosθ", ({ p, r }, n) => `${n(p.mu)} × ${n(p.m)} × 9.81 × cos(${n(p.angle)}°) = ${n(r.Ff)} N`),
      nMotor: calc("Motor speed (tốc độ motor)", "rpm", ({ r }) => r.nMotor, ["v", "d", "ratio"], "Vận tốc ÷ (π × d) × 60 × i")
    },
    tiles: ["Te", "Td", "wsel", "L", "nMotor", "pick", "Trun", "Tpeak", "Trms", "jr", "Ti", "shaft"],
    compute: make(B.linear), note, tips
  };
  window.H871_CALC = { id: "beltdrive", tools: { rotary, linear } };
})();

/* Belt conveyor calculator configuration. */
(() => {
  "use strict";
  const C = window.H871Conveyor, { num, sel, calc, motorFields, motorCalc, withMotor } = window.H871Fields;
  const tool = {
    speedLabel: "Belt speed (tốc độ đai, m/s)",
    groups: [
      ["Load & layout (tải và bố trí)", [
        num("m", "Total load on belt (tổng khối lượng sản phẩm trên đai)", "kg", 30, 0, null, ["Lấy trường hợp băng đầy nhất: số sản phẩm tối đa × khối lượng mỗi sản phẩm, kể cả khi bị dồn ứ.", []]),
        num("mBelt", "Belt mass (khối lượng toàn bộ vòng đai)", "kg", 4, 0, null, ["≈ tổng chiều dài đai × bề rộng × khối lượng trên m². Đai PVC/PU mỏng khoảng 1–3 kg/m².", []]),
        num("mRoll", "Support roller rotating mass (khối lượng quay của con lăn đỡ)", "kg", 0, 0, null, ["Đỡ bằng tấm trượt thì để 0.", []]),
        num("angle", "Incline angle (góc nghiêng, âm là đi xuống)", "°", 0, -30, 30),
        num("fExt", "External force (lực cản thêm: gạt, chặn, dừng phôi)", "N", 0, 0)], ["F"]],
      ["Friction (ma sát đỡ đai)", [
        num("f", "Carry side coefficient f (hệ số cản nhánh mang tải)", "", 0.3, 0, 1.5, ["MISUMI: con lăn đỡ 0.05; con lăn kèm tấm thép 0.2–0.3; tấm thép 0.4–0.5; ván ép 0.5–0.6; thêm 0.2 nếu dùng mũi đỡ (knife edge).", [0.05, 0.3, 0.4, 0.6]]),
        num("fRet", "Return side coefficient (hệ số cản nhánh về)", "", 0.05, 0, 1.5, ["Nhánh về chạy trên con lăn ≈ 0.05.", [0.05]])], ["Ffr", "Fg"]],
      ["Motion (chuyển động)", [
        num("v", "Belt speed (tốc độ đai)", "m/min", 12, 0.1, 300, ["Băng tải cấp phôi lắp ráp thường 3–20 m/min.", [6, 12, 20]]),
        num("ta", "Accel / decel time (thời gian tăng, giảm tốc)", "s", 0.5, 0.02, 60),
        num("tRun", "Constant run time (thời gian chạy đều mỗi chu kỳ)", "s", 5, 0, 1e5), num("tStop", "Stop time (thời gian dừng mỗi chu kỳ)", "s", 2, 0, 1e5)], []],
      ["Pulley & belt (puly và đai)", [
        num("pulley", "Drive pulley diameter (đường kính puly chủ động)", "mm", 60, 10, 1000),
        num("mPulley", "Mass of one pulley (khối lượng 1 puly)", "kg", 1.2, 0),
        num("width", "Belt width (bề rộng đai)", "mm", 300, 10, 3000),
        sel("ply", "Belt construction (số lớp bố của đai PU/PVC)", "1", [["1", "1 lớp: cho phép 4 N/mm"], ["2", "2 lớp: cho phép 6 N/mm"]]),
        num("muP", "Pulley–belt friction μ (ma sát puly – đai)", "", 0.3, 0.05, 1, ["MISUMI: puly thép trần khô 0.2–0.3, ướt 0.15–0.2; puly bọc cao su khô 0.3–0.35, ướt 0.2–0.25.", [0.2, 0.3, 0.35]]),
        num("wrap", "Wrap angle (góc ôm puly chủ động)", "°", 180, 90, 270)], ["Fpeak", "K", "Tmax", "Tslack", "shaft"]],
      ["Transmission (truyền động)", [
        sel("ratioMode", "Gear ratio selection (chọn tỉ số truyền)", "auto", [["auto", "Auto (tỉ số tiêu chuẩn không vượt tốc độ định mức)"], ["manual", "Tự nhập"]]),
        num("ratio", "Gear ratio i (tỉ số truyền motor/puly)", "", 25, 0.5, 1000),
        num("etaGear", "Gear efficiency (hiệu suất hộp số, xích, đai truyền)", "", 0.8, 0.1, 1, ["Hành tinh, đai răng ≈ 0.95; hộp giảm tốc motor nhỏ 0.7–0.85; trục vít bánh vít 0.4–0.7.", [0.7, 0.8, 0.95]]),
        num("eta", "Pulley bearing efficiency (hiệu suất ổ puly)", "", 0.95, 0.5, 1)], ["nPulley", "nMotor"]],
      ["Motor (động cơ)", motorFields("auto-induction", 30), ["pick", "tRated", "Trun", "Trms", "Tpeak", "jr"]]
    ],
    calc: {
      Ffr: calc("Friction resistance (lực cản ma sát)", "N", ({ r }) => r.Ffr, ["f", "fRet", "m", "mBelt", "mRoll", "angle"], "g × [ f × (Tải + ½ Đai) × cosθ + f_về × (½ Đai × cosθ + Con lăn) ]", ({ p, r }, n) => `9.81 × [${n(p.f)} × (${n(p.m)} + ${n(p.mBelt / 2)}) + ${n(p.fRet)} × (${n(p.mBelt / 2)} + ${n(p.mRoll)})] → ${n(r.Ffr)} N`),
      Fg: calc("Incline force (thành phần trọng lực)", "N", ({ r }) => r.Fg, ["m", "angle"], "Tải × g × sinθ (khối lượng đai hai nhánh tự cân bằng)", ({ p, r }, n) => `${n(p.m)} × 9.81 × sin(${n(p.angle)}°) = ${n(r.Fg)} N`),
      F: calc("Effective tension (lực kéo hiệu dụng khi chạy đều)", "N", ({ r }) => r.F, ["Ffr", "Fg", "fExt"], "Lực ma sát + Trọng lực dọc băng + Lực cản thêm", ({ p, r }, n) => `${n(r.Ffr)} + ${n(r.Fg)} + ${n(p.fExt)} = ${n(r.F)} N`),
      Fpeak: calc("Peak effective tension (lực kéo lớn nhất khi tăng tốc)", "N", ({ r }) => r.Fpeak, ["F", "m", "mBelt", "mRoll", "v", "ta"], "Lực kéo chạy đều + (Tải + Đai + Con lăn) × Gia tốc", ({ p, r }, n) => `${n(r.F)} + ${n(p.m + p.mBelt + p.mRoll)} × ${n(r.acc, 3)} = ${n(r.Fpeak)} N`),
      K: calc("Wrap factor K (hệ số góc ôm)", "", ({ r }) => r.K, ["muP", "wrap"], "e^(μθ) ÷ (e^(μθ) − 1), θ tính bằng radian", ({ p, r }, n) => `μ = ${n(p.muP)}, θ = ${n(p.wrap)}° → K = ${n(r.K)}`),
      Tmax: calc("Max belt tension (lực căng lớn nhất của đai)", "N", ({ r }) => r.Tmax, ["Fpeak", "K", "width", "ply"], "Giá trị lớn hơn giữa: Lực kéo × K (chống trượt) và Lực kéo + Bề rộng × lực căng ban đầu (1.5 hoặc 3 N/mm)", ({ r }, n) => `max(${n(r.T1slip)} ; ${n(r.T1init)}) = ${n(r.Tmax)} N`),
      Tslack: calc("Required slack side tension (lực căng tối thiểu nhánh chùng)", "N", ({ r }) => r.Tslack, ["Tmax", "Fpeak"], "Lực căng lớn nhất − Lực kéo. Cơ cấu căng đai phải giữ được mức này để không trượt", ({ r }, n) => `${n(r.Tmax)} − ${n(r.Fpeak)} = ${n(r.Tslack)} N`),
      shaft: calc("Pulley shaft load (lực lên trục puly)", "N", ({ r }) => r.shaft, ["Tmax", "Tslack"], "Lực căng lớn nhất + Lực căng nhánh chùng (góc ôm 180°). Dùng để chọn ổ bi và tính trục", ({ r }, n) => `${n(r.Tmax)} + ${n(r.Tslack)} = ${n(r.shaft)} N`),
      nPulley: calc("Pulley speed (tốc độ puly)", "rpm", ({ r }) => r.nPulley, ["v", "pulley"], "Tốc độ đai ÷ (π × Đường kính puly)", ({ p, r }, n) => `${n(p.v)} ÷ (π × ${n(p.pulley / 1000, 3)}) = ${n(r.nPulley)} rpm`),
      nMotor: calc("Motor speed (tốc độ motor)", "rpm", ({ r }) => r.nMotor, ["nPulley", "ratio"], "Tốc độ puly × Tỉ số truyền", ({ r }, n) => `${n(r.nPulley)} × ${n(r.i)} = ${n(r.nMotor)} rpm`),
      pick: calc("Selected motor (motor đang dùng)", "", ({ p }) => p.motorName, ["Trun", "Trms", "Tpeak", "jr"], "Auto: cỡ nhỏ nhất trong danh sách đạt tốc độ, moment chạy, RMS, đỉnh và tỉ số quán tính"),
      power: calc("Required power (công suất yêu cầu khi chạy đều)", "W", ({ r }) => r.power, ["F", "v", "etaGear", "eta"], "Lực kéo × Tốc độ đai ÷ (Hiệu suất hộp số × Hiệu suất ổ)", ({ p, r }, n) => `${n(r.F)} × ${n(r.v, 3)} ÷ (${n(p.etaGear)} × ${n(p.eta)}) = ${n(r.power)} W`),
      ...motorCalc
    },
    tiles: ["F", "Fpeak", "power", "nMotor", "nMotor_i", "pick", "Trun", "Tpeak", "jr", "Tmax", "Tslack", "shaft"],
    compute(p) {
      const m = withMotor(p, C.autoMotor);
      const r = C.compute(m.q);
      if (p.ratioMode === "auto") m.set.ratio = r.i;
      m.lock.push(["ratio", p.ratioMode === "auto"]);
      return { r, p: m.q, set: m.set, lock: m.lock, why: m.why };
    },
    note: "Giả thiết: tải phân bố đều, puly đặc, truyền động ở đầu kéo; chưa tính lực gạt phôi ngang, ma sát do sản phẩm tích đống trên đai đang chạy, moment do phanh.",
    tips: [
      ["Bố trí", ["Đặt puly chủ động ở đầu kéo (đầu ra sản phẩm) để nhánh mang tải ở trạng thái căng.", "Puly nên có độ tang trống (crown) để đai tự định tâm; băng ngắn mà rộng rất dễ lệch đai.", "Cơ cấu căng đai đặt ở puly bị động, chỉnh được hai bên độc lập, hành trình khoảng 1–2% chiều dài đai."]],
      ["Chọn motor", ["Tính với trường hợp băng đầy tải và khởi động khi đang đầy, không chỉ lúc chạy đều.", "Cần đổi tốc độ khi chạy thử: dùng motor giảm tốc + biến tần hoặc brushless, chừa dải điều chỉnh.", "Băng chạy index (dừng đúng vị trí): dùng servo hoặc stepper, và đai răng nếu cần lặp lại chính xác."]],
      ["Lỗi hay gặp", ["Đai trượt khi khởi động: tăng góc ôm bằng puly ép, bọc cao su puly hoặc tăng lực căng.", "Đỡ đai bằng tấm thép rộng và tải nặng làm ma sát tăng mạnh: đo thử lực kéo bằng lực kế trước khi chốt motor.", "Lực căng quá lớn làm cong trục puly và nóng ổ bi: kiểm tra lại trục theo lực lên trục ở trên."]]
    ]
  };
  tool.calc.nMotor_i = calc("Gear ratio used (tỉ số truyền đang dùng)", "", ({ r }) => r.i, ["ratio", "nPulley"], "Auto: tỉ số tiêu chuẩn lớn nhất sao cho tốc độ motor không vượt định mức", ({ r }, n) => `i = ${n(r.i)}`);
  window.H871_CALC = { id: "conveyor", tools: { conveyor: tool } };
})();

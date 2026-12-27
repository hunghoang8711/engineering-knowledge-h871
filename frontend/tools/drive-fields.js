/* Field helpers and the motor section shared by the conveyor and belt pages. */
(() => {
  "use strict";
  const D = window.H871Drive, SF = window.H871Safety;
  const num = (k, label, unit, def, min, max, hint) => ({ k, label, unit, def, min, max, hint });
  const sel = (k, label, def, options, hint) => ({ k, label, def, options, hint });
  const calc = (label, unit, v, deps, f, s) => ({ label, unit, v, deps, f, s });
  const motorOptions = [["auto-servo", "Auto servo (tự chọn servo nhỏ nhất đạt)"], ["auto-induction", "Auto gear motor (tự chọn motor giảm tốc nhỏ nhất đạt)"],
    ...Object.keys(D.MOTORS).map((k) => [k, k]), ["manual", "Tự nhập theo catalog"]];
  const motorKeys = ["pRated", "nRated", "kMax", "jMotor"];

  const motorFields = (def, jRatio) => [
    sel("motor", "Motor selection (chọn motor; giá trị điển hình, kiểm tra lại catalog)", def, motorOptions),
    num("pRated", "Rated power (công suất định mức)", "W", 200, 1), num("nRated", "Rated speed (tốc độ định mức theo hãng)", "rpm", 3000, 1),
    num("kMax", "Max / rated torque (moment cực đại ÷ định mức)", "lần", 3, 1, 10, ["Servo thường ≈ 3. Motor giảm tốc không đồng bộ: moment khởi động ≈ 1.5–2.5.", [2, 3]]),
    num("jMotor", "Rotor inertia J_M (quán tính rotor)", "kg·cm²", 0.22, 0.001),
    sel("sfMode", "Safety factor mode (cách lấy hệ số an toàn)", "auto", [["auto", "Auto theo hướng trục"], ["manual", "Nhập tay"]]),
    num("sf", "Safety factor (hệ số an toàn moment)", "", 1.5, 1, 10, ["1.2–1.5 khi tải đã rõ; 2 khi tải chưa chắc chắn (băng tải hay bị đặt quá tải).", [1.2, 1.5, 2]]),
    num("jRatioMax", "Inertia ratio limit (tỉ số quán tính cho phép)", "lần", jRatio, 1, null, ["Servo đáp ứng nhanh ≤ 5, thường ≤ 10. Gear motor/biến tần chạy chậm có thể tới 30 hoặc hơn.", [5, 10, 30]])
  ];
  const motorCalc = {
    tRated: calc("Rated torque (moment định mức motor)", "N·m", ({ r }) => r.tRated, ["pRated", "nRated"], "Công suất định mức × 60 ÷ (2π × Tốc độ định mức)", ({ p, r }, n) => `${n(p.pRated)} × 60 ÷ (2π × ${n(p.nRated)}) = ${n(r.tRated, 3)} N·m`),
    Trun: calc("Required running torque (moment chạy đều × hệ số an toàn)", "N·m", ({ p, r }) => r.Trun * p.sf, ["sf"], "Moment tải quy về motor (đã chia tỉ số truyền và hiệu suất) × Hệ số an toàn", ({ p, r }, n) => `${n(r.Trun, 3)} × ${n(p.sf)} = ${n(r.Trun * p.sf, 3)} N·m`),
    Trms: calc("Required RMS torque (moment hiệu dụng)", "N·m", ({ p, r }) => r.Trms * p.sf, ["Tpeak", "sf"], "√(Σ Moment² × Thời gian ÷ Chu kỳ) × Hệ số an toàn", ({ p, r }, n) => `${n(r.Trms, 3)} × ${n(p.sf)} = ${n(r.Trms * p.sf, 3)} N·m`),
    Tpeak: calc("Required peak torque (moment đỉnh)", "N·m", ({ p, r }) => r.Tpeak * p.sf, ["ta", "sf", "jMotor"], "(Moment tải khi tăng tốc quy về motor + J_M × Gia tốc góc motor) × Hệ số an toàn", ({ p, r }, n) => `${n(r.Tpeak, 3)} × ${n(p.sf)} = ${n(r.Tpeak * p.sf, 3)} N·m`),
    jr: calc("Inertia ratio (tỉ số quán tính)", "lần", ({ r }) => r.inertiaRatio, ["jMotor"], "Quán tính tải quy về trục motor ÷ Quán tính rotor", ({ p, r }, n) => `${n(r.JL * 1e4, 3)} ÷ ${n(p.jMotor, 3)} = ${n(r.inertiaRatio)}`)
  };
  // Resolve the motor selection into catalog values before computing.
  function withMotor(input, auto) {
    // Incline or vertical axis -> gravity factor, unless typed by hand.
    const manual = input.sfMode === "manual", s = manual ? { v: input.sf, why: "Hệ số nhập tay." } : SF.motor(Math.abs(input.angle || 0) > 5);
    const p = { ...input, sf: s.v };
    const why = { sf: s.why + (!manual && input.angle === undefined ? " Trang này không có góc trục: nếu tải có trọng lực, chuyển sang nhập tay và lấy 2." : "") };
    let name = p.motor;
    const m = /^auto-(\w+)$/.exec(name || "");
    if (m) name = auto(p, m[1]) || Object.keys(D.MOTORS).filter((k) => D.MOTORS[k][0] === m[1]).pop();
    const set = {};
    const q = { ...p, motorType: "manual", motorName: "Tự nhập" };
    if (D.MOTORS[name]) {
      const [type, W, rpm, kMax, J] = D.MOTORS[name];
      Object.assign(q, { motorType: type, motorName: name, pRated: W, nRated: rpm, kMax, jMotor: J });
      motorKeys.forEach((k) => (set[k] = q[k]));
      if (m && !auto(p, m[1])) q.motorName = "Không có cỡ đạt (đang hiện " + name + ")";
    }
    if (!manual) set.sf = s.v;
    return { q, set, why, lock: [...motorKeys.map((k) => [k, p.motor !== "manual"]), ["sf", !manual]] };
  }
  window.H871Fields = { num, sel, calc, motorFields, motorCalc, withMotor };
})();

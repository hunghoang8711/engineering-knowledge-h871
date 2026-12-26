/* Belt conveyor sizing. Method: effective tension per MISUMI flat belt selection, wrap factor from Euler's belt equation.
 * Units: mass kg, force N, length mm, belt speed m/min, time s, torque N·m, jMotor kg·cm². */
(function (root) {
  "use strict";
  const D = typeof module !== "undefined" && module.exports ? require("./drive-common.js") : root.H871Drive;
  const G = D.G;
  const RATIOS = [1, 3, 3.6, 5, 6, 7.5, 9, 10, 12.5, 15, 18, 20, 25, 30, 36, 50, 60, 75, 90, 100, 120, 150, 180];
  const PLY = { "1": [4, 1.5], "2": [6, 3] }; // allowable tension, initial tension (N per mm width)

  function compute(p) {
    const th = p.angle * Math.PI / 180, cos = Math.cos(th), half = p.mBelt / 2;
    const Ffr = G * (p.f * (p.m + half) * cos + p.fRet * (half * cos + p.mRoll));
    const Fg = p.m * G * Math.sin(th);
    const F = Ffr + Fg + p.fExt;
    const v = p.v / 60; // m/s
    const r = p.pulley / 2000; // m
    const nPulley = v / (2 * Math.PI * r) * 60;
    const fit = RATIOS.filter((k) => k * nPulley <= p.nRated * 1.001).pop() || 1;
    const i = p.ratioMode === "auto" ? fit : p.ratio;
    const nMotor = nPulley * i;
    const M = p.m + p.mBelt + p.mRoll; // moving mass at belt speed
    const Jpul = 2 * p.mPulley * r * r / 2; // two solid pulleys
    const eta = p.etaGear * p.eta, J = p.jMotor * 1e-4;
    const acc = v / p.ta, td = p.ta;
    const phases = [];
    const push = (name, t, v0, v1) => {
      if (t <= 1e-9) return;
      const a = (v1 - v0) / t, dir = v0 || v1 ? 1 : 0;
      const Fq = dir ? F + M * a : Fg;
      const T = dir ? D.motorTorque(Fq * r + Jpul * a / r, 1, i, eta, J, a / r * i) : Fg * r / i;
      phases.push({ name, t, v0, v1, F: Fq, T });
    };
    push("Accel (tăng tốc)", p.ta, 0, v);
    push("Constant (chạy đều)", p.tRun, v, v);
    push("Decel (giảm tốc)", td, v, 0);
    push("Stop (dừng)", p.tStop, 0, 0);
    const s = D.stats(phases);
    const Trun = Math.abs(D.motorTorque(F * r, 1, i, eta, 0, 0));
    const JL = (M * r * r + Jpul) / (i * i);
    const inertiaRatio = JL / J;
    const tRated = D.ratedTorque(p.pRated, p.nRated), tMax = tRated * p.kMax;

    // Belt tension
    const Fpeak = Math.max(...phases.map((q) => Math.abs(q.F)));
    const e = Math.exp(p.muP * p.wrap * Math.PI / 180), K = e / (e - 1);
    const [allow, tc] = PLY[p.ply];
    const T1slip = Fpeak * K, T1init = Fpeak + p.width * tc;
    const Tmax = Math.max(T1slip, T1init), Tslack = Tmax - Fpeak;
    const stress = Tmax / p.width;
    const shaft = 2 * Tmax - Fpeak;
    const power = Math.abs(F) * v / (F >= 0 ? eta : 1);

    const x = { nMotor, Trun, Trms: s.Trms, Tpeak: s.Tpeak, inertiaRatio, tRated, tMax };
    const checks = D.motorChecks(p, x);
    checks.push({ key: "belt", label: "Belt tension per width (lực căng trên mm bề rộng đai)", value: stress, limit: allow, unit: "N/mm", ok: stress <= allow, hint: "Tăng bề rộng đai, dùng đai 2 lớp bố hoặc puly bọc cao su" });
    const warnings = [];
    const vAct = p.nRated / i * 2 * Math.PI * r; // m/min at rated speed
    if (p.motorType === "induction" && Math.abs(vAct - p.v) / p.v > 0.1) warnings.push("Gear motor chạy ở tốc độ định mức cho băng tải " + vAct.toFixed(1) + " m/min, lệch hơn 10% so với yêu cầu: đổi tỉ số truyền, đường kính puly hoặc dùng biến tần.");
    if (Math.abs(p.angle) > 1) warnings.push("Băng tải nghiêng: cần motor có phanh hoặc cơ cấu chống chạy ngược.");
    if (Math.abs(p.angle) > 18) warnings.push("Góc nghiêng trên khoảng 18°: sản phẩm dễ trượt trên đai trơn, dùng đai nhám hoặc đai có gân.");
    if (p.pulley < 30) warnings.push("Puly rất nhỏ: kiểm tra đường kính puly tối thiểu của đai.");
    return { Ffr, Fg, F, Fpeak, v, nPulley, i, fit, nMotor, phases, ...s, Trun, JL, inertiaRatio, tRated, tMax, K, T1slip, T1init, Tmax, Tslack, stress, allow, shaft, power, acc, vAct, checks, warnings, ok: checks.every((c) => c.ok) };
  }

  // Smallest preset of the chosen family that passes the motor checks.
  function autoMotor(p, family) {
    return Object.keys(D.MOTORS).filter((k) => D.MOTORS[k][0] === family).find((k) => {
      const [type, W, rpm, kMax, J] = D.MOTORS[k];
      return compute({ ...p, motorType: type, pRated: W, nRated: rpm, kMax, jMotor: J }).checks.filter((c) => c.key !== "belt").every((c) => c.ok);
    }) || null;
  }

  const api = { compute, autoMotor, RATIOS };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.H871Conveyor = api;
})(this);

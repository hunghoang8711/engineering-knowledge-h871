/* Shared by the conveyor and belt drive calculators: motion phases, motor presets, motor checks. Pure, no DOM. */
(function (root) {
  "use strict";
  const G = 9.80665;
  // [type, rated W, rated rpm, max/rated torque, rotor inertia kg·cm²] - typical values, replace with the maker's catalog.
  const MOTORS = {
    "Servo 100 W": ["servo", 100, 3000, 3, 0.045], "Servo 200 W": ["servo", 200, 3000, 3, 0.22], "Servo 400 W": ["servo", 400, 3000, 3, 0.37],
    "Servo 750 W": ["servo", 750, 3000, 3, 1.26], "Servo 1 kW": ["servo", 1000, 3000, 3, 2.0], "Servo 1.5 kW": ["servo", 1500, 3000, 3, 2.9], "Servo 2 kW": ["servo", 2000, 3000, 3, 3.8],
    "Gear motor 25 W": ["induction", 25, 1350, 2, 0.3], "Gear motor 40 W": ["induction", 40, 1350, 2, 0.75], "Gear motor 60 W": ["induction", 60, 1350, 2, 1.1],
    "Gear motor 90 W": ["induction", 90, 1350, 2, 1.6], "Gear motor 200 W": ["induction", 200, 1400, 2, 4], "Gear motor 400 W": ["induction", 400, 1400, 2, 9], "Gear motor 750 W": ["induction", 750, 1400, 2, 20]
  };
  const ratedTorque = (W, rpm) => W * 60 / (2 * Math.PI * rpm);
  // Trapezoidal move given peak speed, accel time and total moving distance (triangular when too short).
  function trapezoid(dist, v, ta) {
    const a = v / ta;
    if (dist >= v * ta) return { v, a, t1: ta, t2: (dist - v * ta) / v, t3: ta, triangular: false };
    const t = Math.sqrt(dist / a);
    return { v: a * t, a, t1: t, t2: 0, t3: t, triangular: true };
  }
  function stats(phases) {
    const cycle = phases.reduce((s, q) => s + q.t, 0);
    return { cycle, Tpeak: Math.max(...phases.map((q) => Math.abs(q.T))), Trms: Math.sqrt(phases.reduce((s, q) => s + q.T * q.T * q.t, 0) / cycle) };
  }
  // Position (in units of v*t), speed and phase at time t within the cycle.
  function stateAt(phases, cycle, t) {
    let x = 0, t0 = 0; const tt = ((t % cycle) + cycle) % cycle;
    for (let k = 0; k < phases.length; k++) {
      const q = phases[k];
      if (tt <= t0 + q.t || k === phases.length - 1) {
        const dt = Math.min(tt - t0, q.t), a = (q.v1 - q.v0) / q.t;
        return { x: x + q.v0 * dt + a * dt * dt / 2, v: q.v0 + a * dt, phase: q };
      }
      x += (q.v0 + q.v1) / 2 * q.t; t0 += q.t;
    }
  }
  // Motor shaft torque: load torque at the drive pulley Tp, total ratio i, efficiency eta, rotor inertia J (kg·m²), motor accel alpha.
  const motorTorque = (Tp, dir, i, eta, J, alpha) => Tp / i * (Tp * dir >= 0 ? 1 / eta : eta) + J * alpha;
  function motorChecks(p, x) {
    return [
      { key: "speed", label: "Motor speed (tốc độ motor)", value: x.nMotor, limit: p.nRated * 1.001, unit: "rpm", ok: x.nMotor <= p.nRated * 1.001, hint: "Giảm tỉ số truyền hoặc giảm tốc độ" },
      { key: "trun", label: "Running torque (moment chạy đều)", value: x.Trun * p.sf, limit: x.tRated, unit: "N·m", ok: x.Trun * p.sf <= x.tRated, hint: "Chọn motor lớn hơn hoặc tăng tỉ số truyền" },
      { key: "trms", label: "RMS torque (moment hiệu dụng)", value: x.Trms * p.sf, limit: x.tRated, unit: "N·m", ok: x.Trms * p.sf <= x.tRated, hint: "Chọn motor lớn hơn hoặc giảm số lần khởi động" },
      { key: "tpeak", label: "Peak torque (moment đỉnh khi tăng tốc)", value: x.Tpeak * p.sf, limit: x.tMax, unit: "N·m", ok: x.Tpeak * p.sf <= x.tMax, hint: "Tăng thời gian tăng tốc hoặc chọn motor lớn hơn" },
      { key: "inertia", label: "Inertia ratio J_L/J_M (tỉ số quán tính)", value: x.inertiaRatio, limit: p.jRatioMax, unit: "lần", ok: x.inertiaRatio <= p.jRatioMax, hint: "Tăng tỉ số truyền hoặc chọn motor quán tính lớn hơn" }
    ];
  }
  const api = { G, MOTORS, ratedTorque, trapezoid, stats, stateAt, motorTorque, motorChecks };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.H871Drive = api;
})(this);

/* Ball screw + servo motor sizing. Pure functions, no DOM.
 * Units: mass kg, force N, length mm, speed mm/s, time s, torque N·m, inertia kg·m², angle deg.
 * Axis positive direction = "go" stroke (upward when angle > 0).
 */
(function (root) {
  "use strict";
  const G = 9.80665, E = 2.06e5 /* MPa */, RHO = 7850 /* kg/m³ */, SIGMA = 147 /* MPa */;
  // lambda: critical speed factor, eta: buckling factor
  const MOUNTS = {
    "fixed-fixed": { label: "Fixed – Fixed (cố định – cố định)", lambda: 4.730, eta: 4 },
    "fixed-supported": { label: "Fixed – Supported (cố định – đỡ)", lambda: 3.927, eta: 2 },
    "supported-supported": { label: "Supported – Supported (đỡ – đỡ)", lambda: Math.PI, eta: 1 },
    "fixed-free": { label: "Fixed – Free (cố định – tự do)", lambda: 1.875, eta: 0.25 }
  };

  // Trapezoidal profile; becomes triangular (same accel/decel rates) when the stroke is too short.
  function profile(stroke, vmax, ta, td) {
    const acc = vmax / ta, dec = vmax / td;
    let v = vmax, t1 = ta, t3 = td, sc = stroke - vmax * (ta + td) / 2, triangular = false;
    if (sc < 0) {
      triangular = true; sc = 0;
      v = Math.sqrt(2 * stroke * acc * dec / (acc + dec)); t1 = v / acc; t3 = v / dec;
    }
    return { v, acc, dec, t1, t2: sc / v, t3, s1: v * t1 / 2, s2: sc, s3: v * t3 / 2, triangular, time: t1 + sc / v + t3 };
  }

  function compute(p) {
    const m = p.mTool + p.mWork;
    const th = p.angle * Math.PI / 180;
    const sin = Math.sin(th), cos = Math.abs(Math.cos(th));
    const Fg = m * G * sin;                    // gravity along the axis
    const Ff = p.mu * m * G * cos + p.fGuide;  // guide friction + seal drag
    const prof = profile(p.stroke, p.vmax, p.ta, p.td);
    const mount = MOUNTS[p.mount] || MOUNTS["fixed-supported"];

    const lead = p.lead / 1000, i = p.ratio;
    const beta = Math.atan(p.lead / (Math.PI * p.pcd));
    const Tpre = 0.05 * Math.pow(Math.tan(beta), -0.5) * p.preload * lead / (2 * Math.PI); // at screw
    const Js = Math.PI * RHO * (p.screwLength / 1000) * Math.pow(p.dia / 1000, 4) / 32;
    const Jmass = m * Math.pow(lead / (2 * Math.PI), 2);
    const JL = (Js + Jmass) / (i * i) + p.jCoupling;

    const phases = [];
    const push = (name, t, dir, a, v0, v1) => {
      if (t <= 1e-9) return;
      const moving = dir !== 0;
      const aSI = a / 1000; // signed, m/s²
      const F = moving ? m * aSI + Fg + dir * Ff + (dir > 0 ? p.fExt : 0) : Fg;
      let Tm;
      if (moving) {
        const alphaS = aSI / lead * 2 * Math.PI;
        const driving = F * dir >= 0;
        const Tf = F * lead / (2 * Math.PI) * (driving ? 1 / p.eta : p.eta);
        const Ts = Tf + Js * alphaS + dir * (Tpre + p.tBearing);
        const gear = i === 1 ? 1 : (Ts * dir >= 0 ? 1 / p.etaGear : p.etaGear);
        Tm = Ts / i * gear + (p.jMotor + p.jCoupling) * alphaS * i;
      } else {
        Tm = Fg * lead / (2 * Math.PI) / i; // holding torque, conservative (no friction help)
      }
      phases.push({ name, t, dir, a, v0, v1, F, T: Tm });
    };
    push("Accel (tăng tốc, đi)", prof.t1, 1, prof.acc, 0, prof.v);
    push("Constant (chạy đều, đi)", prof.t2, 1, 0, prof.v, prof.v);
    push("Decel (giảm tốc, đi)", prof.t3, 1, -prof.dec, prof.v, 0);
    push("Dwell (dừng)", p.dwell, 0, 0, 0, 0);
    push("Accel (tăng tốc, về)", prof.t1, -1, -prof.acc, 0, -prof.v);
    push("Constant (chạy đều, về)", prof.t2, -1, 0, -prof.v, -prof.v);
    push("Decel (giảm tốc, về)", prof.t3, -1, prof.dec, -prof.v, 0);
    push("Dwell (dừng)", p.dwell, 0, 0, 0, 0);

    const cycle = phases.reduce((s, q) => s + q.t, 0);
    const moving = phases.filter((q) => q.dir !== 0);
    const Fmax = Math.max(...moving.map((q) => Math.abs(q.F)), Math.abs(Fg));
    const Tpeak = Math.max(...phases.map((q) => Math.abs(q.T)));
    const Trms = Math.sqrt(phases.reduce((s, q) => s + q.T * q.T * q.t, 0) / cycle);
    const nScrew = prof.v / p.lead * 60, nMotor = nScrew * i;

    // Mean load and life (phase mean speed).
    // Preloaded nut: equivalent load per nut side (ISO 3408-5); preload stops acting above 2^1.5 * Fp.
    // The more heavily loaded side governs.
    const lift = Math.pow(2, 1.5) * p.preload;
    const sideLoad = (F, side) => {
      if (!(p.preload > 0)) return Math.abs(F);
      const x = F * side, ax = Math.abs(F);
      if (ax >= lift) return x > 0 ? ax : 0;
      const loaded = p.preload * Math.pow(1 + ax / lift, 1.5);
      return x >= 0 ? loaded : Math.max(0, loaded - ax);
    };
    let sumNt = 0; const sum = [0, 0];
    moving.forEach((q) => {
      const n = (Math.abs(q.v0) + Math.abs(q.v1)) / 2 / p.lead * 60;
      [1, -1].forEach((side, k) => (sum[k] += Math.pow(sideLoad(q.F, side), 3) * n * q.t));
      sumNt += n * q.t;
    });
    const Fm = Math.cbrt(Math.max(...sum) / sumNt);
    const nMean = sumNt / cycle; // rpm averaged over the whole cycle incl. dwell
    const Lrev = Fm > 0 ? Math.pow(p.ca / (p.fw * Fm), 3) * 1e6 : Infinity;
    const Lh = Lrev / (nMean * 60);
    const Lkm = Lrev * p.lead / 1e6;

    const I = Math.PI * Math.pow(p.root, 4) / 64;
    const Ncrit = 0.8 * 60 * mount.lambda ** 2 / (2 * Math.PI * p.lb ** 2) * (p.root / 4) * Math.sqrt(E * 1000 / (RHO * 1e-9));
    const Pbuck = 0.5 * mount.eta * Math.PI ** 2 * E * I / p.lb ** 2;
    const Pyield = SIGMA * Math.PI * p.root ** 2 / 4;
    const Paxial = Math.min(Pbuck, Pyield);
    const DN = p.pcd * nScrew;
    const fs = p.c0a / Fmax;
    const inertiaRatio = JL / p.jMotor;
    const Thold = Math.abs(Fg) * lead / (2 * Math.PI) / i;
    const power = Math.max(...moving.map((q) => Math.abs(q.T))) * nMotor * 2 * Math.PI / 60;

    const g = guide(p, phases);
    g.fs = p.gC0 / g.Pmax;
    g.Lkm = Math.pow(p.gC / (p.gfw * g.Pm), 3) * 50;
    g.Lh = g.Lkm / (g.travel / 1e6 * 3600 / cycle);
    // Minimum ratings a block / screw must have; independent of the part currently selected.
    g.Creq = p.gfw * g.Pm * Math.cbrt(p.lifeReq * (g.travel / 1e6 * 3600 / cycle) / 50);
    g.C0req = p.gFsMin * g.Pmax;
    const caReq = p.fw * Fm * Math.cbrt(p.lifeReq * 60 * nMean / 1e6), c0aReq = p.fsMin * Fmax;

    const checks = [
      { key: "speed", label: "Motor speed (tốc độ motor)", value: nMotor, limit: p.nRated, unit: "rpm", ok: nMotor <= p.nRated, hint: "Tăng lead hoặc giảm tỉ số truyền" },
      { key: "trms", label: "RMS torque (moment hiệu dụng)", value: Trms * p.sf, limit: p.tRated, unit: "N·m", ok: Trms * p.sf <= p.tRated, hint: "Chọn motor lớn hơn, tăng tỉ số truyền hoặc giảm lead" },
      { key: "tpeak", label: "Peak torque (moment đỉnh)", value: Tpeak * p.sf, limit: p.tMax, unit: "N·m", ok: Tpeak * p.sf <= p.tMax, hint: "Tăng thời gian tăng/giảm tốc hoặc chọn motor lớn hơn" },
      { key: "inertia", label: "Inertia ratio J_L/J_M (tỉ số quán tính)", value: inertiaRatio, limit: p.jRatioMax, unit: "lần", ok: inertiaRatio <= p.jRatioMax, hint: "Tăng tỉ số truyền, giảm lead hoặc chọn motor quán tính lớn" },
      { key: "ncrit", label: "Critical speed (tốc độ tới hạn trục vít)", value: nScrew, limit: Ncrit, unit: "rpm", ok: nScrew <= Ncrit, hint: "Tăng đường kính, giảm chiều dài hoặc đổi kiểu gối đỡ" },
      { key: "dn", label: "DN value (giá trị DN)", value: DN, limit: p.dnMax, unit: "", ok: DN <= p.dnMax, hint: "Tăng lead hoặc chọn nut tốc độ cao" },
      { key: "buckling", label: "Axial load – buckling (tải dọc trục, mất ổn định)", value: Fmax, limit: Paxial, unit: "N", ok: Fmax <= Paxial, hint: "Tăng đường kính trục hoặc giảm chiều dài chịu nén" },
      { key: "static", label: "Static safety factor C0a/Fmax (hệ số an toàn tĩnh)", value: fs, limit: p.fsMin, unit: "", min: true, ok: fs >= p.fsMin, hint: "Chọn nut có C0a lớn hơn" },
      { key: "life", label: "Life L10h (tuổi thọ)", value: Lh, limit: p.lifeReq, unit: "h", min: true, ok: Lh >= p.lifeReq, hint: "Chọn trục có Ca lớn hơn" }
    ];
    checks.push(
      { key: "gfs", label: "Guide static safety factor (hệ số an toàn tĩnh ray)", value: g.fs, limit: p.gFsMin, unit: "", min: true, ok: g.fs >= p.gFsMin, hint: "Chọn block lớn hơn hoặc tăng khoảng cách block / ray" },
      { key: "glife", label: "Guide life (tuổi thọ ray trượt)", value: g.Lh, limit: p.lifeReq, unit: "h", min: true, ok: g.Lh >= p.lifeReq, hint: "Chọn block có C lớn hơn hoặc giảm độ lệch trọng tâm" }
    );

    return {
      guide: g, caReq, c0aReq,
      m, Fg, Ff, profile: prof, phases, cycle, Fmax, Fm, nMean, nScrew, nMotor, Tpre, Js, Jmass, JL, inertiaRatio,
      Tpeak, Trms, Thold, power, Lrev, Lh, Lkm, Ncrit, Pbuck, Pyield, DN, fs, leadAngle: beta * 180 / Math.PI,
      checks, ok: checks.every((c) => c.ok)
    };
  }

  /* Linear guide: 2 rails x 2 blocks, rigid table, equal block stiffness, axis tilted about its lateral direction.
   * x along the axis, y lateral from the centre line, z above the block reference plane (mm).
   * Loads: table+tool at (0, 0, hTool), workpiece at (wx, wy, wz), screw thrust at height hScrew.
   * Equivalent block load = |radial / reverse-radial| + |lateral| (four-way equal load block). */
  function guide(p, phases) {
    const sin = Math.sin(p.angle * Math.PI / 180), cos = Math.cos(p.angle * Math.PI / 180);
    const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    const loads = phases.map((q) => {
      const a = q.a / 1000;
      let N = 0, Mx = 0, My = 0, Mz = 0;
      [[p.mTool, 0, 0, p.hTool, 0], [p.mWork, p.wx, p.wy, p.wz, q.dir > 0 ? p.fExt : 0]].forEach(([m, x, y, z, ext]) => {
        const fx = -m * (a + G * sin) - ext, fz = -m * G * cos;
        N -= fz; Mx += y * fz; My += (z - p.hScrew) * fx - x * fz; Mz -= y * fx;
      });
      const S = Math.abs(Mz) / (2 * p.blockSpan);
      return { Mx, My, Mz, blocks: corners.map(([sx, sy]) => Math.abs(N / 4 - sy * Mx / (2 * p.railSpan) + sx * My / (2 * p.blockSpan)) + S) };
    });
    const dist = phases.map((q) => Math.abs(q.v0 + q.v1) / 2 * q.t), total = dist.reduce((s, d) => s + d, 0);
    const mean = corners.map((c, k) => Math.cbrt(loads.reduce((s, l, j) => s + l.blocks[k] ** 3 * dist[j], 0) / total));
    const Pm = Math.max(...mean), Pmax = Math.max(...loads.map((l) => Math.max(...l.blocks)));
    return { loads, Pm, Pmax, travel: total };
  }

  // Position (mm from start), velocity and phase at time t within one cycle.
  function stateAt(result, t) {
    let x = 0, t0 = 0;
    const tt = ((t % result.cycle) + result.cycle) % result.cycle;
    for (let k = 0; k < result.phases.length; k++) {
      const q = result.phases[k];
      if (tt <= t0 + q.t || k === result.phases.length - 1) {
        const dt = Math.min(tt - t0, q.t);
        return { x: x + q.v0 * dt + q.a * dt * dt / 2, v: q.v0 + q.a * dt, phase: q, t: tt };
      }
      x += q.v0 * q.t + q.a * q.t * q.t / 2; t0 += q.t;
    }
  }

  const api = { compute, profile, stateAt, MOUNTS, G };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.H871BallScrew = api;
})(this);

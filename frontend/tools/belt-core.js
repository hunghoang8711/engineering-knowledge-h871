/* Timing belt drive sizing (rotary transmission and linear belt axis).
 * Allowable and installation tensions: MISUMI "How to select a conveyor timing belt" (jointed belt table);
 * transmission use takes 2/3 of the allowable value, as MISUMI's footnote says. Design factor K = K1 + K2 + K3.
 * Units: mass kg, force N, length mm, time s, torque N·m, inertia kg·cm². */
(function (root) {
  "use strict";
  const D = typeof module !== "undefined" && module.exports ? require("./drive-common.js") : root.H871Drive;
  const G = D.G;
  // pitch mm, minimum pulley teeth, width mm: [allowable N, installation tension N]
  const BELTS = {
    S5M: { pitch: 5, zMin: 14, w: { 10: [120, 60], 15: [180, 90], 25: [300, 150] } },
    S8M: { pitch: 8, zMin: 24, w: { 15: [235, 117], 25: [392, 196], 30: [471, 235], 40: [627, 313] } },
    T5: { pitch: 5, zMin: 12, w: { 10: [58, 29], 15: [87, 43], 20: [116, 58], 25: [145, 72] } },
    T10: { pitch: 10, zMin: 14, w: { 15: [180, 90], 20: [240, 120], 25: [300, 150], 30: [360, 180], 40: [481, 240], 50: [601, 300] } },
    AT5: { pitch: 5, zMin: 20, w: { 10: [74, 37], 15: [110, 55] } },
    AT10: { pitch: 10, zMin: 14, w: { 15: [234, 117], 20: [312, 156], 25: [391, 195] } },
    L: { pitch: 9.525, zMin: 14, w: { 12.7: [92, 46], 19.1: [138, 69], 25.4: [184, 92], 38.1: [276, 138] } },
    H: { pitch: 12.7, zMin: 14, w: { 19.1: [163, 81], 25.4: [216, 108], 38.1: [324, 162], 50.8: [432, 216] } }
  };
  const widths = (type) => Object.keys(BELTS[type].w).map(Number).sort((a, b) => a - b);
  const pitchDia = (z, pitch) => z * pitch / Math.PI;
  // Solid aluminium pulley: kg·m²
  const pulleyJ = (d, b) => { const m = 2700 * Math.PI * (d / 1000) ** 2 / 4 * (b / 1000); return m * (d / 1000) ** 2 / 8; };

  function geometry(z1, z2, pitch, C) {
    const d1 = pitchDia(z1, pitch), d2 = pitchDia(z2, pitch);
    const L0 = 2 * C + Math.PI * (d1 + d2) / 2 + (d2 - d1) ** 2 / (4 * C);
    const teeth = Math.round(L0 / pitch), L = teeth * pitch;
    const b = 2 * L - Math.PI * (d1 + d2);
    const center = (b + Math.sqrt(Math.max(0, b * b - 8 * (d2 - d1) ** 2))) / 8;
    const Ds = Math.min(d1, d2), Dl = Math.max(d1, d2), zs = Math.min(z1, z2);
    const wrap = 180 - 2 * Math.asin(Math.min(1, (Dl - Ds) / (2 * center))) * 180 / Math.PI;
    const mesh = Math.floor(zs * (0.5 - (Dl - Ds) / (6 * center)) + 1e-9);
    return { d1, d2, teeth, L, center, wrap, mesh, clash: center <= (d1 + d2) / 2 };
  }

  const k1 = (h) => h <= 5 ? 1 : h <= 8 ? 1.1 : h <= 12 ? 1.2 : h <= 16 ? 1.3 : 1.4;
  const k2 = (L) => L <= 1500 ? 0.3 : L <= 3000 ? 0.2 : L <= 4500 ? 0.1 : 0;
  const k3 = (mpm) => mpm <= 60 ? 0 : mpm <= 90 ? 0.1 : 0.2;

  function select(p, Te, L, vmpm, mesh) {
    const km = mesh >= 6 ? 1 : Math.max(0, 1 - 0.2 * (6 - mesh));
    const K = k1(p.hours) + k2(L) + k3(vmpm), Td = K * Te;
    const rating = (w) => BELTS[p.type].w[w][0] * 2 / 3 * km;
    const fit = widths(p.type).find((w) => rating(w) >= Td) || null;
    const width = p.width === "auto" || !BELTS[p.type].w[p.width] ? fit || widths(p.type).pop() : Number(p.width);
    const allow = p.fAllow > 0 ? p.fAllow * km : rating(width);
    return { km, K, Td, fit, width, allow, Ti: BELTS[p.type].w[width][1], shaft: 2 * BELTS[p.type].w[width][1] };
  }

  function beltChecks(p, s, extra) {
    const out = [
      { key: "belt", label: "Design tension Td (lực căng thiết kế)", value: s.Td, limit: s.allow, unit: "N", ok: s.Td <= s.allow, hint: "Tăng bề rộng, đổi bước đai lớn hơn hoặc tăng số răng puly" },
      { key: "zmin", label: "Pulley teeth (số răng puly nhỏ nhất)", value: extra.zs, limit: BELTS[p.type].zMin, unit: "răng", min: true, ok: extra.zs >= BELTS[p.type].zMin, hint: "Tăng số răng puly" },
      { key: "mesh", label: "Teeth in mesh (số răng ăn khớp)", value: extra.mesh, limit: 6, unit: "răng", min: true, ok: extra.mesh >= 6, hint: "Tăng khoảng cách trục, số răng puly nhỏ hoặc thêm puly tăng đai" }
    ];
    return out;
  }
  function beltWarnings(vmpm) {
    return vmpm > 120 ? ["Tốc độ đai " + vmpm.toFixed(0) + " m/min vượt phạm vi bảng tra (120 m/min): kiểm tra lại bằng bảng công suất truyền (transmission capacity) của hãng."] : [];
  }

  function rotary(p) {
    const belt = BELTS[p.type];
    const g = geometry(p.z1, p.z2, belt.pitch, p.C);
    const i = p.z2 / p.z1, n2 = p.n2, n1 = n2 * i;
    const vmpm = Math.PI * g.d1 * n1 / 1000;
    const w2 = n2 * 2 * Math.PI / 60, alpha2 = w2 / p.ta;
    const bw = p.width === "auto" ? widths(p.type)[Math.floor(widths(p.type).length / 2)] : Number(p.width); // pulley inertia estimate
    const J2 = p.jLoad * 1e-4 + pulleyJ(g.d2, bw), J1 = pulleyJ(g.d1, bw), Jm = p.jMotor * 1e-4;
    const phases = [];
    const push = (name, t, v0, v1) => {
      if (t <= 1e-9) return;
      const a = (v1 - v0) / t, moving = v0 || v1;
      const T2 = moving ? p.tLoad + J2 * a : 0;
      const T = moving ? D.motorTorque(T2, 1, i, p.eta, Jm + J1, a * i) : 0;
      phases.push({ name, t, v0, v1, F: T2 / (g.d2 / 2000), T });
    };
    push("Accel (tăng tốc)", p.ta, 0, w2);
    push("Constant (chạy đều)", p.tRun, w2, w2);
    push("Decel (giảm tốc)", p.ta, w2, 0);
    push("Stop (dừng)", p.tStop, 0, 0);
    const s = D.stats(phases);
    const Te = Math.max(...phases.map((q) => Math.abs(q.F)));
    const sel = select(p, Te, g.L, vmpm, g.mesh);
    const JL = J2 / (i * i) + J1;
    const x = { nMotor: n1, Trun: Math.abs(D.motorTorque(p.tLoad, 1, i, p.eta, 0, 0)), Trms: s.Trms, Tpeak: s.Tpeak, inertiaRatio: JL / Jm, tRated: D.ratedTorque(p.pRated, p.nRated) };
    x.tMax = x.tRated * p.kMax;
    const checks = [...D.motorChecks(p, x), ...beltChecks(p, sel, { zs: Math.min(p.z1, p.z2), mesh: g.mesh })];
    checks.push({ key: "center", label: "Center distance (khoảng cách trục)", value: g.center, limit: (g.d1 + g.d2) / 2, unit: "mm", min: true, ok: !g.clash, hint: "Tăng khoảng cách trục: hai puly đang chạm nhau" });
    const warnings = beltWarnings(vmpm);
    if (i > 6 || i < 1 / 6) warnings.push("Tỉ số truyền một cấp đai trên 6: nên chia 2 cấp hoặc dùng hộp số.");
    return { ...g, i, n1, nMotor: n1, vmpm, alpha2, Te, ...sel, ...s, ...x, JL, phases, power: Math.abs(p.tLoad) * w2 / p.eta, checks, warnings, ok: checks.every((c) => c.ok) };
  }

  function linear(p) {
    const belt = BELTS[p.type];
    const d = pitchDia(p.z1, belt.pitch), r = d / 2000;
    const th = p.angle * Math.PI / 180;
    const Fg = p.m * G * Math.sin(th), Ff = p.mu * p.m * G * Math.abs(Math.cos(th));
    const prof = D.trapezoid(p.stroke / 1000, p.v / 1000, p.ta);
    const i = p.ratio, M = p.m + p.mBelt;
    const L = Math.round((2 * (p.stroke + p.overhang) + belt.pitch * p.z1) / belt.pitch) * belt.pitch;
    const vmpm = p.v * 60 / 1000;
    const bw = p.width === "auto" ? widths(p.type)[Math.floor(widths(p.type).length / 2)] : Number(p.width);
    const Jp = 2 * pulleyJ(d, bw), Jm = p.jMotor * 1e-4, eta = p.eta * (i === 1 ? 1 : p.etaGear);
    const phases = [];
    const push = (name, t, dir, v0, v1) => {
      if (t <= 1e-9) return;
      const a = (v1 - v0) / t;
      const F = dir ? M * a + Fg + dir * Ff + (dir > 0 ? p.fExt : 0) : Fg;
      const T = dir ? D.motorTorque(F * r + Jp * a / r, dir, i, eta, Jm, a / r * i) : Fg * r / i;
      phases.push({ name, t, v0, v1, F, T });
    };
    const v = prof.v;
    push("Accel (tăng tốc, đi)", prof.t1, 1, 0, v); push("Constant (chạy đều, đi)", prof.t2, 1, v, v); push("Decel (giảm tốc, đi)", prof.t3, 1, v, 0); push("Dwell (dừng)", p.dwell, 0, 0, 0);
    push("Accel (tăng tốc, về)", prof.t1, -1, 0, -v); push("Constant (chạy đều, về)", prof.t2, -1, -v, -v); push("Decel (giảm tốc, về)", prof.t3, -1, -v, 0); push("Dwell (dừng)", p.dwell, 0, 0, 0);
    const s = D.stats(phases);
    const Te = Math.max(...phases.map((q) => Math.abs(q.F)));
    const mesh = Math.floor(p.z1 / 2);
    const sel = select(p, Te, L, vmpm, mesh);
    const nMotor = v / (2 * Math.PI * r) * 60 * i;
    const JL = (M * r * r + Jp) / (i * i);
    const run = [Fg + Ff + p.fExt, Fg - Ff];
    const Trun = Math.max(Math.abs(D.motorTorque(run[0] * r, 1, i, eta, 0, 0)), Math.abs(D.motorTorque(run[1] * r, -1, i, eta, 0, 0)));
    const x = { nMotor, Trun, Trms: s.Trms, Tpeak: s.Tpeak, inertiaRatio: JL / Jm, tRated: D.ratedTorque(p.pRated, p.nRated) };
    x.tMax = x.tRated * p.kMax;
    const checks = [...D.motorChecks(p, x), ...beltChecks(p, sel, { zs: p.z1, mesh })];
    const warnings = beltWarnings(vmpm);
    if (Math.abs(p.angle) > 30) warnings.push("Trục đứng/nghiêng dùng đai: đứt đai là rơi tải. Cần cơ cấu chống rơi và motor có phanh, hoặc đổi sang vít me.");
    if (prof.triangular) warnings.push("Hành trình ngắn: biên dạng tam giác, vận tốc đỉnh chỉ đạt " + (v * 1000).toFixed(0) + " mm/s.");
    // Belt stretch changes the carriage position under load; not rated here.
    return { d, d1: d, d2: d, L, teeth: L / belt.pitch, center: (L - belt.pitch * p.z1) / 2, mesh, wrap: 180, Fg, Ff, profile: prof, vmpm, Te, ...sel, ...s, ...x, JL, phases, power: Math.max(...phases.map((q) => Math.abs(q.T))) * nMotor * 2 * Math.PI / 60, checks, warnings, ok: checks.every((c) => c.ok) };
  }

  function autoMotor(fn, p, family) {
    return Object.keys(D.MOTORS).filter((k) => D.MOTORS[k][0] === family).find((k) => {
      const [type, W, rpm, kMax, J] = D.MOTORS[k];
      const r = fn({ ...p, motorType: type, pRated: W, nRated: rpm, kMax, jMotor: J });
      return r.checks.filter((c) => ["speed", "trun", "trms", "tpeak", "inertia"].includes(c.key)).every((c) => c.ok);
    }) || null;
  }

  const api = { rotary, linear, geometry, autoMotor, BELTS, widths, pitchDia };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.H871Belt = api;
})(this);

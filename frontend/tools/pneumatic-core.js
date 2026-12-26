/* Pneumatic sizing. Pure functions, no DOM.
 * Units: mass kg, force N, length mm, time s, speed mm/s, pressure MPa (vacuum kPa), torque N·m. */
(function (root) {
  "use strict";
  const G = 9.81, PATM = 0.101325;
  // bore: rod diameter (typical round/tie-rod cylinders; check the maker's catalog)
  const BORES = { 6: 3, 10: 4, 16: 6, 20: 8, 25: 10, 32: 12, 40: 16, 50: 20, 63: 20, 80: 25, 100: 30, 125: 32, 160: 40, 200: 40 };
  const PADS = [4, 6, 8, 10, 13, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 150, 200];
  const sizes = Object.keys(BORES).map(Number);
  const area = (d) => Math.PI * d * d / 4;
  const rad = (deg) => deg * Math.PI / 180;

  function cylinder(p) {
    const W = p.m * G, Fg = W * Math.sin(rad(p.angle)), Ff = p.mu * W * Math.abs(Math.cos(rad(p.angle)));
    const Fe = Math.max(0, Fg + Ff + p.fExt), Fr = Math.max(0, -Fg + Ff);
    const FeReq = Fe / p.eta, FrReq = Fr / p.eta;
    const fits = (b) => area(b) * p.P >= FeReq && (area(b) - area(BORES[b])) * p.P >= FrReq;
    const pick = sizes.find(fits);
    const bore = p.bore === "auto" ? pick || sizes[sizes.length - 1] : Number(p.bore);
    const rod = BORES[bore], Ae = area(bore), Ar = Ae - area(rod);
    const dExact = Math.max(Math.sqrt(4 * FeReq / (Math.PI * p.P)), Math.sqrt(4 * FrReq / (Math.PI * p.P)));
    const Te = Ae * p.P, Tr = Ar * p.P;
    const vAvg = p.stroke / Math.min(p.te, p.tr), vMax = 1.4 * vAvg, E = 0.5 * p.m * Math.pow(vMax / 1000, 2);
    const ratio = (p.P + PATM) / PATM;
    const qCyl = (Ae + Ar) * p.stroke * ratio / 1e6;
    const qPipe = 2 * area(p.tubeId) * p.tubeLen * 1000 * (p.P / PATM) / 1e6;
    const Q = (qCyl + qPipe) * p.rate * p.qty;
    const Qvalve = Math.max(Ae / p.te, Ar / p.tr) * p.stroke * ratio * 60 / 1e6;
    const period = 60 / p.rate, dwell = Math.max(0.15, (period - p.te - p.tr) / 2);
    return { Fg, Ff, Fe, Fr, FeReq, FrReq, dExact, pick: pick || null, bore, rod, Te, Tr, loadE: Fe / Te, loadR: Fr / Tr,
      vAvg, vMax, E, qCyl, qPipe, Q, Qcomp: 1.4 * Q, Qvalve, period, dwell, cycle: p.te + p.tr + 2 * dwell };
  }

  function vacuum(p) {
    const av = p.vz / 1000 / p.tz, ah = p.vh / 1000 / p.th;
    const F = p.lcase === "1" ? p.m * (G + av) * p.sf : p.lcase === "2" ? p.m * (G + ah / p.mu) * p.sf : (p.m / p.mu) * (G + av) * p.sf;
    const vac = p.vac / 1000; // N/mm²
    const dReq = Math.sqrt(4 * F / (p.n * Math.PI * vac));
    const pick = PADS.find((d) => d >= dReq) || null;
    const d = p.pad === "auto" ? pick || PADS[PADS.length - 1] : Number(p.pad);
    const Fpad = vac * area(d);
    return { av, ah, F, dReq, pick, d, Fpad, total: Fpad * p.n, nReq: Math.ceil(F / Fpad - 1e-9), margin: Fpad * p.n / F,
      cycle: p.tz * 2 + p.th * 2 + 2.4 };
  }

  function gripper(p) {
    const a = p.v / 1000 / p.t, friction = p.grip === "friction";
    const F = p.sf * p.m * (G + a) / (p.n * (friction ? p.mu : 1));
    const Fstatic = p.m * G / (p.n * (friction ? p.mu : 1));
    return { a, F, Fstatic, multiple: F / (p.m * G), margin: p.fSel / F, cycle: 2 * p.t + 3 };
  }

  function rotary(p) {
    const th = rad(p.angle), r = p.r / 1000;
    const Jcg = p.shape === "disc" ? p.m * Math.pow(p.D / 2000, 2) / 2 : p.shape === "plate" ? p.m * (Math.pow(p.a / 1000, 2) + Math.pow(p.b / 1000, 2)) / 12 : 0;
    const J = Jcg + p.m * r * r;
    const alpha = 2 * th / (p.t * p.t), omega = 2 * th / p.t;
    const Ta = J * alpha, Tg = p.axis === "horizontal" ? p.m * G * r : 0;
    const Treq = p.ki * Ta + p.kr * Tg, E = 0.5 * J * omega * omega;
    return { th, J, alpha, omega, Ta, Tg, Treq, E, margin: p.tSel / Treq, cycle: 2 * p.t + 1.6 };
  }

  const api = { cylinder, vacuum, gripper, rotary, BORES, PADS, G, PATM };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.H871Pneu = api;
})(this);

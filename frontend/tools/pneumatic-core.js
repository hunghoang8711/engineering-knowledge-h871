/* Pneumatic sizing. Pure functions, no DOM.
 * Units: mass kg, force N, length mm, time s, speed mm/s, pressure MPa (vacuum kPa), torque N·m. */
(function (root) {
  "use strict";
  const G = 9.81, PATM = 0.101325;
  // bore: rod diameter. Ø16-32 use the thicker SMC CQ2 compact rods (lowest pull force, safe side);
  // ISO/round cylinders have thinner rods there. Check the maker's catalog.
  const BORES = { 6: 3, 10: 4, 16: 8, 20: 10, 25: 12, 32: 16, 40: 16, 50: 20, 63: 20, 80: 25, 100: 30, 125: 32, 160: 40, 200: 40 };
  const PADS = [4, 6, 8, 10, 13, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 150, 200];
  const sizes = Object.keys(BORES).map(Number);
  const area = (d) => Math.PI * d * d / 4;
  const rad = (deg) => deg * Math.PI / 180;

  // Tubing [outer, inner] mm. Conductance C in dm³/(s·bar) (ISO 6358), estimated with friction factor 0.02.
  const TUBES = { "4x2.5": [4, 2.5], "6x4": [6, 4], "8x5": [8, 5], "10x6.5": [10, 6.5], "12x8": [12, 8], "16x12": [16, 12] };
  const tubeC = (key, lengthM) => { const id = TUBES[key][1]; return area(id) / Math.sqrt(1 + 0.02 * lengthM * 1000 / id) / 5; };
  const tubeKey = (p) => (TUBES[p.tube] ? p.tube : "6x4");
  const pipeLitres = (p) => 2 * area(TUBES[tubeKey(p)][1]) * p.tubeLen * 1000 * (p.P / PATM) / 1e6;
  // Peak flow per actuator (L/min ANR) and free air per cycle per actuator (L) -> supply and accessory sizing.
  function air(p, Qpeak, perCycle, qty) {
    const down = Math.max(0, p.P - p.dP), x = (down + PATM) / (p.P + PATM), bc = 0.3;
    const phi = x <= bc ? 1 : Math.sqrt(Math.max(1e-6, 1 - Math.pow((x - bc) / (1 - bc), 2)));
    const C = Qpeak / (600 * (p.P + PATM) * phi), Creq = C * p.kSeries;
    const Qavg = perCycle * p.rate * qty, Qsim = Qpeak * qty;
    const grade = (v, table) => table.find((row) => v <= row[0])[1];
    return { Qpeak, Qsim, Qavg, Qcomp: 1.4 * Qavg, C, Creq, S: 5 * Creq, Cv: 5 * Creq / 18,
      Ctube: tubeC(tubeKey(p), p.tubeLen), tube: Object.keys(TUBES).find((k) => tubeC(k, p.tubeLen) >= Creq) || null,
      valve: grade(Creq, [[0.5, "M5"], [1.5, "Rc 1/8"], [3.5, "Rc 1/4"], [6, "Rc 3/8"], [12, "Rc 1/2"], [Infinity, "≥ Rc 3/4"]]),
      frl: grade(Qsim * 1.2, [[500, "G 1/8"], [1500, "G 1/4"], [2500, "G 3/8"], [4000, "G 1/2"], [6000, "G 3/4"], [Infinity, "≥ G 1"]]) };
  }
  // Double-acting cylinder of a given bore: air per cycle and peak flow.
  function cylinderAir(p, bore, stroke, te, tr) {
    const Ae = area(bore), Ar = Ae - area(BORES[bore]), ratio = (p.P + PATM) / PATM;
    const qCyl = (Ae + Ar) * stroke * ratio / 1e6, qPipe = pipeLitres(p);
    return { qCyl, qPipe, ...air(p, Math.max(Ae / te, Ar / tr) * stroke * ratio * 60 / 1e6, qCyl + qPipe, p.qty) };
  }
  // Actuator described by its internal volume per stroke (cm³, from the catalog).
  function volumeAir(p) {
    const ratio = (p.P + PATM) / PATM, qCyl = 2 * p.vol * ratio / 1000, qPipe = pipeLitres(p);
    return { qCyl, qPipe, ...air(p, p.vol / 1000 * ratio / p.tAct * 60, qCyl + qPipe, p.qty) };
  }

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
    const supply = cylinderAir(p, bore, p.stroke, p.te, p.tr);
    const period = 60 / p.rate, dwell = Math.max(0.15, (period - p.te - p.tr) / 2);
    return { Fg, Ff, Fe, Fr, FeReq, FrReq, dExact, pick: pick || null, bore, rod, Te, Tr, loadE: Fe / Te, loadR: Fr / Tr,
      vAvg, vMax, E, air: supply, period, dwell, cycle: p.te + p.tr + 2 * dwell };
  }

  function vacuum(p) {
    const av = p.vz / 1000 / p.tz, ah = p.vh / 1000 / p.th;
    // std "smc": the factor multiplies the static weight. Otherwise Schmalz cases I-III, IV = swivel (pad ends vertical).
    const schmalz = (s) => p.lcase === "1" ? p.m * (G + av) * s : p.lcase === "2" ? p.m * (G + ah / p.mu) * s : (p.m / p.mu) * (G + (p.lcase === "4" ? Math.max(av, ah) : av)) * s;
    // Case V: pad tilted p.tilt degrees from horizontal while lifting and transferring.
    const t = rad(p.tilt || 0), c = Math.abs(Math.cos(t)), s_ = Math.abs(Math.sin(t));
    const tilted = (s) => p.m * s * (Math.max(0, G * Math.cos(t) + av * c + ah * s_) + (G * s_ + av * s_ + ah * c) / p.mu);
    const F = p.std === "smc" ? p.m * G * p.sf : p.lcase === "5" ? tilted(p.sf) : schmalz(p.sf);
    const vac = p.vac / 1000; // N/mm²
    const dReq = Math.sqrt(4 * F / (p.n * Math.PI * vac));
    const pick = PADS.find((d) => d >= dReq) || null;
    const d = p.pad === "auto" ? pick || PADS[PADS.length - 1] : Number(p.pad);
    const Fpad = vac * area(d);
    const supply = air(p, p.qEj, p.qEj * p.tSuc / 60, p.nEj);
    const byAngle = [0, 30, 45, 60, 90].map((d) => { const r = rad(d), k = Math.cos(r), n = Math.sin(r); return [d, p.std === "smc" ? p.m * G * p.sf : p.m * p.sf * (G * k + av * k + ah * n + (G * n + av * n + ah * k) / p.mu)]; });
    return { byAngle, air: supply, av, ah, F, dReq, pick, d, Fpad, total: Fpad * p.n, nReq: Math.ceil(F / Fpad - 1e-9), margin: Fpad * p.n / F,
      cycle: p.tz * 2 + p.th * 2 + 2.4 };
  }

  // Trapezoidal motion for swing / flip: accel ta, decel td inside total time T.
  function swingProfile(p) {
    const th = rad(p.angle), k = Math.min(1, p.T / (p.ta + p.td)), ta = p.ta * k, td = p.td * k;
    const w = th / (p.T - (ta + td) / 2), alpha = w / Math.min(ta, td);
    return { th, w, alpha, ta, td, tc: Math.max(0, p.T - ta - td), at: alpha * p.R / 1000, ac: w * w * p.R / 1000 };
  }
  // Instants of a swing / flip move: angle from the start pose, speed and signed angular acceleration.
  function rotationStates(rot, T) {
    const list = [], N = 90, { th, w, ta, td, tc } = rot;
    for (let k = 0; k <= N; k++) {
      const u = k / N, t = u * ta, r = u * td;
      list.push({ phi: w * t * t / (2 * ta), om: w * u, al: w / ta });
      list.push({ phi: w * ta / 2 + w * u * tc, om: w, al: 0 });
      list.push({ phi: th - w * r * r / (2 * td), om: w * u, al: -w / td });
    }
    // The return move passes the same poses with the tangential acceleration reversed.
    return list.concat(list.map((q) => ({ phi: th - q.phi, om: q.om, al: -q.al })));
  }
  function gripper(p) {
    const turning = p.kase === "swing" || p.kase === "flip";
    const along = p.dir === "along" && p.kase !== "lift", friction = p.grip === "friction";
    const mu = friction ? p.mu : 1;
    // ft: force in the finger contact plane (held by friction), fn: force along the gripping axis.
    const need = (ft, fn) => {
      const Ft = ft / (p.n * mu), Tecc = friction ? ft * p.e / 1000 : 0;
      const Fecc = Tecc > 0 ? Tecc / (p.n * p.mu * (2 / 3) * p.rc / 1000) : 0;
      return { ft, fn, Ft, Fforce: Ft + fn, Tecc, Fecc, total: Ft + fn + Fecc };
    };
    const acc = (v, t) => v / 1000 / t;
    // Tilt of the gripping axis from horizontal (straight moves only).
    const tl = rad(p.tilt || 0), c = Math.abs(Math.cos(tl)), s_ = Math.abs(Math.sin(tl));
    let av = 0, ah = 0, rot = null, moveTime, worst = null;
    if (turning) {
      rot = swingProfile(p); ah = Math.hypot(rot.at, rot.ac); moveTime = p.T;
      const R = p.R / 1000;
      rotationStates(rot, p.T).forEach((q) => {
        const at = q.al * R, ac = q.om * q.om * R;
        let ft, fn = 0;
        if (p.kase === "swing") { // vertical axis: gravity, radial and tangential are mutually square
          ft = p.m * Math.hypot(G, along ? ac : at); fn = p.m * Math.abs(along ? at : ac);
        } else { // horizontal axis, start pose pointing down
          const radial = G * Math.cos(q.phi) + ac, tang = G * Math.sin(q.phi) + at;
          ft = p.m * (along ? Math.abs(radial) : Math.hypot(radial, tang)); fn = along ? p.m * Math.abs(tang) : 0;
        }
        const c = need(ft, fn);
        if (!worst || c.total > worst.total) worst = { ...c, angle: q.phi * 180 / Math.PI };
      });
    } else {
      const stop = p.kase === "estop" ? p.tStop : p.td;
      if (p.kase === "lift") av = Math.max(acc(p.v, p.ta), acc(p.v, stop));
      else ah = Math.max(acc(p.v, p.ta), acc(p.v, stop));
      if (p.kase === "combined") av = Math.max(acc(p.vz, p.ta), acc(p.vz, stop));
      moveTime = p.ta + 0.6 + stop;
      const gv = G + av;
      if (p.kase === "lift") worst = need(p.m * gv * c, p.m * gv * s_);
      else worst = along ? need(p.m * (gv * c + ah * s_), p.m * (gv * s_ + ah * c)) : need(p.m * Math.hypot(gv * c, ah), p.m * gv * s_);
    }
    const { ft, fn, Ft, Fforce, Tecc, Fecc } = worst;
    const F = p.sf * worst.total, Fstatic = p.m * G / (p.n * mu);
    return { air: volumeAir(p), av, ah, rot, ft, fn, Ft, Fforce, Tecc, Fecc, worstAngle: worst.angle, F, Fstatic, multiple: F / (p.m * G), margin: p.fSel / F,
      moveTime, cycle: 0.6 + 2 * moveTime + 1.2 + 1 };
  }

  // Fixture clamp: force at the clamping point, then through the mechanism to the cylinder.
  function clamp(p) {
    // Fixture tilted: part of the weight leaves the table (cos) and pulls down the slope (sin).
    const tl = rad(p.tilt || 0), W = p.m * G * Math.cos(tl), Ws = p.m * G * Math.sin(tl);
    const Fc = p.kase === "slide" ? Math.max(0, (p.sf * (p.Fm + Ws) - p.mu2 * W) / (p.mu1 + p.mu2)) : p.kase === "lift" ? Math.max(0, p.sf * p.Fm - W, (p.sf * Ws - p.mu2 * W) / (p.mu1 + p.mu2)) : p.sf * (p.Fm + p.mu2 * W + Ws);
    const gain = p.mech === "lever" ? p.L1 * p.etaM / p.L2 : p.mech === "toggle" ? p.etaM / (2 * Math.tan(rad(p.alpha))) : 1;
    const Fcyl = Fc / gain, Freq = Fcyl / p.eta;
    const pick = sizes.find((b) => area(b) * p.P >= Freq);
    const bore = p.bore === "auto" ? pick || sizes[sizes.length - 1] : Number(p.bore);
    const Te = area(bore) * p.P;
    return { Fc, gain, Fcyl, Freq, dExact: Math.sqrt(4 * Freq / (Math.PI * p.P)), pick: pick || null, bore, rod: BORES[bore], Te,
      actual: Te * p.eta * gain, air: cylinderAir(p, bore, p.stroke, p.tAct, p.tAct), cycle: 2 * p.tAct + 3 };
  }

  function rotary(p) {
    const th = rad(p.angle), r = p.r / 1000;
    const Jcg = p.shape === "disc" ? p.m * Math.pow(p.D / 2000, 2) / 2 : p.shape === "plate" ? p.m * (Math.pow(p.a / 1000, 2) + Math.pow(p.b / 1000, 2)) / 12 : 0;
    const J = Jcg + p.m * r * r;
    const alpha = 2 * th / (p.t * p.t), omega = 2 * th / p.t;
    const Ta = J * alpha, Tg = p.axis === "horizontal" ? p.m * G * r : 0;
    const Treq = p.ki * Ta + p.kr * Tg, E = 0.5 * J * omega * omega;
    return { air: volumeAir(p), th, J, alpha, omega, Ta, Tg, Treq, E, margin: p.tSel / Treq, cycle: 2 * p.t + 1.6 };
  }

  const api = { cylinder, vacuum, gripper, rotary, clamp, swingProfile, tubeC, TUBES, BORES, PADS, G, PATM };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.H871Pneu = api;
})(this);

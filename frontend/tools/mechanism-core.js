/* Stacked mechanism load calculator. Joint 1 holds the product; p.joints lists the outer joints from inside to outside:
 * { kind: "rot" | "z" | "x" | "y", ...settings }. Masses accumulate outward; grip force uses every joint's acceleration. Pure, no DOM.
 * Units: mass kg, force N, length mm, time s, speed mm/s, pressure MPa (vacuum kPa), torque N·m, inertia kg·m². */
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const D = node ? require("./drive-common.js") : root.H871Drive;
  const BS = node ? require("./ball-screw-core.js") : root.H871BallScrew;
  const BD = node ? require("./belt-core.js") : root.H871Belt;
  const PN = node ? require("./pneumatic-core.js") : root.H871Pneu;
  const SF = node ? require("./safety-core.js") : root.H871Safety;
  const G = D.G;
  const area = (d) => Math.PI * d * d / 4;
  const bores = Object.keys(PN.BORES).map(Number);
  const pickBore = (F, P) => bores.find((b) => area(b) * P >= F) || null;
  const rodSide = (d) => area(d) - area(PN.BORES[d]);
  // size: [dia, lead, root, pcd, Ca, C0a] - same presets as the Ball screw page
  const SCREWS = { "1605": [16, 5, 13.2, 16.5, 8000, 15000], "1610": [16, 10, 13.2, 16.75, 7000, 13000], "2005": [20, 5, 17.2, 20.5, 10000, 22000], "2010": [20, 10, 17, 20.75, 10500, 21000], "2510": [25, 10, 21.9, 25.75, 16000, 33000], "3210": [32, 10, 27.3, 33.25, 30000, 65000], "4010": [40, 10, 35.3, 41.25, 35000, 90000] };
  const GUIDES = { "HGH15CA": [14700, 23470], "HGH20CA": [27100, 36680], "HGH25CA": [34900, 52820], "HGH30CA": [48500, 71870], "HGH35CA": [64600, 93880], "HGH45CA": [103800, 146710] };
  const servos = Object.keys(D.MOTORS).filter((k) => D.MOTORS[k][0] === "servo");
  const servo = (name) => { const [, W, rpm, kMax, J] = D.MOTORS[name], tRated = D.ratedTorque(W, rpm); return { name, pRated: W, nRated: rpm, kMax, jMotor: J, tRated, tMax: tRated * kMax }; };
  const MOTOR_KEYS = ["speed", "trms", "tpeak", "inertia"];
  const passes = (r) => r.checks.filter((c) => MOTOR_KEYS.includes(c.key)).every((c) => c.ok);

  // Motor factor of one axis: typed value in manual mode, otherwise by whether it fights gravity.
  const motorSf = (p, gravity) => (p.sfMotorMode === "manual" ? { v: p.sfMotor, why: "Hệ số nhập tay." } : SF.motor(gravity));

  function screwAxis(p, a, mass, vertical) {
    const sm = motorSf(p, vertical);
    const base = {
      mTool: 0, mWork: mass, angle: vertical ? 90 : 0, mu: 0.01, fGuide: 20, fExt: a.drag, stroke: a.stroke, vmax: a.v, ta: a.ta, td: a.ta, dwell: a.dwell,
      mount: "fixed-supported", screwLength: a.stroke + 300, lb: a.stroke + 200, preload: 0, eta: 0.9, tBearing: 0.1, ratio: 1, etaGear: 0.95, jCoupling: 1e-5,
      railSpan: a.railSpan, blockSpan: a.blockSpan, wx: 0, wy: a.offset, wz: a.height, hTool: a.height, hScrew: 40,
      gfw: 1.5, gFsMin: 2, sf: sm.v, jRatioMax: 10, fw: 1.2, fsMin: 2, dnMax: 70000, lifeReq: p.lifeReq
    };
    const run = (screw, guide, motor) => {
      const [dia, lead, root_, pcd, ca, c0a] = SCREWS[screw], [gC, gC0] = GUIDES[guide], m = servo(motor);
      // Preload 5 % of Ca, a usual light preload.
      return BS.compute({ ...base, dia, lead, root: root_, pcd, ca, c0a, preload: 0.05 * ca, gC, gC0, ...m, jMotor: m.jMotor * 1e-4 });
    };
    const screwOk = (r) => r.checks.filter((c) => ["ncrit", "dn", "buckling", "static", "life"].includes(c.key)).every((c) => c.ok);
    let best = null;
    const screws = a.screw === "auto" ? Object.keys(SCREWS) : [a.screw];
    for (const s of screws) {
      const motor = servos.find((m) => passes(run(s, "HGH20CA", m)));
      const r = run(s, "HGH20CA", motor || servos[servos.length - 1]);
      best = { screw: s, motor: motor || null, used: motor || servos[servos.length - 1] };
      if (motor && screwOk(r)) break;
    }
    const guide = Object.keys(GUIDES).find((g) => run(best.screw, g, best.used).checks.filter((c) => ["gfs", "glife"].includes(c.key)).every((c) => c.ok)) || "HGH45CA";
    const r = run(best.screw, guide, best.used), m = servo(best.used), [dia, lead, root_, pcd, ca, c0a] = SCREWS[best.screw], [gC, gC0] = GUIDES[guide];
    const link = { mTool: 0, mWork: mass, fExt: a.drag, angle: base.angle, stroke: a.stroke, vmax: a.v, ta: a.ta, td: a.ta, dwell: a.dwell, lead, dia, root: root_, pcd, screwLength: base.screwLength, lb: base.lb, ca, c0a, preload: 0.05 * ca,
      railSpan: a.railSpan, blockSpan: a.blockSpan, wx: 0, wy: a.offset, wz: a.height, hTool: a.height, gC, gC0, guidePreset: "", jMotor: m.jMotor, pRated: m.pRated, nRated: m.nRated, tMax: Number(m.tMax.toFixed(2)), sf: sm.v, lifeReq: p.lifeReq };
    return { sfUsed: sm.v, sfWhy: sm.why, force: r.Fmax, nMotor: r.nMotor, Trms: r.Trms * sm.v, Tpeak: r.Tpeak * sm.v, size: "Vít " + best.screw + " · ray " + guide, motor: best.used,
      checks: r.checks, link: "./motor-calculator.html#" + new URLSearchParams(link) };
  }

  function beltAxis(p, a, mass, vertical) {
    const sm = motorSf(p, vertical);
    const base = { m: mass, mBelt: 0.3, angle: vertical ? 90 : 0, mu: 0.05, fExt: a.drag, stroke: a.stroke, v: a.v, ta: a.ta, dwell: a.dwell, type: a.belt, z1: a.z1, overhang: 200, width: "auto",
      hours: 16, fAllow: 0, eta: 0.95, ratio: a.ratio, etaGear: 0.9, sf: sm.v, jRatioMax: 10, motorType: "servo" };
    const found = BD.autoMotor(BD.linear, base, "servo"), name = found || servos[servos.length - 1], m = servo(name);
    const r = BD.linear({ ...base, ...m });
    const link = { tool: "linear", ...base, motor: name };
    ["motorType", "pRated", "nRated", "kMax", "jMotor"].forEach((k) => delete link[k]);
    return { sfUsed: sm.v, sfWhy: sm.why, force: r.Te, nMotor: r.nMotor, Trms: r.Trms * sm.v, Tpeak: r.Tpeak * sm.v, size: a.belt + " rộng " + r.width + " mm · puly " + a.z1 + " răng · i=" + a.ratio, motor: name,
      checks: r.checks, link: "./belt-drive-calculator.html#" + new URLSearchParams(link) };
  }

  function cylinderAxis(p, a, mass, vertical) {
    const prof = D.trapezoid(a.stroke / 1000, a.v / 1000, a.ta);
    const F = (vertical ? mass * (G + prof.a) : mass * (prof.a + 0.05 * G)) + a.drag;
    const load = a.etaMode === "manual" ? { v: a.eta, why: "Hệ số nhập tay." } : SF.cylinder(vertical ? "move" : "guide");
    // A horizontal axis needs the same force both ways, so the smaller rod-side area decides. Vertical: extend lifts.
    const thrustArea = vertical ? area : rodSide;
    const Freq = F / load.v, pick = bores.find((b) => thrustArea(b) * p.P >= Freq) || null, bore = pick || bores[bores.length - 1];
    const E = 0.5 * mass * Math.pow(1.4 * a.stroke / 1000 / (prof.t1 + prof.t2 + prof.t3), 2);
    return { sfUsed: load.v, sfWhy: load.why, force: F, Freq, bore, E, size: "Xylanh Ø" + bore + " (cần " + Freq.toFixed(0) + " N)",
      checks: [{ key: "thrust", label: "Cylinder thrust (lực đẩy xylanh)", value: Freq, limit: thrustArea(bore) * p.P, unit: "N", ok: !!pick, hint: "Tăng áp suất hoặc dùng 2 xylanh" }] };
  }

  // Plastic cable chain on a moving axis. Length = S/2 + K with K = πR + 2 × pitch (igus, fixed end at mid travel).
  const PITCH = 33;
  function cableChain(j) {
    if (j.cchain !== "1") return null;
    const L = j.stroke / 2 + Math.PI * j.cR + 2 * PITCH, mass = j.cq * L / 1000;
    return { L, mass, moving: mass / 2, drag: j.cF, R: j.cR };
  }

  function linearStage(p, j, mass, vertical, drag) {
    const a = { ...j, dwell: 0.3, drag };
    const prof = D.trapezoid(a.stroke / 1000, a.v / 1000, a.ta);
    const fn = { screw: screwAxis, belt: beltAxis, cylinder: cylinderAxis }[a.type];
    return { type: a.type, vertical, mass, a: prof.a, v: prof.v, time: prof.t1 + prof.t2 + prof.t3, stroke: a.stroke, ...fn(p, a, mass, vertical) };
  }

  // Directions use X (trục X), Y (trục Y), Z (up), right-handed.
  // "horizontal" is the horizontal axis along Y (kept name, so saved links still work).
  const AXIS = { x: [1, 0, 0], horizontal: [0, -1, 0], vertical: [0, 0, 1] };
  const hasGravity = (j) => j.rAxis !== "vertical";
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // Rodrigues rotation of v about unit axis k.
  function rotate(v, k, deg) {
    const t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), d = dot(k, v) * (1 - c);
    return [v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d, v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d, v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d];
  }
  // Tool as mounted: turn about X, then Y, then Z.
  const mounted = (p, v) => rotate(rotate(rotate(v, [1, 0, 0], p.toolRx || 0), [0, 1, 0], p.toolRy || 0), [0, 0, 1], p.toolRz || 0);
  const product = (lists) => lists.reduce((all, list) => all.flatMap((a) => list.map((b) => [...a, b])), [[]]);

  /* Every pose of the rotary joints with every acceleration direction.
   * each(f, turn, angles): f = support acceleration needed (g up + motion), turn = rotation of a tool vector at this pose. */
  function scanPoses(p, joints, each) {
    const rots = p.joints.map((j, k) => ({ j, k })).filter((q) => q.j.kind === "rot");
    const samples = rots.map(({ j }) => {
      const step = rots.length === 1 ? 1 : rots.length === 2 ? 5 : Math.max(15, j.angle / 8), list = [];
      for (let d = 0; d < j.angle; d += step) list.push(d);
      list.push(j.angle);
      return list;
    });
    product(samples).forEach((angles) => {
      // Rotate v by every rotary joint outside joint k (inner first).
      const outside = (v, k) => rots.reduce((u, { j, k: i }, n) => (i > k ? rotate(u, AXIS[j.rAxis], angles[n] * (Number(j.rDir) || 1)) : u), v);
      const options = joints.map((q, k) => {
        const rot = q.kind === "rot", a = rot ? q.productAcc : q.a;
        const axes = rot ? [0, 1, 2].filter((i) => !AXIS[p.joints[k].rAxis][i]) : [{ x: 0, y: 1, z: 2 }[q.kind]];
        return axes.flatMap((i) => [a, -a].map((v) => outside([0, 1, 2].map((n) => (n === i ? v : 0)), k)));
      });
      const list = p.together ? product(options) : [[], ...options.flat().map((v) => [v])];
      const turn = (v) => outside(v, -1);
      list.forEach((vs) => each(vs.reduce((f, v) => [f[0] + v[0], f[1] + v[1], f[2] + v[2]], [0, 0, G]), turn, angles));
    });
    return rots.map((q) => q.k + 2);
  }

  function rotaryStage(s_, j, items) {
    const sm = motorSf(s_, hasGravity(j));
    const p = { ...j, sfMotor: sm.v };
    const th = p.angle * Math.PI / 180;
    const J = items.reduce((s, q) => s + q.m * ((q.a * q.a + q.b * q.b) / 12 + q.r * q.r) / 1e6, 0);
    const moment = Math.abs(items.reduce((s, q) => s + q.m * q.r / 1000, 0));
    const Tg = hasGravity(p) ? G * moment : 0;
    const mass = items.reduce((s, q) => s + q.m, 0);
    const bearing = mass * G * p.rOverhang / 1000;
    if (p.type === "pneumatic") {
      const omega = 2 * th / p.rTime, alpha = 2 * th / (p.rTime * p.rTime), Ta = J * alpha;
      const Treq = p.ki * Ta + p.kr * Tg, E = 0.5 * J * omega * omega;
      return { type: p.type, J, Tg, Ta, alpha, omega, time: p.rTime, Treq, E, bearing, mass,
        checks: [{ key: "rt", label: "Rotary actuator torque (moment cơ cấu xoay)", value: Treq, limit: p.tSel, unit: "N·m", ok: Treq <= p.tSel, hint: "Chọn cơ cấu xoay lớn hơn hoặc đưa trọng tâm về gần trục" },
          { key: "rE", label: "Kinetic energy (động năng cuối hành trình)", value: E, limit: p.eAllow, unit: "J", ok: E <= p.eAllow, hint: "Quay chậm hơn hoặc thêm giảm chấn (shock absorber)" }] };
    }
    const ta = Math.min(p.rTa, p.rTime / 2), omega = th / (p.rTime - ta), alpha = omega / ta, Ta = J * alpha, eta = 0.8;
    const nMotor = omega * 30 / Math.PI * p.rRatio;
    const tc = p.rTime - 2 * ta;
    const run = (name) => {
      const m = servo(name), Jm = m.jMotor * 1e-4;
      const tq = (T2, al) => T2 / (p.rRatio * eta) + Jm * al * p.rRatio;
      const phases = [{ t: ta, T: tq(Tg + Ta, alpha) }, { t: tc, T: tq(Tg, 0) }, { t: ta, T: tq(Math.abs(Tg - Ta), 0) + Jm * alpha * p.rRatio }, { t: 1, T: Tg / p.rRatio }].filter((q) => q.t > 0);
      const s = D.stats(phases), JL = J / (p.rRatio * p.rRatio);
      return { s, checks: D.motorChecks({ nRated: m.nRated, sf: p.sfMotor, jRatioMax: 10 }, { nMotor, Trun: Tg / (p.rRatio * eta), Trms: s.Trms, Tpeak: s.Tpeak, inertiaRatio: JL / Jm, tRated: m.tRated, tMax: m.tMax }) };
    };
    const found = servos.find((m) => run(m).checks.every((c) => c.ok)), name = found || servos[servos.length - 1], r = run(name);
    return { sfUsed: sm.v, sfWhy: sm.why, type: p.type, J, Tg, Ta, alpha, omega, time: p.rTime, Treq: (Tg + Ta) * p.sfMotor, E: 0.5 * J * omega * omega, bearing, mass, nMotor, motor: name, Trms: r.s.Trms * p.sfMotor, Tpeak: r.s.Tpeak * p.sfMotor, checks: r.checks };
  }

  function compute(p) {
    const vac = p.tool === "vacuum";
    const mHead = p.mUnit + p.mAcc + p.mWork;
    // --- joints from inside to outside; "carried" is everything inside the current joint
    let carried = mHead;
    const joints = p.joints.map((j, k) => {
      let out;
      if (j.kind === "rot") {
        const inner = carried - mHead;
        const items = [{ m: p.mWork, r: j.rWork, a: p.wA, b: p.wB }, { m: p.mUnit + p.mAcc, r: j.rUnit, a: j.uSize, b: j.uSize }];
        if (inner > 0) items.push({ m: inner, r: j.rInner, a: j.inSize, b: j.inSize }); // inner joints as one block
        out = { ...rotaryStage(p, j, items), kind: "rot", carried };
        carried += j.mRot;
      } else {
        const chain = cableChain(j), moving = carried + j.mass + (chain ? chain.moving : 0);
        out = { ...linearStage(p, j, moving, j.kind === "z", chain ? chain.drag : 0), kind: j.kind, carried, chain };
        carried = moving + j.body + (chain ? chain.mass - chain.moving : 0);
      }
      out.no = k + 2;
      return out;
    });

    // --- acceleration seen by the product
    let up = 0, hx = 0, hy = 0, spin = 0;
    joints.forEach((q, k) => {
      const j = p.joints[k];
      if (q.kind === "rot") {
        const r = Math.abs(j.rWork) / 1000, a = Math.hypot(q.alpha * r, q.omega * q.omega * r);
        q.productAcc = a; spin += a;
      } else if (q.kind === "z") up += q.a;
      else if (q.kind === "x") hx += q.a; else hy += q.a;
    });
    const side = Math.hypot(hx, hy);
    let A = G;
    scanPoses(p, joints, (f) => { A = Math.max(A, Math.sqrt(dot(f, f))); });

    let tool;
    const rotates = joints.some((q) => q.kind === "rot"), manual = p.sfGripMode === "manual";
    const typed = { v: p.sfGrip, why: "Hệ số nhập tay." };
    // Direction that matters on the tool: the pad normal (up when flat) or the gripping axis (along X when flat).
    const base = vac ? [0, 0, 1] : [1, 0, 0], set = mounted(p, base);
    // How far the tool's own "up" leaves the vertical, over all poses.
    let minUp = 1;
    const rotNos = scanPoses(p, joints, (f, turn) => { minUp = Math.min(minUp, turn(mounted(p, [0, 0, 1]))[2]); });
    const inclined = minUp < Math.cos(5 * Math.PI / 180), flipped = minUp <= Math.cos(45 * Math.PI / 180) + 1e-9;
    const worst = (cost) => {
      let best = { F: -1 };
      scanPoses(p, joints, (f, turn, angles) => {
        const u = turn(set), along = dot(f, u), across = Math.sqrt(Math.max(0, dot(f, f) - along * along)), F = cost(along, across);
        if (F > best.F + 1e-9) best = { F, along, across, dir: u, angles };
      });
      return best;
    };
    const pose = (w) => ({ worstDir: w.dir, worstAlong: w.along, worstAcross: w.across, worstPose: w.angles.map((a, i) => ({ no: rotNos[i], angle: a })), setDir: set });
    if (vac) {
      const method = p.vacStd === "smc" ? "smc" : "schmalz";
      const sf = manual ? typed : SF.vacuum(method, p.surface, rotates, inclined);
      // Pull normal to the pad plus shear held by friction; SMC multiplies the static weight only.
      const by = (m, s) => (m === "smc" ? () => p.mWork * G * s : (along, across) => p.mWork * s * (Math.max(0, along) + across / p.mu));
      const w = worst(by(method, sf.v)), F = w.F, other = method === "smc" ? "schmalz" : "smc";
      const altS = SF.vacuum(other, p.surface, rotates, inclined).v;
      const alt = { method: other, F: worst(by(other, altS)).F };
      const dReq = Math.sqrt(4 * F / (p.pads * Math.PI * p.vac / 1000));
      const d = PN.PADS.find((q) => q >= dReq) || null;
      tool = { type: "vacuum", F, dReq, d, A, flipped, method, alt, sfUsed: sf.v, sfWhy: sf.why, ...pose(w),
        checks: [{ key: "pad", label: "Vacuum pad size (cỡ giác hút)", value: dReq, limit: d || PN.PADS[PN.PADS.length - 1], unit: "mm", ok: !!d, hint: "Tăng số giác hút" }] };
    } else {
      const faces = p.tool === "clamp" ? 2 : p.fingers;
      const sf = manual ? typed : SF.grip(rotates);
      // Across the gripping axis: held by friction. Along it: carried by one face.
      const w = worst((along, across) => sf.v * p.mWork * (across / (faces * p.mu) + Math.abs(along))), F = w.F;
      const bore = p.tool === "clamp" ? pickBore(F / p.etaClamp, p.P) : null;
      tool = { type: p.tool, F, A, faces, bore, flipped, sfUsed: sf.v, sfWhy: sf.why, ...pose(w),
        checks: p.tool === "clamp"
          ? [{ key: "clamp", label: "Clamp cylinder thrust (lực xylanh kẹp)", value: F / p.etaClamp, limit: area(bore || bores[bores.length - 1]) * p.P, unit: "N", ok: !!bore, hint: "Tăng ma sát ngàm, áp suất, hoặc đỡ đáy phôi" }]
          : [{ key: "grip", label: "Gripper force per finger (lực kẹp mỗi ngón)", value: F, limit: p.fSel, unit: "N", ok: F <= p.fSel, hint: "Chọn tay kẹp lớn hơn, ngàm ma sát cao hoặc ôm hình (form-fit)" }] };
    }

    // --- motion sequence: lift (Z), travel (the others), lower, release, lift, return, lower
    const seq = [];
    let state = { grip: 0 };
    joints.forEach((q) => (state["j" + q.no] = 0));
    const step = (name, t, to) => { const from = state; state = { ...from, ...to }; seq.push({ name, t, from, to: state }); };
    const title = (q) => "khớp " + q.no + " " + (q.kind === "rot" ? "xoay" : "trục " + q.kind.toUpperCase());
    const run = (list, to, label) => {
      if (!list.length) return;
      if (p.together && list.length > 1) step(list.map(title).join(" + ") + " " + label, Math.max(...list.map((q) => q.time)), Object.fromEntries(list.map((q) => ["j" + q.no, to])));
      else list.forEach((q) => step(title(q) + " " + label, q.time, { ["j" + q.no]: to }));
    };
    const zs = joints.filter((q) => q.kind === "z"), others = joints.filter((q) => q.kind !== "z");
    step("Kẹp (khớp 1)", p.tGrip, { grip: 1 }); run(zs, 1, "nâng"); run(others, 1, "đi"); run(zs, 0, "hạ");
    step("Nhả (khớp 1)", p.tGrip, { grip: 0 }); run(zs, 1, "nâng"); run([...others].reverse(), 0, "về"); run(zs, 0, "hạ");
    const cycle = seq.reduce((s, q) => s + q.t, 0);

    const checks = [...tool.checks.map((c) => ({ ...c, joint: 1, label: "Khớp 1 · " + c.label })), ...joints.flatMap((q) => q.checks.map((c) => ({ ...c, joint: q.no, label: "Khớp " + q.no + " · " + c.label })))];
    const warnings = [];
    if (vac && tool.method === "smc" && !manual && tool.alt.F > tool.F) warnings.push("Gia tốc lớn: tính theo Schmalz (có gia tốc) ra lực lớn hơn cách SMC, nên chọn theo giá trị lớn hơn.");
    if (vac && tool.flipped) warnings.push("Pad nghiêng từ 45° trở lên (đặt nghiêng hoặc bị lật): nếu được, đổi bố trí để pad luôn nằm ngang hoặc thêm gờ đỡ phôi.");
    if (zs.some((q) => q.type !== "cylinder")) warnings.push("Trục Z: motor phải có phanh để không rơi tải khi mất điện.");
    if (zs.some((q) => q.type === "belt")) warnings.push("Trục đứng dùng đai: cần cơ cấu chống rơi khi đứt đai, hoặc đổi sang vít me.");
    if (!vac) warnings.push("Kẹp ma sát phải giữ được phôi khi mất khí: dùng van giữ áp hoặc tay kẹp có lò xo.");
    return { mHead, total: carried, tool, joints, up, side, spin, A, seq, cycle, checks, warnings, ok: checks.every((c) => c.ok) };
  }
  // Position of each joint at time t.
  function stateAt(r, t) {
    let tt = ((t % r.cycle) + r.cycle) % r.cycle;
    for (const q of r.seq) {
      if (tt <= q.t) {
        const u = tt / q.t, e = u * u * (3 - 2 * u), o = { name: q.name };
        for (const k in q.from) o[k] = q.from[k] + (q.to[k] - q.from[k]) * e;
        return o;
      }
      tt -= q.t;
    }
    return { name: "", ...r.seq[r.seq.length - 1].to };
  }

  const api = { compute, stateAt, SCREWS };
  if (node) module.exports = api; else root.H871Mech = api;
})(this);

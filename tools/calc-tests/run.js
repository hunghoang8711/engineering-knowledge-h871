// Independent hand-calculation checks for the calculator cores. Run: node tools/calc-tests/run.js
const dir = "../../frontend/tools/";
const BS = require(dir + "ball-screw-core.js"), PN = require(dir + "pneumatic-core.js");
const CV = require(dir + "conveyor-core.js"), BD = require(dir + "belt-core.js");
let pass = 0, fail = 0;
const near = (name, got, want, tol = 0.005) => {
  const ok = Math.abs(got - want) <= Math.abs(want) * tol + 1e-9; ok ? pass++ : fail++;
  if (!ok) console.log("FAIL", name, "got", got, "want", want);
};

// ---- ball screw (defaults of the page)
const bs = { mTool: 15, mWork: 35, angle: 0, mu: 0.01, fGuide: 20, fExt: 0, stroke: 600, vmax: 300, ta: 0.2, td: 0.2, dwell: 0.5, mount: "fixed-supported", lead: 10, dia: 25, root: 21.9, pcd: 25.75, screwLength: 900, lb: 800, ca: 16000, c0a: 33000, preload: 0, eta: 0.9, tBearing: 0.1, ratio: 1, etaGear: 0.95, jCoupling: 1e-5, jMotor: 1.26e-4, pRated: 750, nRated: 3000, tRated: 2.387, tMax: 7.16, railSpan: 300, blockSpan: 200, wx: 0, wy: 0, wz: 150, hTool: 50, hScrew: 40, gC: 27100, gC0: 36680, gfw: 1.5, gFsMin: 2, sf: 1.2, jRatioMax: 10, fw: 1.2, fsMin: 2, dnMax: 70000, lifeReq: 20000 };
const r = BS.compute(bs);
near("screw accel force", r.Fmax, 50 * 1.5 + 0.01 * 50 * 9.80665 + 20);
near("screw speed", r.nScrew, 1800);
near("critical speed (MISUMI 15.1)", r.Ncrit, 15.1 * 21.9 / 800 ** 2 * 1e7);
near("buckling (MISUMI 10)", r.Pbuck, 10 * 21.9 ** 4 / 800 ** 2 * 1e4, 0.01);
near("yield (MISUMI 116 d²)", r.Pyield, 116 * 21.9 ** 2, 0.01);
const F = [99.90, 24.90, -50.10, -99.90, -24.90, 50.10], tt = [0.2, 1.8, 0.2, 0.2, 1.8, 0.2], nn = [900, 1800, 900, 900, 1800, 900];
const sumNt = tt.reduce((s, t, k) => s + t * nn[k], 0);
near("Fm without preload", r.Fm, Math.cbrt(F.reduce((s, f, k) => s + Math.abs(f) ** 3 * nn[k] * tt[k], 0) / sumNt));
const rp = BS.compute({ ...bs, preload: 800 }), lift = 2 ** 1.5 * 800;
const side = (f, sg) => { const l = 800 * (1 + Math.abs(f) / lift) ** 1.5; return f * sg >= 0 ? l : l - Math.abs(f); };
near("Fm with preload", rp.Fm, Math.cbrt(Math.max(...[1, -1].map((sg) => F.reduce((s, f, k) => s + side(f, sg) ** 3 * nn[k] * tt[k], 0))) / sumNt));
near("life with preload", rp.Lh, (16000 / (1.2 * rp.Fm)) ** 3 * 1e6 / (60 * rp.nMean));
near("preload off above 2.83 Fp", BS.compute({ ...bs, fExt: 5000, preload: 100 }).Fm > 3000 ? 1 : 0, 1);

// ---- pneumatics
const c = PN.cylinder({ m: 20, angle: 0, mu: 0.2, fExt: 0, P: 0.5, stroke: 200, te: 1, tr: 1, rate: 10, qty: 1, tube: "6x4", tubeLen: 2, dP: 0.1, kSeries: 2, bore: "32", eta: 0.5, eAllow: 1 });
near("cylinder load", c.Fe, 0.2 * 20 * 9.81);
near("cylinder thrust", c.Te, Math.PI * 16 ** 2 * 0.5);
near("cylinder air per cycle", c.air.qCyl, Math.PI / 4 * (32 ** 2 + 32 ** 2 - 16 ** 2) * 200 * (0.601325 / 0.101325) / 1e6);
const sup = { P: 0.5, dP: 0.1, kSeries: 2, tube: "6x4", tubeLen: 2, rate: 10, qty: 1, qEj: 40, tSuc: 1, nEj: 1 };
near("vacuum case II (Schmalz example)", PN.vacuum({ ...sup, m: 61.33, lcase: "2", vz: 0, tz: 1, vh: 5000, th: 1, mu: 0.5, sf: 1.5, vac: 60, n: 4, pad: "auto" }).F, 1822, 0.002);
near("vacuum case I (Schmalz example)", PN.vacuum({ ...sup, m: 61.33, lcase: "1", vz: 5000, tz: 1, vh: 0, th: 1, mu: 0.5, sf: 1.5, vac: 60, n: 4, pad: "auto" }).F, 1363, 0.002);
const gr = PN.gripper({ ...sup, vol: 10, tAct: 0.5, kase: "lift", grip: "friction", dir: "along", m: 2.5, v: 400, ta: 0.5, td: 0.5, n: 2, mu: 0.2, sf: 4, e: 0, rc: 10, fSel: 300 });
near("gripper lift", gr.F, 4 * 2.5 * (9.81 + 0.8) / 0.4);
// ISO 6358 subsonic flow: Q = 600·C·(p1+0.101)·sqrt(1-((x-b)/(1-b))²)
const x = 0.501325 / 0.601325;
near("supply conductance", c.air.C, c.air.Qpeak / (600 * 0.601325 * Math.sqrt(1 - ((x - 0.3) / 0.7) ** 2)));
const cl = PN.clamp({ ...sup, m: 2, kase: "slide", sf: 2, Fm: 100, mu1: 0.2, mu2: 0.2, mech: "direct", eta: 0.8, bore: "auto", stroke: 10, tAct: 0.5 });
near("clamp anti-slide", cl.Fc, (2 * 100 - 0.2 * 2 * 9.81) / 0.4);
const ro = PN.rotary({ ...sup, vol: 10, tAct: 0.5, shape: "point", m: 1, r: 100, D: 0, a: 0, b: 0, axis: "vertical", angle: 90, t: 1, ki: 10, kr: 5, tSel: 1, eAllow: 1 });
near("rotary torque", ro.Treq, 10 * 0.01 * Math.PI);

// ---- conveyor
const cv = { m: 30, mBelt: 4, mRoll: 0, angle: 0, fExt: 0, f: 0.3, fRet: 0.05, v: 12, ta: 0.5, tRun: 5, tStop: 2, pulley: 60, mPulley: 1.2, width: 300, ply: "1", muP: 0.3, wrap: 180, ratioMode: "manual", ratio: 20, etaGear: 0.8, eta: 0.95, pRated: 90, nRated: 1350, kMax: 2, jMotor: 1.6, sf: 1.5, jRatioMax: 30, motorType: "induction" };
const q = CV.compute(cv), Fc = 9.80665 * (0.3 * 32 + 0.05 * 2);
near("conveyor tension", q.F, Fc);
near("conveyor motor speed", q.nMotor, 0.2 / (Math.PI * 0.06) * 60 * 20);
near("conveyor running torque", q.Trun, Fc * 0.03 / (20 * 0.8 * 0.95));
near("wrap factor (MISUMI table 1.7 at μ0.3)", q.K, 1.7, 0.05);
near("belt power", q.power, Fc * 0.2 / 0.76);
near("incline adds m g sinθ", CV.compute({ ...cv, angle: 10 }).Fg, 30 * 9.80665 * Math.sin(Math.PI / 18));

// ---- timing belt
const g = BD.geometry(20, 60, 5, 200), d1 = 100 / Math.PI, d2 = 300 / Math.PI;
near("belt length from center", 2 * g.center + Math.PI * (d1 + d2) / 2 + (d2 - d1) ** 2 / (4 * g.center), g.L, 0.001);
near("whole teeth", g.L % 5, 0);
const br = BD.rotary({ tLoad: 5, jLoad: 200, n2: 300, ta: 0.3, tRun: 1, tStop: 1, type: "S5M", z1: 20, z2: 60, C: 200, width: "25", hours: 8, fAllow: 0, eta: 0.95, pRated: 400, nRated: 3000, kMax: 3, jMotor: 0.37, sf: 1.5, jRatioMax: 10 });
near("belt ratio", br.i, 3); near("motor speed", br.n1, 900);
near("allowable = 2/3 table", br.allow, 200);
near("design factor K1+K2+K3", br.K, 1.1 + 0.3 + 0.1);
const bl = BD.linear({ m: 10, mBelt: 0, angle: 0, mu: 0.05, fExt: 0, stroke: 1000, v: 1000, ta: 0.25, dwell: 0.5, type: "S5M", z1: 24, overhang: 200, width: "auto", hours: 16, fAllow: 0, eta: 0.95, ratio: 5, etaGear: 0.9, pRated: 200, nRated: 3000, kMax: 3, jMotor: 0.22, sf: 1.5, jRatioMax: 10 });
near("linear belt force", bl.Te, 10 * 4 + 0.05 * 10 * 9.80665);
near("linear motor speed", bl.nMotor, 1 / 0.12 * 60 * 5);

// ---- stacked mechanism (joint chain)
const MC = require(dir + "mechanism-core.js");
const head = { tool: "gripper", mWork: 1.5, wA: 100, wB: 60, mUnit: 0.8, mAcc: 0.5, mu: 0.2, sfGripMode: "manual", sfGrip: 2, fingers: 2, fSel: 100, etaClamp: 0.7, pads: 4, vac: 60, P: 0.5, tGrip: 0.3, together: false, sfMotorMode: "manual", sfMotor: 1.5, lifeReq: 20000 };
const rj = { kind: "rot", type: "pneumatic", rAxis: "horizontal", angle: 90, rTime: 0.8, rTa: 0.2, rRatio: 50, rWork: 120, rUnit: 60, uSize: 80, rInner: 100, inSize: 150, rOverhang: 50, mRot: 2, ki: 10, kr: 5, tSel: 20, eAllow: 0.5 };
const lj = (kind, type) => ({ kind, type, stroke: kind === "z" ? 150 : 600, v: kind === "z" ? 300 : 500, ta: 0.2, mass: kind === "z" ? 1.5 : 3, body: kind === "z" ? 6 : 8, screw: "auto", belt: "S8M", z1: 24, ratio: 5, eta: 0.5, offset: 80, height: 100, railSpan: 150, blockSpan: 120 });
const mr = MC.compute({ ...head, joints: [rj, lj("z", "cylinder"), lj("x", "screw")] });
near("Z moving mass", mr.joints[1].mass, 2.8 + 2 + 1.5);
// regressions from the 2026-12-28 audit
const gfs = (offset) => MC.compute({ ...head, joints: [{ ...lj("x", "screw"), offset }] }).joints[0].checks.find((c) => c.key === "gfs").value;
near("load CG offset reaches the guide blocks", gfs(800) < gfs(0) / 3 ? 1 : 0, 1);
const hc = MC.compute({ ...head, joints: [{ ...lj("x", "cylinder"), mass: 10, etaMode: "manual", eta: 0.7, v: 300, stroke: 300 }] }).joints[0];
near("horizontal cylinder: rod side also reaches the thrust", Math.PI * (hc.bore ** 2 - PN.BORES[hc.bore] ** 2) / 4 * head.P >= hc.Freq ? 1 : 0, 1);
near("anti-lift clamp at 90 deg holds the sliding weight", PN.clamp({ ...sup, m: 10, kase: "lift", tilt: 90, sf: 2.5, Fm: 0, mu1: 0.15, mu2: 0.15, mech: "direct", eta: 0.7, bore: "auto", stroke: 30, tAct: 0.5 }).Fc, 2.5 * 10 * 9.81 / 0.3, 0.01);
near("X carries Z axis too", mr.joints[2].mass, 2.8 + 2 + 1.5 + 6 + 3);
const Jh = (1.5 * ((100 ** 2 + 60 ** 2) / 12 + 120 ** 2) + 1.3 * (2 * 80 ** 2 / 12 + 60 ** 2)) / 1e6;
near("rotary inertia", mr.joints[0].J, Jh);
near("rotary gravity torque", mr.joints[0].Tg, 9.80665 * (1.5 * 0.12 + 1.3 * 0.06));
near("rotary torque", mr.joints[0].Treq, 10 * Jh * 2 * (Math.PI / 2) / 0.64 + 5 * mr.joints[0].Tg);
near("Z cylinder force", mr.joints[1].force, mr.joints[1].mass * (9.80665 + 0.3 / 0.2));
// 90 deg flip about Y: at worst the gripping axis carries part of the weight, never less than the flat case
near("grip force covers flat case", mr.tool.F >= 2 * 1.5 * mr.tool.A / (2 * 0.2) - 1e-9 ? 1 : 0, 1);
// rotary outside a Z axis also turns the Z axis
const outer = MC.compute({ ...head, joints: [lj("z", "cylinder"), rj] });
near("outer rotary mass", outer.joints[1].mass, 2.8 + 1.5 + 6);
near("outer rotary gravity", outer.joints[1].Tg, 9.80665 * (1.5 * 0.12 + 1.3 * 0.06 + 7.5 * 0.1));
near("sequence ends at start", Object.entries(MC.stateAt(mr, mr.cycle - 1e-9)).filter(([k]) => k !== "name").reduce((a, [, v]) => a + v, 0) < 0.001 ? 1 : 0, 1);
for (const [t, joints] of [["vacuum", [lj("y", "belt"), lj("x", "belt")]], ["clamp", [rj, { ...rj, type: "servo", rAxis: "vertical" }, lj("z", "screw"), lj("x", "cylinder"), lj("y", "screw")]], ["gripper", []]]) {
  const o = MC.compute({ ...head, tool: t, joints, together: true });
  near("finite " + t + " " + joints.length, JSON.stringify(o, (k, v) => typeof v === "number" && !Number.isFinite(v) ? "BAD" : v).includes("BAD") ? 0 : 1, 1);
}

// Safety factors by case
const SF = require("../../frontend/tools/safety-core.js");
near("grip S translate (SMC)", SF.grip(false).v, 4, 0);
near("grip S rotating", SF.grip(true).v, 6, 0);
near("vacuum S Schmalz swivel", SF.vacuum("schmalz", "smooth", true, false).v, 2.5, 0);
near("vacuum S SMC horizontal", SF.vacuum("smc", "smooth", false, false).v, 4, 0);
near("vacuum S SMC vertical", SF.vacuum("smc", "smooth", true, true).v, 8, 0);
near("vacuum SMC force = m g S", PN.vacuum({ ...sup, m: 5, std: "smc", lcase: "3", vz: 500, tz: 0.3, vh: 0, th: 1, mu: 0.5, sf: 8, vac: 60, n: 4, pad: "auto" }).F, 5 * 9.81 * 8, 0.001);
{
  const base = { tool: "vacuum", mWork: 1, wA: 100, wB: 60, mUnit: 0.5, mAcc: 0.3, mu: 0.5, sfGripMode: "auto", sfGrip: 4, fingers: 2, fSel: 300, etaClamp: 0.7, pads: 4, vac: 60, P: 0.5, tGrip: 0.3, together: false, sfMotorMode: "auto", sfMotor: 1.5, lifeReq: 20000, vacStd: "schmalz", surface: "smooth" };
  const lin = (kind) => ({ kind, type: "cylinder", stroke: 100, v: 200, ta: 0.2, mass: 1, body: 2, etaMode: "auto", eta: 0.5 });
  const rot = { kind: "rot", type: "pneumatic", rAxis: "horizontal", angle: 90, rTime: 1, rWork: 100, rUnit: 50, uSize: 80, rOverhang: 50, mRot: 2, ki: 10, kr: 5, tSel: 20, eAllow: 0.5 };
  const flat = MC.compute({ ...base, joints: [lin("z"), lin("x")] }), turn = MC.compute({ ...base, joints: [rot, lin("z")] });
  near("mechanism vacuum S translate", flat.tool.sfUsed, 1.5, 0);
  near("mechanism vacuum S 90 deg", turn.tool.sfUsed, 2.5, 0);
  near("mechanism vacuum SMC 90 deg", MC.compute({ ...base, vacStd: "smc", joints: [rot] }).tool.sfUsed, 8, 0);
  near("mechanism eta Z", flat.joints[0].sfUsed, 0.5, 0);
  near("mechanism eta X guided", flat.joints[1].sfUsed, 0.7, 0);
}

// Tool tilt angle and plastic cable chain
{
  const base = { tool: "vacuum", mWork: 2, wA: 100, wB: 60, mUnit: 0.5, mAcc: 0.3, mu: 0.5, sfGripMode: "manual", sfGrip: 2, fingers: 2, fSel: 300, etaClamp: 0.7, pads: 4, vac: 60, P: 0.5, tGrip: 0.3, together: false, sfMotorMode: "auto", sfMotor: 1.5, lifeReq: 20000, vacStd: "schmalz", surface: "smooth" };
  const f = (extra) => MC.compute({ ...base, joints: [], ...extra }).tool.F;
  near("pad tilt 0 = m g S", f({}), 2 * 9.81 * 2, 0.001);
  near("pad tilt 90 = m g S / mu", f({ toolRy: 90 }), 2 * 9.81 * 2 / 0.5, 0.001);
  near("grip tilt 90 = m g S", f({ tool: "gripper", toolRy: 90 }), 2 * 9.81 * 2, 0.001);
  near("pad tilt 90 about X", f({ toolRx: 90 }), 2 * 9.81 * 2 / 0.5, 0.001);
  near("turning about vertical keeps a flat pad flat", f({ toolRz: 90 }), 2 * 9.81 * 2, 0.001);
  // X travel (a = 1 m/s2): along the gripping axis as mounted, across it after Rz = 90
  const xs = { kind: "x", type: "cylinder", stroke: 600, v: 200, ta: 0.2, mass: 1, body: 2, etaMode: "auto" };
  const g = (extra) => MC.compute({ ...base, tool: "gripper", joints: [xs], ...extra }).tool.F;
  near("grip: acceleration along axis", g({}), Math.max(2 * 2 * 9.81 / (2 * 0.5), 2 * 2 * (9.81 / (2 * 0.5) + 1)), 0.001);
  near("grip: acceleration across axis", g({ toolRz: 90 }), 2 * 2 * Math.hypot(9.81, 1) / (2 * 0.5), 0.001);
  const flip = (rAxis, extra) => MC.compute({ ...base, joints: [{ kind: "rot", type: "pneumatic", rAxis, angle: 90, rTime: 1e3, rWork: 0, rUnit: 0, uSize: 80, rOverhang: 0, mRot: 1, ki: 10, kr: 5, tSel: 20, eAllow: 1 }], ...extra }).tool;
  near("flip about X = m g S sqrt(1+1/mu^2)", flip("x").F, 2 * 9.81 * 2 * Math.hypot(1, 2), 0.5);
  near("flip about Y same size", flip("horizontal").F, flip("x").F, 0.001);
  near("vertical-axis turn keeps pad flat", flip("vertical").F, 2 * 9.81 * 2, 0.001);
  near("flip worst position", flip("x").worstPose[0].angle, 63, 1);
  const lin = { kind: "x", type: "cylinder", stroke: 600, v: 200, ta: 0.2, mass: 1, body: 2, etaMode: "auto", cchain: "1", cq: 1, cR: 55, cF: 5 };
  const on = MC.compute({ ...base, joints: [lin] }).joints[0], off = MC.compute({ ...base, joints: [{ ...lin, cchain: "0" }] }).joints[0];
  near("chain length S/2 + pi R + 2 pitch", on.chain.L, 300 + Math.PI * 55 + 66, 0.001);
  near("chain adds half its mass", on.mass - off.mass, on.chain.mass / 2, 0.001);
  near("pneumatic pad case V at 0 deg = case II lift+move", PN.vacuum({ ...sup, m: 5, lcase: "5", tilt: 0, vz: 500, tz: 0.5, vh: 500, th: 0.5, mu: 0.5, sf: 1.5, vac: 60, n: 4, pad: "auto" }).F, 5 * 1.5 * (9.81 + 1 + 1 / 0.5), 0.001);
  const c = { ...sup, m: 2, kase: "slide", sf: 2, Fm: 100, mu1: 0.2, mu2: 0.2, mech: "direct", eta: 0.8, bore: "auto", stroke: 10, tAct: 0.5 };
  near("fixture tilt 90: weight pulls along, no table friction", PN.clamp({ ...c, tilt: 90 }).Fc, 2 * (100 + 2 * 9.81) / 0.4, 0.001);
}

// catalog checks 2026-12-28
[[12, 6], [16, 8], [20, 10], [25, 12], [32, 16], [40, 16], [50, 20]].forEach(([b, r]) => { if (PN.BORES[b]) near("SMC CQ2 rod, bore " + b, PN.BORES[b], r); });
near("1605 preset not above HIWIN rolled Ca", require("../../frontend/tools/mechanism-core.js").SCREWS["1605"][4] <= 679 * 9.81 ? 1 : 0, 1);

console.log(`RESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

/* 3D illustrations for the pneumatic tools. The player clock runs even without WebGL. */
const host = document.getElementById("bs-3d"), hud = document.getElementById("bs-hud");
const slider = document.getElementById("bs-time"), playBtn = document.getElementById("bs-play");

let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches, time = 0, last = null, view = null;
const label = () => (playBtn.textContent = playing ? "Pause (tạm dừng)" : "Play (chạy)");
label();
playBtn.addEventListener("click", () => { playing = !playing; label(); });
slider.addEventListener("input", () => { playing = false; label(); if (window.h871PN) time = slider.value / 1000 * window.h871PN.r.cycle; });

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
// Phase list [name, duration]; returns name, index and progress at time t.
function phaseAt(list, t) {
  for (let i = 0; i < list.length; i++) { if (t <= list[i][1] || i === list.length - 1) return { name: list[i][0], i, u: clamp(t / list[i][1], 0, 1) }; t -= list[i][1]; }
}

// Trapezoidal motion: position fraction and phase at time t.
function trapezoid(t, ta, tc, td) {
  const v = 1 / (ta / 2 + tc + td / 2);
  if (t < ta) return { q: v * t * t / (2 * ta), ph: "acc", v: v * t / ta };
  if (t < ta + tc) return { q: v * (ta / 2 + t - ta), ph: "const", v };
  const r = clamp(ta + tc + td - t, 0, td);
  return { q: 1 - v * r * r / (2 * td), ph: t >= ta + tc + td ? "stop" : "dec", v: v * r / td };
}
const PH = { acc: "tăng tốc", const: "đều", dec: "giảm tốc", stop: "dừng" };
const turning = (p) => p.kase === "swing" || p.kase === "flip";

// Timeline per tool (same total as result.cycle).
function timeline({ tool, p, r }, t) {
  if (tool === "cylinder") {
    const s = phaseAt([["Extend (đẩy ra)", p.te], ["Dwell (dừng)", r.dwell], ["Retract (rút về)", p.tr], ["Dwell (dừng)", r.dwell]], t);
    const x = s.i === 0 ? smooth(s.u) : s.i === 1 ? 1 : s.i === 2 ? 1 - smooth(s.u) : 0;
    return { ...s, x, text: `${s.name}\nx = ${(x * p.stroke).toFixed(0)} mm\nBore Ø${r.bore}\nF = ${(s.i < 2 ? r.Te : r.Tr).toFixed(0)} N (lý thuyết)\nQ cấp = ${r.air.Qpeak.toFixed(0)} L/min` };
  }
  if (tool === "vacuum") {
    const s = phaseAt([["Grip (hút phôi)", 0.6], ["Lift (nâng)", p.tz], ["Transfer (di chuyển)", p.th], ["Transfer (di chuyển)", p.th], ["Lower (hạ)", p.tz], ["Release (nhả)", 1.8]], t);
    const lift = s.i === 0 ? 0 : s.i === 1 ? smooth(s.u) : s.i < 4 ? 1 : s.i === 4 ? 1 - smooth(s.u) : 0;
    const move = s.i < 2 ? 0 : s.i === 2 ? 0.5 * s.u * s.u : s.i === 3 ? 1 - 0.5 * (1 - s.u) * (1 - s.u) : s.i === 4 ? 1 : 1 - smooth((s.u - 0.3) / 0.7);
    const holding = s.i < 5;
    return { ...s, lift, move, holding, text: `${s.name}\n${r.d ? p.n + " pad Ø" + r.d : ""}\nF cần = ${r.F.toFixed(0)} N\nF hút = ${r.total.toFixed(0)} N` };
  }
  if (tool === "gripper") {
    const s = phaseAt([["Close (kẹp)", 0.6], ["Move (đi)", r.moveTime], ["Stop (dừng)", 1.2], ["Return (về)", r.moveTime], ["Open (mở)", 1]], t);
    const tm = s.i === 1 || s.i === 3 ? s.u * r.moveTime : 0;
    let m = { q: 0, ph: "stop", v: 0 };
    if (s.i === 1 || s.i === 3) m = turning(p) ? trapezoid(tm, r.rot.ta, r.rot.tc, r.rot.td) : trapezoid(tm, p.ta, 0.6, p.kase === "estop" ? p.tStop : p.td);
    const sign = s.i < 3 ? 1 : -1;
    const q = s.i === 0 ? 0 : s.i === 1 ? m.q : s.i === 2 ? 1 : s.i === 3 ? 1 - m.q : 0;
    const close = s.i === 0 ? smooth(s.u) : s.i < 4 ? 1 : 1 - smooth(s.u * 2);
    const settle = s.i === 2 ? s.u * 1.2 : null;
    const stop = p.kase === "estop" ? p.tStop : p.td, speed = p.kase === "combined" ? Math.hypot(p.v, p.vz) : p.v;
    const now = turning(p) ? `θ = ${(q * p.angle).toFixed(0)}°  ω = ${(m.v * r.rot.th).toFixed(1)} rad/s` : `v = ${(m.v * (p.ta / 2 + 0.6 + stop / 2) * speed).toFixed(0)} mm/s`;
    return { ...s, q, ph: m.ph, sign, close, settle, text: `${s.name}${s.i === 1 || s.i === 3 ? " · " + PH[m.ph] : ""}\n${now}\nF/ngón cần = ${r.F.toFixed(0)} N\nTay kẹp = ${p.fSel} N` };
  }
  if (tool === "clamp") {
    const s = phaseAt([["Clamp (kẹp)", p.tAct], [p.kase === "push" ? "Hold (giữ định vị)" : "Process (gia công)", 2.4], ["Unclamp (mở kẹp)", p.tAct], ["Idle (chờ)", 0.6]], t);
    const c = s.i === 0 ? smooth(s.u) : s.i === 1 ? 1 : s.i === 2 ? 1 - smooth(s.u) : 0;
    return { ...s, c, text: `${s.name}\nF kẹp cần = ${r.Fc.toFixed(0)} N\nF đạt = ${r.actual.toFixed(0)} N\nBore Ø${r.bore}` };
  }
  const s = phaseAt([["Rotate (quay đi)", p.t], ["Stop (dừng)", 0.8], ["Return (quay về)", p.t], ["Stop (dừng)", 0.8]], t);
  const q = s.i === 0 ? s.u * s.u : s.i === 1 ? 1 : s.i === 2 ? 1 - s.u * s.u : 0;
  const w = s.i === 0 ? r.omega * s.u : s.i === 2 ? -r.omega * s.u : 0;
  return { ...s, q, text: `${s.name}\nθ = ${(q * p.angle).toFixed(0)}°\nω = ${w.toFixed(2)} rad/s\nT cần = ${r.Treq.toFixed(2)} N·m` };
}

async function init3d() {
  const THREE = await import("three");
  const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  camera.position.set(6, 6, 13);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.5, 0); controls.enableDamping = true;
  controls.minDistance = 7; controls.maxDistance = 34; controls.enablePan = false; controls.maxPolarAngle = Math.PI * 0.62;
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(5, 10, 7); scene.add(sun);
  scene.add(new THREE.GridHelper(30, 30, 0x2b4263, 0x1a2a42));

  const mat = (color, metal = 0.35, rough = 0.45, opacity = 1) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
  const M = { base: mat(0x475569), steel: mat(0xd7dee8, 0.8, 0.28), dark: mat(0x334155), accent: mat(0x0891b2), glass: mat(0x7dd3fc, 0.2, 0.2, 0.28), load: mat(0xd99a2b, 0.1, 0.7), rubber: mat(0x111827, 0.1, 0.9), air: mat(0x38bdf8, 0.1, 0.5, 0.55) };
  const mesh = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); return o; };
  const box = (w, h, d, m, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const cyl = (r, h, m, x = 0, y = 0, z = 0) => mesh(new THREE.CylinderGeometry(r, r, h, 36), m, x, y, z);
  const cylX = (r, h, m, x, y) => { const o = cyl(r, h, m, x, y); o.rotation.z = Math.PI / 2; return o; };
  const arrow = (color) => new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, color, 0.3, 0.2);

  // ---- Shared pneumatic parts (simplified, in the style of maker CAD models) ----
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const brass = mat(0xb8a06a, 0.7, 0.35), blue = mat(0x2563eb, 0.2, 0.4), alu = mat(0xaeb9c7, 0.6, 0.4);
  const hex = (r, h, m, x = 0, y = 0, z = 0) => mesh(new THREE.CylinderGeometry(r, r, h, 6), m, x, y, z);
  // Push-in fitting pointing along +Z.
  function fitting(x, y, z, size = 1) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(size);
    const a = hex(0.13, 0.1, brass, 0, 0, 0.05), b = cyl(0.09, 0.18, alu, 0, 0, 0.17), c = cyl(0.11, 0.07, blue, 0, 0, 0.29);
    [a, b, c].forEach((o) => (o.rotation.x = Math.PI / 2));
    g.add(a, b, c); return g;
  }
  // Air hose through the given points; own material so the pressurised line can light up.
  function hose(points, radius = 0.055) {
    const m = mat(0x1d4ed8, 0.1, 0.5);
    const o = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, radius, 10, false), m, 0, 0, 0);
    o.userData.on = (flag) => { m.color.setHex(flag ? 0x38bdf8 : 0x1e3a8a); m.emissive.setHex(flag ? 0x0c4a6e : 0); };
    return o;
  }
  const led = (x, y, z) => {
    const m = mat(0x1f2937, 0.1, 0.5), o = mesh(new THREE.SphereGeometry(0.06, 12, 10), m, x, y, z);
    o.userData.on = (flag) => { m.color.setHex(flag ? 0x4ade80 : 0x334155); m.emissive.setHex(flag ? 0x16a34a : 0); };
    return o;
  };
  // 5-port solenoid valve on a sub-base.
  function valve() {
    const g = new THREE.Group();
    const a = led(-0.2, 0.62, 0.18), b = led(0.2, 0.62, 0.18);
    g.add(box(1.1, 0.18, 0.62, alu, 0, 0.09), box(0.9, 0.34, 0.48, M.dark, 0, 0.35), box(0.62, 0.14, 0.36, M.base, 0, 0.55), fitting(-0.28, 0.3, 0.24, 0.9), fitting(0.28, 0.3, 0.24, 0.9), a, b);
    g.userData.on = (side) => { a.userData.on(side === 0); b.userData.on(side === 1); };
    return g;
  }
  // Tie-rod cylinder along +Y (rear cap at y = 0); rod extends with set(0..1).
  function actuator(R, L, rodR, protrude = 0.3) {
    const g = new THREE.Group(), cap = Math.min(0.26, L * 0.14), pt = cap * 0.8, S = L - 2 * cap - pt;
    g.add(mesh(new THREE.CylinderGeometry(R * 1.1, R * 1.1, L - 2 * cap, 40, 1, true), M.glass, 0, L / 2, 0));
    const ports = [cap / 2, L - cap / 2].map((y) => { const f = fitting(0, y, R * 1.25, clamp(R * 1.5, 0.55, 1)); g.add(box(R * 2.5, cap, R * 2.5, alu, 0, y), f); return f; });
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([i, k]) => g.add(cyl(R * 0.09, L + 0.04, M.steel, i * R, L / 2, k * R), hex(R * 0.17, 0.08, M.dark, i * R, -0.04, k * R), hex(R * 0.17, 0.08, M.dark, i * R, L + 0.04, k * R)));
    g.add(cyl(rodR * 1.9, 0.1, M.dark, 0, L + 0.05));
    const sensors = [cap + pt, L - cap - pt].map((y) => { const d = led(R * 1.28, y + 0.1, R); g.add(box(0.12, 0.3, 0.14, M.rubber, R * 1.2, y, R), d); return d; });
    const piston = cyl(R, pt, M.accent), rod = cyl(rodR, 1, M.steel), nut = hex(rodR * 1.8, 0.14, M.dark);
    const rear = cyl(R * 0.97, 1, M.air), front = cyl(R * 0.97, 1, M.air);
    g.add(piston, rod, nut, rear, front);
    g.userData = { R, L, cap, S, protrude, ports, set(x, side) {
      x = clamp(x, 0, 1);
      const y = cap + pt / 2 + x * S, tip = L + protrude + x * S;
      piston.position.y = y; rod.scale.y = tip - y; rod.position.y = (tip + y) / 2; nut.position.y = tip - 0.07;
      const a = Math.max(0.02, y - pt / 2 - cap), b = Math.max(0.02, L - cap - y - pt / 2);
      rear.scale.y = a; rear.position.y = cap + a / 2; front.scale.y = b; front.position.y = y + pt / 2 + b / 2;
      rear.visible = side === 0; front.visible = side === 1;
      sensors[0].userData.on(x < 0.03); sensors[1].userData.on(x > 0.97);
      return tip;
    } };
    return g;
  }
  const setArrow = (a, from, dir, length, show = true) => { a.visible = show; if (!show) return; a.position.copy(from); a.setDirection(dir.clone().normalize()); a.setLength(length, 0.3, 0.2); };

  // Parallel / 3-jaw gripper. Origin = workpiece centre, fingers close along local X.
  function gripperUnit(p, R, H) {
    const g = new THREE.Group(), n = Math.round(clamp(p.n, 2, 6)), top = H / 2 + 0.3;
    if (n === 2) {
      g.add(box(2 * R + 1.5, 0.62, 0.95, alu, 0, top + 0.42), box(2 * R + 1.55, 0.14, 0.45, M.steel, 0, top + 0.06), box(2 * R + 1.1, 0.16, 0.97, M.dark, 0, top + 0.62));
      [-0.35, 0.35].forEach((x) => g.add(fitting(x, top + 0.38, 0.48, 0.7)));
      g.add(box(0.5, 0.1, 0.06, M.rubber, 0, top + 0.2, 0.49), led(0.32, top + 0.2, 0.5));
    } else {
      g.add(cyl(R + 0.75, 0.62, alu, 0, top + 0.42), cyl(R + 0.5, 0.12, M.dark, 0, top + 0.78), fitting(-0.25, top + 0.42, R + 0.72, 0.7), fitting(0.25, top + 0.42, R + 0.72, 0.7));
    }
    g.add(cyl(0.45, 0.16, M.dark, 0, top + 0.9));
    const fingers = [], arrows = [];
    for (let k = 0; k < n; k++) {
      const spoke = new THREE.Group(); spoke.rotation.y = k / n * Math.PI * 2;
      const f = new THREE.Group(), low = -H * 0.22, len = top - low;
      f.add(box(0.42, 0.18, 0.55, M.dark, 0.3, top - 0.09), box(0.2, len, 0.42, M.accent, 0.2, low + len / 2), box(0.1, H * 0.55, 0.42, M.rubber, 0.05, 0.02),
        cyl(0.05, 0.02, M.steel, 0.3, top + 0.01, 0.14), cyl(0.05, 0.02, M.steel, 0.3, top + 0.01, -0.14));
      if (p.grip === "form") f.add(box(0.42, 0.14, 0.42, M.accent, -0.08, -H / 2 + 0.07), box(0.14, H / 2 - H * 0.22, 0.42, M.accent, 0.17, -H * 0.36));
      const a = arrow(0x22d3ee); a.position.set(1.15, 0, 0); a.setDirection(V(-1, 0, 0)); a.setLength(0.8, 0.3, 0.2);
      f.add(a); spoke.add(f); g.add(spoke); fingers.push(f); arrows.push(a);
    }
    g.userData = { top: top + 0.98, set(close) { fingers.forEach((f) => (f.position.x = R + (1 - close) * 0.35)); arrows.forEach((a) => (a.visible = close > 0.98)); } };
    return g;
  }

  const SCENES = {
    cylinder({ p, r }) {
      const root = new THREE.Group(), axis = new THREE.Group();
      const R = clamp(0.16 + Math.sqrt(r.bore) * 0.05, 0.25, 0.85), rodR = Math.max(0.08, R * r.rod / r.bore);
      const S = clamp(p.stroke / 100, 1.2, 4), y = R * 1.25 + 0.35;
      const unit = actuator(R, S + 0.8, rodR, 0.35), u = unit.userData, x0 = -(2 * S + 1.8) / 2;
      unit.rotation.z = -Math.PI / 2; unit.position.set(x0, y, 0);
      axis.add(box(2 * S + 3.6, 0.2, 2.2, M.base, 0.3, 0.1), unit);
      [x0 + u.cap / 2, x0 + u.L - u.cap / 2].forEach((x) => axis.add(box(0.34, y - R * 1.25 - 0.2, R * 2.9, M.dark, x, (y - R * 1.25 + 0.2) / 2)));
      const vb = valve(); vb.position.set(x0 + u.L / 2, 0.2, 1.75); axis.add(vb);
      const port = (x) => V(x, y, R * 1.25 + 0.3 * clamp(R * 1.5, 0.55, 1));
      const hoses = [x0 + u.cap / 2, x0 + u.L - u.cap / 2].map((x, i) => {
        const from = V(x0 + u.L / 2 + (i ? 0.28 : -0.28), 0.5, 2.05);
        const h = hose([from, V((from.x + x) / 2, 0.55, 2.35), V(x, y - 0.1, R * 1.25 + 0.75), port(x)]); axis.add(h); return h;
      });
      const size = clamp(0.35 + Math.cbrt(p.m) * 0.22, 0.45, 1.6), load = box(size, size, size, M.load, 0, y);
      const carriage = box(size * 0.9, 0.12, size, M.dark, 0, y - size / 2 - 0.06);
      const railX = x0 + u.L + 0.3 + (S + size) / 2;
      axis.add(load, carriage, box(S + size + 0.4, 0.14, 0.5, M.steel, railX, y - size / 2 - 0.19), box(0.3, Math.max(0.05, y - size / 2 - 0.46), 0.5, M.dark, railX, (y - size / 2 - 0.06) / 2));
      const push = arrow(0x22d3ee); axis.add(push);
      const th = p.angle * Math.PI / 180;
      axis.rotation.z = th; axis.position.y = Math.abs(Math.sin(th)) * (S + 2);
      root.add(axis);
      return { root, lookY: 1 + axis.position.y * 0.9, steep: p.angle, update(s) {
        const side = s.i < 2 ? 0 : 1, tip = x0 + u.set(s.x, side);
        load.position.x = tip + size / 2; carriage.position.x = load.position.x;
        hoses.forEach((h, i) => h.userData.on(i === side)); vb.userData.on(side);
        setArrow(push, V(load.position.x, y + size / 2 + 0.35, 0), V(side ? -1 : 1, 0, 0), 1.2);
      } };
    },
    vacuum({ p, r }) {
      const root = new THREE.Group(), head = new THREE.Group(), part = new THREE.Group();
      const tiltDeg = p.lcase === "5" ? p.tilt : 0, vertical = p.lcase === "3" || p.lcase === "4", count = Math.min(p.n, 36), cols = Math.ceil(Math.sqrt(count)), rows = Math.ceil(count / cols);
      const pr = clamp(r.d / 160, 0.12, 0.55), gap = pr * 2.6;
      const W = Math.max(1.8, cols * gap + 0.4), D = Math.max(1.4, rows * gap + 0.4), H = 0.45;
      root.add(box(W + 6, 0.2, D + 1, M.base, 0, 0.1));
      part.add(box(W, H, D, M.load));
      head.add(box(W * 0.95, 0.2, D * 0.95, alu, 0, 0.66), cyl(0.18, 1.7, M.steel, 0, 2.1), box(0.8, 0.36, 0.6, alu, 0, 1.1), box(0.62, 0.3, 0.34, M.dark, 0, 1.4), cyl(0.09, 0.22, M.rubber, 0.5, 1.1));
      head.add(fitting(-0.2, 1.1, 0.3, 0.8), hose([V(-0.2, 1.1, 0.55), V(-0.7, 1.5, 0.6), V(-0.5, 2.4, 0.2), V(-0.2, 3, 0)]));
      for (let k = 0; k < count; k++) {
        const x = (k % cols - (cols - 1) / 2) * gap, z = (Math.floor(k / cols) - (rows - 1) / 2) * gap;
        head.add(cyl(pr * 0.3, 0.3, M.steel, x, 0.43, z), hex(pr * 0.45, 0.09, brass, x, 0.32, z));
        // Bellows pad: two convolutions and a lip.
        head.add(mesh(new THREE.CylinderGeometry(pr * 0.5, pr * 0.82, 0.09, 24), M.rubber, x, 0.23, z), mesh(new THREE.CylinderGeometry(pr * 0.82, pr * 0.55, 0.07, 24), M.rubber, x, 0.15, z), mesh(new THREE.CylinderGeometry(pr * 0.55, pr, 0.115, 24), M.rubber, x, 0.0575, z));
        if (p.pad !== "bar") head.add(hose([V(x, 0.58, z), V(x * 0.6, 0.95, z * 0.6), V(0, 0.95, 0)], 0.035));
      }
      // Case III: the pads face sideways and hold an upright plate.
      const tool = new THREE.Group(); tool.add(head, part);
      part.position.y = -H / 2;
      const up = arrow(0x22d3ee), weight = arrow(0xfbbf24);
      root.add(tool, up, weight);
      return { root, lookY: 2, steep: 0, update(s) {
        const a = tiltDeg * Math.PI / 180, clear = vertical ? W / 2 : H * Math.max(0, Math.cos(a)) + W / 2 * Math.abs(Math.sin(a)) + 2.8 * Math.max(0, -Math.cos(a));
        const x = vertical ? -0.5 : -1.8 + s.move * 3.6, y = 0.2 + clear + s.lift * 1.8;
        tool.position.set(x, y, 0); tool.rotation.z = vertical ? -Math.PI / 2 : -a;
        head.position.y = 0;
        if (!s.holding) { head.position.y = Math.min(1, s.u * 4) * 0.8; part.position.y = -H / 2; }
        setArrow(up, V(x, y + (vertical ? W / 2 + 0.3 : 3), 0), V(0, 1, 0), 0.8, s.i === 1);
        setArrow(weight, V(x - (vertical ? 0.6 : 0), y - (vertical ? 0 : 0.1), D / 2 + 0.2), V(0, -1, 0), 0.9, s.holding);
      } };
    },
    gripper({ p, r }) {
      const root = new THREE.Group(), tool = new THREE.Group(), held = new THREE.Group();
      const R = clamp(0.3 + Math.cbrt(p.m) * 0.2, 0.4, 0.95), H = R * 1.45, c0 = 0.5 + H / 2;
      const grip = gripperUnit(p, R, H), top = grip.userData.top;
      const work = cyl(R, H, M.load);
      // inner carries the gripping-axis tilt; held keeps the motion and shake.
      const inner = new THREE.Group(), mark = mesh(new THREE.TorusGeometry(R * 0.6, 0.03, 8, 40), M.dark, 0, H / 2 + 0.01, 0);
      mark.rotation.x = Math.PI / 2; inner.add(grip, work, mark); held.add(inner);
      // Finger axis relative to the direction of the inertia force.
      const alongZ = p.kase === "swing" ? p.dir === "along" : p.kase === "lift" ? false : p.dir !== "along";
      grip.rotation.y = alongZ ? Math.PI / 2 : 0;
      const tl = turning(p) ? 0 : (p.tilt || 0) * Math.PI / 180;
      if (alongZ) inner.rotation.x = -tl; else inner.rotation.z = tl;
      const inertia = arrow(0xfb7185), second = arrow(0xfb7185), weight = arrow(0xfbbf24);
      root.add(inertia, second, weight);
      let place, lookY = 2, dist = 14;
      if (p.kase === "swing") {
        const Rv = clamp(p.R / 100, 0, 2.8), arm = new THREE.Group(), yArm = c0 + top + 0.9;
        held.position.set(Rv, c0, 0); tool.add(held);
        arm.add(box(Rv + 0.7, 0.24, 0.6, alu, Rv / 2, yArm), cyl(0.15, 0.85, M.steel, Rv, yArm - 0.5), cyl(0.72, 0.16, M.steel, 0, yArm + 0.2));
        [0, 1, 2, 3].forEach((k) => arm.add(cyl(0.06, 0.04, M.dark, Math.cos(k * Math.PI / 2 + 0.7) * 0.52, yArm + 0.29, Math.sin(k * Math.PI / 2 + 0.7) * 0.52)));
        tool.add(arm);
        root.add(cyl(Rv + 1.3, 0.5, M.base, 0, 0.25), box(1.6, 0.8, 1.6, alu, 0, yArm + 0.7), fitting(-0.4, yArm + 0.7, 0.8), fitting(0.4, yArm + 0.7, 0.8), box(0.3, yArm + 0.7, 0.3, M.dark, 0, (yArm + 0.7) / 2, -Rv - 1.2), box(0.3, 0.3, Rv + 0.5, M.dark, 0, yArm + 0.7, -(Rv + 1.2) / 2 - 0.3));
        const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.4, Rv) - 0.04, Math.max(0.4, Rv) + 0.04, 64, 1, 0, r.rot.th), new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.51; root.add(ring);
        lookY = 2; dist = 15 + Rv * 1.5;
        place = (s, shake) => {
          const phi = s.q * r.rot.th + shake; tool.rotation.y = phi;
          const radial = V(Math.cos(phi), 0, -Math.sin(phi)), tang = V(-Math.sin(phi), 0, -Math.cos(phi));
          const pos = radial.clone().multiplyScalar(Rv).setY(c0);
          const acc = s.ph === "acc" ? 1 : s.ph === "dec" ? -1 : 0;
          return { pos, force: acc ? tang.multiplyScalar(-acc * s.sign) : null, other: (s.ph === "const" || s.ph === "acc" && s.u > 0.15 || s.ph === "dec") && Rv > 0 ? radial : null };
        };
      } else if (p.kase === "flip") {
        const Rv = clamp(p.R / 100, H / 2 + top - H / 2 + 0.5, 3.2), py = c0 + Rv;
        held.position.set(0, -Rv, 0); tool.position.y = py;
        tool.add(held, box(0.36, Math.max(0.1, Rv - top), 0.36, alu, 0, -(Rv - top) / 2 - 0.0), cyl(0.42, 0.5, M.steel));
        tool.children[2].rotation.x = Math.PI / 2;
        root.add(box(4, 0.5, 2.6, M.base, 0, 0.25), box(1.5, 1.5, 0.8, alu, 0, py, -1.1), fitting(-0.35, py + 0.35, -0.7), fitting(0.35, py + 0.35, -0.7), box(0.9, py - 0.7, 0.5, M.dark, 0, (py - 0.7) / 2, -1.3));
        const shaft = cyl(0.16, 0.9, M.steel, 0, py, -0.55); shaft.rotation.x = Math.PI / 2; root.add(shaft);
        lookY = py * 0.85; dist = 14 + Rv * 1.6;
        place = (s, shake) => {
          const phi = s.q * r.rot.th + shake; tool.rotation.z = phi;
          const radial = V(Math.sin(phi), -Math.cos(phi), 0), tang = V(Math.cos(phi), Math.sin(phi), 0);
          const pos = radial.clone().multiplyScalar(Rv); pos.y += py;
          const acc = s.ph === "acc" ? 1 : s.ph === "dec" ? -1 : 0;
          return { pos, force: acc ? tang.multiplyScalar(-acc * s.sign) : null, other: s.ph !== "stop" ? radial : null };
        };
      } else {
        const lift = p.kase === "lift", both = p.kase === "combined", across = lift ? 0 : 4, rise = lift ? 2 : both ? 1.5 : 0;
        const yRail = c0 + top + rise + 1.5, rod = cyl(0.14, 1, M.steel), carriage = new THREE.Group();
        carriage.add(box(1.1, 0.5, 0.9, M.dark, 0, yRail - 0.05), box(0.6, 0.7, 0.6, alu, 0, yRail - 0.6), fitting(0, yRail - 0.45, 0.3, 0.8), fitting(0, yRail - 0.75, 0.3, 0.8), rod);
        tool.add(held); root.add(tool, carriage);
        root.add(box(across + 3.4, 0.5, 2.6, M.base, 0, 0.25), box(across + 2, 0.3, 0.5, alu, 0, yRail + 0.35, 0), box(across + 2, 0.08, 0.2, M.steel, 0, yRail + 0.16, 0));
        [-1, 1].forEach((k) => root.add(box(0.3, yRail + 0.3, 0.3, M.dark, k * (across / 2 + 1.1), (yRail + 0.3) / 2, -0.55), box(0.3, 0.2, 0.75, M.dark, k * (across / 2 + 1.1), yRail + 0.35, -0.28)));
        lookY = yRail * 0.55; dist = 15;
        place = (s, shake) => {
          const x = -across / 2 + s.q * across + shake, y = c0 + s.q * rise;
          tool.position.set(0, 0, 0); held.position.set(x, y, 0); held.rotation.z = -shake * 0.5; carriage.position.x = x - shake;
          const reach = top * Math.cos(tl) + (R + 0.7) * Math.sin(tl) * 0.5, len = Math.max(0.05, yRail - 0.9 - (y + reach)); rod.scale.y = len; rod.position.y = y + reach + len / 2;
          const acc = s.ph === "acc" ? 1 : s.ph === "dec" ? -1 : 0;
          return { pos: V(x, y, 0), force: acc && !lift ? V(-acc * s.sign, 0, 0) : acc ? V(0, -acc * s.sign, 0) : null, other: acc && both ? V(0, -acc * s.sign, 0) : null };
        };
        return { root, lookY, dist, steep: 0, update };
      }
      root.add(tool);
      return { root, lookY, dist, steep: 0, update };
      function update(s) {
        grip.userData.set(s.close);
        // Damped shake right after the stop (sharper for a sudden stop).
        const amp = clamp(r.ah / 60, 0, p.kase === "estop" ? 0.22 : 0.07);
        const shake = s.settle == null || p.kase === "lift" ? 0 : amp * Math.exp(-s.settle * 5) * Math.sin(s.settle * 32) * (turning(p) ? 0.5 : 1);
        const at = place(s, shake);
        const moving = (s.i === 1 || s.i === 3);
        const out = (dir) => at.pos.clone().add(dir.clone().multiplyScalar(R * 0.9)).add(V(0, 0, R + 0.25));
        setArrow(inertia, at.force ? out(at.force) : at.pos, at.force || V(1, 0, 0), p.kase === "estop" && s.ph === "dec" ? 1.8 : 1.1, moving && !!at.force);
        setArrow(second, at.other ? out(at.other) : at.pos, at.other || V(1, 0, 0), 0.9, moving && !!at.other);
        setArrow(weight, at.pos.clone().add(V(0, -0.1, R + 0.35)), V(0, -1, 0), 0.9, s.close > 0.98);
      }
    },
    clamp({ p, r }) {
      const root = new THREE.Group(), mech = new THREE.Group(), push = p.kase === "push";
      const contact = push ? V(1.2, 1.8, 0) : V(0.7, 2.2, 0), work = new THREE.Group();
      work.add(box(2.4, 0.8, 1.4, M.load, 0, 1.8), mesh(new THREE.TorusGeometry(0.25, 0.03, 8, 32), M.dark, -0.5, 2.21, 0));
      work.children[1].rotation.x = Math.PI / 2;
      root.add(box(8, 0.2, 3.6, M.base, 0.6, 0.1), box(2.7, 1.2, 1.8, M.dark, -0.05, 0.8), work);
      [-1.1, -0.2, 0.7].forEach((x) => root.add(cyl(0.07, 0.03, M.steel, x, 1.41, 0.75)));
      if (push) root.add(box(0.25, 0.9, 1.5, M.steel, -1.33, 1.85), box(0.25, 4, 0.25, M.dark, 3.4, 2.2, -1.25));
      mech.position.copy(contact);
      if (push) { mech.rotation.z = -Math.PI / 2; mech.scale.x = -1; }
      const R = clamp(0.14 + Math.sqrt(r.bore) * 0.045, 0.24, 0.55), rodR = Math.max(0.07, R * r.rod / r.bore);
      const post = (x, y0, y1) => mech.add(box(0.28, y1 - y0, 0.28, M.dark, x, (y0 + y1) / 2, -1.15));
      let unit, move;
      if (p.mech === "direct") {
        unit = actuator(R, 1.8, rodR);
        const u = unit.userData, pad = cyl(0.24, 0.18, M.rubber), rear = 0.18 + u.L + u.protrude + u.S;
        unit.rotation.z = Math.PI; unit.position.y = rear; mech.add(unit, pad);
        const yb = rear - u.L + u.cap / 2;
        mech.add(box(R * 2.9, 0.16, 1.3 + R, alu, 0, yb, -0.6)); post(0, push ? -0.2 : -0.8, yb);
        move = (c) => { const gap = (1 - c) * 0.6; u.set(1 - gap / u.S, c > 0 ? 0 : 1); pad.position.y = 0.09 + gap; };
      } else if (p.mech === "lever") {
        const L2 = clamp(3 * p.L2 / (p.L1 + p.L2), 0.9, 2.1), L1 = 3 - L2, hp = 0.55;
        const lever = new THREE.Group(); lever.position.set(L2, hp, 0);
        const pin = cyl(0.14, 0.7, M.steel); pin.rotation.x = Math.PI / 2; lever.add(pin);
        lever.add(box(3.35, 0.22, 0.45, alu, (L1 - L2) / 2, 0), cyl(0.09, hp - 0.14, M.steel, -L2, -(hp - 0.14) / 2), cyl(0.2, 0.14, M.rubber, -L2, -hp + 0.07), hex(0.17, 0.12, M.dark, -L2, 0.17));
        const end = cyl(0.1, 0.55, M.dark, L1, 0); end.rotation.x = Math.PI / 2; lever.add(end);
        unit = actuator(R, 1.2, rodR, 0.2);
        const u = unit.userData, rear = hp - 0.1 - u.L - u.protrude - u.S;
        unit.position.set(L2 + L1, rear, 0); mech.add(lever, unit, box(R * 2.9, 0.16, R * 2.9, M.dark, L2 + L1, rear - 0.12));
        mech.add(box(0.34, hp + 0.8, 0.2, M.dark, L2, (hp - 0.8) / 2, -0.34), box(0.34, hp + 0.8, 0.2, M.dark, L2, (hp - 0.8) / 2, 0.34));
        const open = Math.asin(Math.min(0.6, 0.6 / L2, u.S / L1));
        move = (c) => { const th = -(1 - c) * open; lever.rotation.z = th; u.set((hp + L1 * Math.sin(th) - 0.1 - rear - u.L - u.protrude) / u.S, c > 0 ? 0 : 1); };
      } else {
        const Lk = 0.8, closed = p.alpha * Math.PI / 180, opened = Math.max(0.87, closed + 0.4), yA = 0.75 + 2 * Lk * Math.cos(closed);
        const link = () => { const g = new THREE.Group(); [-0.16, 0.16].forEach((z) => g.add(box(0.16, Lk + 0.16, 0.08, alu, 0, -Lk / 2, z))); mech.add(g); return g; };
        const upper = link(), lower = link(), pin = () => { const o = cyl(0.11, 0.5, M.steel); o.rotation.x = Math.PI / 2; mech.add(o); return o; };
        const A = pin(), K = pin(), B = pin(); A.position.set(0, yA, 0);
        const plunger = new THREE.Group(); plunger.add(cyl(0.12, 0.68, M.steel, 0, 0.4), cyl(0.22, 0.14, M.rubber, 0, 0.07)); mech.add(plunger);
        mech.add(box(0.5, 0.3, 0.5, M.glass, 0, 0.45), box(0.3, 0.18, 1.1, M.dark, 0, 0.45, -0.7), box(0.3, 0.2, 1.15, M.dark, 0, yA + 0.2, -0.6), box(0.3, 0.3, 0.2, M.dark, 0, yA + 0.05, -0.28)); post(0, push ? 0 : -0.8, yA + 0.3);
        unit = actuator(R * 0.85, 1.8, rodR);
        const u = unit.userData, P = V(3.4, yA - Lk * Math.cos((closed + opened) / 2), 0);
        unit.position.copy(P); mech.add(unit, box(0.3, 0.3, R * 2.6, M.dark, P.x + 0.1, P.y, 0)); post(P.x + 0.1, push ? 0 : -1.4, P.y);
        move = (c) => {
          const phi = opened + (closed - opened) * c, knee = V(Lk * Math.sin(phi), yA - Lk * Math.cos(phi), 0), yB = yA - 2 * Lk * Math.cos(phi);
          upper.position.set(0, yA, 0); upper.rotation.z = phi; lower.position.copy(knee); lower.rotation.z = -phi;
          K.position.copy(knee); B.position.set(0, yB, 0); plunger.position.y = yB - 0.75;
          const d = knee.clone().sub(P); unit.rotation.z = Math.atan2(-d.x, d.y); u.set((d.length() - u.L - u.protrude) / u.S, c > 0 ? 0 : 1);
        };
      }
      root.add(mech);
      const vb = valve(); vb.position.set(-2.6, 0.2, 1.2); root.add(vb);
      // Hoses run from the valve to the cylinder ports (measured in the clamped pose).
      move(1); root.updateMatrixWorld(true);
      const hoses = unit.userData.ports.map((f, i) => {
        const end = f.localToWorld(V(0, 0, 0.32)), from = V(i ? -2.32 : -2.88, 0.5, 1.45);
        const h = hose([from, V(from.x + 0.3, 0.45 + i * 0.12, 2.2), V((from.x + end.x) / 2, 0.55 + i * 0.12, 2.3), V(end.x, Math.max(0.7, end.y - 0.7), end.z + 0.9), end]);
        root.add(h); return h;
      });
      const cutter = new THREE.Group();
      if (p.kase === "slide") {
        cutter.add(cyl(0.18, 0.55, M.steel, 0, 0.3), cyl(0.3, 0.6, M.dark, 0, 0.85));
        [0, 1, 2, 3].forEach((k) => cutter.add(box(0.07, 0.3, 0.07, brass, Math.cos(k * Math.PI / 2) * 0.17, 0.1, Math.sin(k * Math.PI / 2) * 0.17)));
        root.add(cutter);
      }
      const force = arrow(0xfb7185), press = arrow(0x22d3ee); root.add(force, press);
      // Tilted fixture: rotate the whole set and keep it above the floor.
      const tl = (p.tilt || 0) * Math.PI / 180, outer = new THREE.Group(), lift = Math.sin(tl) * 3.6;
      root.rotation.z = tl; root.position.y = lift; outer.add(root);
      return { root: outer, lookY: (push ? 2 : 1.9) + lift * 0.6, dist: (p.mech === "direct" ? 14 : 15) + Math.sin(tl) * 5, steep: 0, update(s) {
        move(s.c);
        work.position.x = push ? clamp((1 - s.c) * 0.6, 0, 0.35) : 0;
        const on = s.i < 2 ? 0 : 1; hoses.forEach((h, i) => h.userData.on(i === on)); vb.userData.on(on);
        const working = s.i === 1;
        cutter.position.set(-1 + (working ? smooth(s.u) * 1 : 0), working ? 2.25 : 3.3, 0); if (working) cutter.rotation.y = s.u * 60;
        if (p.kase === "slide") setArrow(force, V(cutter.position.x + 0.2, 2.65, 0.8), V(1, 0, 0), 1.1, working);
        else if (p.kase === "lift") setArrow(force, V(-0.5, 2.25, 0.75), V(0, 1, 0), 1.3, working);
        else setArrow(force, V(-0.9, 2.65, 0.75), V(1, 0, 0), 1.1, working);
        setArrow(press, contact.clone().add(push ? V(1.1, 0, 0.8) : V(0, 1.1, 0.8)), push ? V(-1, 0, 0) : V(0, -1, 0), 0.9, s.c > 0.98);
      } };
    },
    rotary({ p, r }) {
      const root = new THREE.Group(), pivot = new THREE.Group(), arm = new THREE.Group();
      const reach = clamp(p.r / 80, 0, 3), mass = clamp(0.25 + Math.cbrt(p.m) * 0.2, 0.35, 1.3);
      let load;
      if (p.shape === "disc") load = cyl(clamp(p.D / 160, 0.4, 2.2), 0.25, M.load, 0, 0.3);
      else if (p.shape === "plate") load = box(clamp(p.a / 80, 0.5, 4), 0.25, clamp(p.b / 80, 0.3, 3), M.load, 0, 0.3);
      else load = mesh(new THREE.SphereGeometry(mass * 0.75, 32, 24), M.load, 0, 0.3, 0);
      load.position.x = reach;
      // Rotary table with bolt holes and dowel.
      arm.add(load, cyl(0.85, 0.2, M.steel), cyl(0.28, 0.24, M.dark));
      for (let k = 0; k < 6; k++) arm.add(cyl(0.07, 0.04, M.dark, Math.cos(k * Math.PI / 3 + 0.5) * 0.62, 0.11, Math.sin(k * Math.PI / 3 + 0.5) * 0.62));
      if (reach > 0.1) arm.add(box(reach, 0.14, 0.34, alu, reach / 2, 0.12));
      pivot.add(arm);
      // Square body with stopper / shock-absorber bolts, rack covers and ports.
      const body = new THREE.Group();
      body.add(box(2, 0.8, 1.9, alu, 0, -0.55), box(2.5, 0.55, 0.6, M.dark, 0, -0.6, -0.55), box(2.5, 0.55, 0.6, M.dark, 0, -0.6, 0.45), cyl(0.95, 0.1, M.dark, 0, -0.1));
      [-1, 1].forEach((k) => {
        const bolt = cyl(0.09, 0.7, M.steel, k * 1.25, -0.3, 0.9), nut = hex(0.17, 0.12, M.dark, k * 1.02, -0.3, 0.9); bolt.rotation.z = nut.rotation.z = Math.PI / 2;
        body.add(bolt, nut, box(0.3, 0.4, 0.34, alu, k * 0.85, -0.4, 0.9), fitting(k * 0.55, -0.6, 0.95, 0.9));
      });
      pivot.add(body);
      const horizontal = p.axis === "horizontal", size = Math.max(3.4, reach + 1.6);
      if (horizontal) { pivot.rotation.x = Math.PI / 2; pivot.position.y = size; root.add(box(0.8, size, 0.4, M.base, 0, size / 2, -1.2), box(2, 0.2, 1.6, M.base, 0, 0.1, -1.2)); }
      else { pivot.position.y = 1.55; root.add(box(2.8, 0.6, 2.6, M.base, 0, 0.3)); }
      root.add(pivot);
      const vb = valve(); vb.position.set(-2.6, 0, 1.6); root.add(vb);
      const port = (k) => horizontal ? V(k * 0.55, size - 1.3, -0.6) : V(k * 0.55, 0.95, 1.3);
      const hoses = [-1, 1].map((k) => { const h = hose([V(-2.6 + k * 0.28, 0.3, 1.9), V(-1.6, 0.4 + (k + 1) * 0.15, 2.4), V(k * 0.7 - 0.2, 0.8, 2), port(k)]); root.add(h); return h; });
      const sweep = new THREE.Mesh(new THREE.RingGeometry(Math.max(1.05, reach) - 0.05, Math.max(1.05, reach) + 0.05, 64, 1, 0, r.th), new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide }));
      if (horizontal) sweep.position.set(0, size, 0.02); else { sweep.rotation.x = -Math.PI / 2; sweep.position.y = 1.54; }
      root.add(sweep);
      return { root, lookY: horizontal ? size : 1.3, steep: 0, update(s) {
        arm.rotation.y = (horizontal ? -1 : 1) * s.q * r.th;
        const on = s.i < 2 ? 0 : 1; hoses.forEach((h, i) => h.userData.on(i === on)); vb.userData.on(on);
      } };
    }
  };

  let rig = null, framed = null, home = camera.position.clone(), goal = null, stamp = 0;
  function build() {
    const data = window.h871PN;
    if (rig) { scene.remove(rig.root); rig.root.traverse((o) => o.geometry && o.geometry.dispose()); }
    rig = SCENES[data.tool](data);
    scene.add(rig.root);
    controls.target.set(0, rig.lookY, 0);
    const key = [data.tool, rig.steep, data.p.axis, data.p.kase, data.p.mech, rig.dist].join("|");
    if (framed !== key) {
      framed = key;
      const side = rig.steep > 30 ? -1 : 1;
      home = new THREE.Vector3(side * 6, rig.lookY + 4.2, rig.dist || (data.tool === "cylinder" && Math.abs(rig.steep) > 30 ? 19 : 13));
      camera.position.copy(home); goal = null;
    }
  }
  const reset = () => { goal = null; camera.position.copy(home); controls.update(); };
  document.getElementById("bs-view-reset").addEventListener("click", reset);
  renderer.domElement.addEventListener("dblclick", reset);
  renderer.domElement.addEventListener("webglcontextlost", (e) => e.preventDefault());
  // Eased wheel zoom; OrbitControls keeps rotate and pinch.
  host.addEventListener("wheel", (e) => {
    e.preventDefault(); e.stopPropagation();
    const delta = clamp(e.deltaY * (e.deltaMode === 1 ? 30 : e.ctrlKey ? 10 : 1), -240, 240);
    goal = clamp((goal ?? camera.position.distanceTo(controls.target)) * Math.exp(delta * 0.0012), controls.minDistance, controls.maxDistance);
  }, { capture: true, passive: false });
  renderer.domElement.addEventListener("pointerdown", () => (goal = null));
  const resize = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); renderer.domElement.style.width = w + "px"; renderer.domElement.style.height = h + "px"; camera.aspect = w / h; camera.fov = w / h < 1.2 ? 52 : 36; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(host); addEventListener("resize", resize); resize();

  return { build, draw(state) {
    rig.update(state);
    const now = performance.now(), dt = Math.min(0.05, (now - stamp) / 1000); stamp = now;
    if (goal != null) {
      const offset = camera.position.clone().sub(controls.target), d = offset.length();
      camera.position.copy(controls.target).add(offset.setLength(d + (goal - d) * (1 - Math.exp(-dt * 10))));
      if (Math.abs(goal - d) < 0.01) goal = null;
    }
    controls.update(); renderer.render(scene, camera);
  } };
}

window.addEventListener("h871:pneumatic", () => { if (view) view.build(); });
function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = last == null ? 0 : Math.min(0.1, (nowMs - last) / 1000); last = nowMs;
  const data = window.h871PN;
  if (!data) return;
  if (playing) time += dt * Number(document.getElementById("bs-rate").value);
  const t = ((time % data.r.cycle) + data.r.cycle) % data.r.cycle;
  if (playing) slider.value = Math.round(t / data.r.cycle * 1000);
  const state = timeline(data, t);
  hud.textContent = state.text;
  if (view) view.draw(state);
}
requestAnimationFrame(frame);
init3d().then((v) => { view = v; if (window.h871PN) v.build(); }).catch((error) => {
  console.error(error);
  const msg = document.createElement("div"); msg.className = "bs-fallback";
  msg.textContent = "Không tải được mô hình 3D (cần WebGL và kết nối tới cdn.jsdelivr.net). Bảng tính vẫn hoạt động bình thường.";
  host.replaceChildren(msg);
});

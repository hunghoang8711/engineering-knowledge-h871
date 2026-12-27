/* Detailed 3D parts for the stacked mechanism view, in the style of the pneumatic and motor illustrations.
 * makeParts(THREE) returns materials and builders; every builder returns a THREE.Object3D centred on its own origin. */
export function makeParts(THREE) {
  const mat = (color, metal = 0.35, rough = 0.45, opacity = 1) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
  const M = { base: mat(0x475569), steel: mat(0xd7dee8, 0.8, 0.28), thread: mat(0x8d9bae, 0.8, 0.3), dark: mat(0x334155), motor: mat(0x1f2937), x: mat(0x0891b2), y: mat(0x0f9d78), z: mat(0x7c6cf0),
    alu: mat(0xaeb9c7, 0.6, 0.4), brass: mat(0xb8a06a, 0.7, 0.35), blue: mat(0x2563eb, 0.2, 0.4), rubber: mat(0x111827, 0.1, 0.9), hose: mat(0x1d4ed8, 0.1, 0.5), glass: mat(0x7dd3fc, 0.2, 0.2, 0.3),
    work: mat(0xd99a2b, 0.1, 0.7), chain: mat(0x17202e, 0.1, 0.75), chainPin: mat(0x64748b, 0.3, 0.6), led: mat(0x4ade80, 0.1, 0.5) };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const mesh = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); return o; };
  const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const cyl = (r, h, m, x, y, z, seg = 28) => mesh(new THREE.CylinderGeometry(r, r, h, seg), m, x, y, z);
  const cylX = (r, h, m, x, y, z) => { const o = cyl(r, h, m, x, y, z); o.rotation.z = Math.PI / 2; return o; };
  const cylZ = (r, h, m, x, y, z) => { const o = cyl(r, h, m, x, y, z); o.rotation.x = Math.PI / 2; return o; };
  const hex = (r, h, m, x, y, z) => cyl(r, h, m, x, y, z, 6);
  const group = (...items) => { const g = new THREE.Group(); if (items.length) g.add(...items); return g; };
  // Push-in fitting pointing along +Z.
  function fitting(x, y, z, size = 1) {
    const g = group(cylZ(0.13, 0.1, M.brass, 0, 0, 0.05), cylZ(0.09, 0.18, M.alu, 0, 0, 0.17), cylZ(0.11, 0.07, M.blue, 0, 0, 0.29));
    g.position.set(x, y, z); g.scale.setScalar(size); return g;
  }
  const hose = (points, r = 0.04) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 32, r, 8, false), M.hose);
  const bolts = (pts, r = 0.05) => group(...pts.map(([x, y, z]) => hex(r, 0.05, M.dark, x, y, z)));

  // ---- joint 1 ----
  // Parallel / multi-finger gripper. Origin = workpiece centre; fingers close along local X.
  function gripper(n, W, H) {
    const R = W / 2, top = H / 2 + 0.28, g = group();
    n = Math.round(Math.max(2, Math.min(6, n)));
    if (n === 2) {
      g.add(box(W + 1.1, 0.52, 0.9, M.alu, 0, top + 0.36), box(W + 1.15, 0.12, 0.42, M.steel, 0, top + 0.05), box(W + 0.8, 0.14, 0.92, M.dark, 0, top + 0.52),
        box(0.45, 0.09, 0.05, M.rubber, 0, top + 0.2, 0.46), cyl(0.05, 0.03, M.led, 0.3, top + 0.2, 0.47));
      [-0.3, 0.3].forEach((x) => g.add(fitting(x, top + 0.34, 0.45, 0.7)));
    } else {
      g.add(cyl(R + 0.55, 0.52, M.alu, 0, top + 0.36), cyl(R + 0.35, 0.1, M.dark, 0, top + 0.67), fitting(-0.22, top + 0.36, R + 0.52, 0.7), fitting(0.22, top + 0.36, R + 0.52, 0.7));
    }
    const fingers = [];
    for (let k = 0; k < n; k++) {
      const spoke = group(), f = group(), low = -H * 0.25, len = top - low;
      spoke.rotation.y = k / n * Math.PI * 2;
      f.add(box(0.36, 0.16, 0.48, M.dark, 0.26, top - 0.08), box(0.17, len, 0.36, M.x, 0.18, low + len / 2), box(0.09, H * 0.5, 0.36, M.rubber, 0.045, 0), bolts([[0.26, top + 0.02, 0.13], [0.26, top + 0.02, -0.13]], 0.04));
      spoke.add(f); g.add(spoke); fingers.push(f);
    }
    g.add(cyl(0.34, 0.14, M.dark, 0, top + 0.76));
    g.userData = { top: top + 0.83, set(close) { fingers.forEach((f) => (f.position.x = R + (1 - close) * 0.3)); } };
    return g;
  }
  // Fixed jaw plus a tie-rod cylinder pushing the moving jaw along local X.
  function clampUnit(W, H) {
    const top = H / 2 + 0.28, x = W / 2, g = group(), len = 1.1, r = 0.22, rear = -x - 0.35 - len;
    g.add(box(W + len + 0.9, 0.16, 0.9, M.alu, -(len + 0.2) / 2, top + 0.12), box(0.18, H * 0.9 + 0.3, 0.8, M.steel, x + 0.1, (top - H * 0.4) / 2), box(0.04, H * 0.6, 0.6, M.rubber, x + 0.02, 0));
    g.add(cylX(r, len, M.glass, rear + len / 2, 0), box(0.16, r * 2.5, r * 2.5, M.alu, rear + 0.08, 0), box(0.16, r * 2.5, r * 2.5, M.alu, rear + len - 0.08, 0), box(0.14, top - r, 0.5, M.dark, rear + 0.2, (top + r) / 2));
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([i, k]) => g.add(cylX(0.022, len, M.steel, rear + len / 2, i * r, k * r)));
    g.add(fitting(rear + 0.08, 0, r * 1.25, 0.6), fitting(rear + len - 0.08, 0, r * 1.25, 0.6));
    const rod = cylX(0.07, 1, M.steel, 0, 0), pad = group(box(0.14, H * 0.75, 0.6, M.steel, -0.07, 0), box(0.04, H * 0.6, 0.55, M.rubber, 0.02, 0));
    g.add(rod, pad);
    g.userData = { top: top + 0.2, set(close) { const at = -x - 0.02 - (1 - close) * 0.25; pad.position.x = at; const a = rear + len, b = at - 0.14; rod.scale.y = Math.max(0.02, b - a); rod.position.x = (a + b) / 2; } };
    return g;
  }
  // Vacuum head with bellows pads. Origin = workpiece centre.
  function vacuumHead(n, W, H, D) {
    const g = group(), count = Math.max(1, Math.min(16, Math.round(n))), cols = Math.ceil(Math.sqrt(count)), rows = Math.ceil(count / cols);
    const pr = Math.min(0.24, W / (cols * 2.6), D / (rows * 2.4)), y = H / 2;
    g.add(box(Math.max(0.9, W * 0.95), 0.14, D * 0.95, M.alu, 0, y + 0.52), box(0.55, 0.26, 0.4, M.dark, 0, y + 0.72), box(0.3, 0.16, 0.3, M.alu, 0, y + 0.92), fitting(0.12, y + 0.72, 0.2, 0.7));
    for (let k = 0; k < count; k++) {
      const x = ((k % cols) - (cols - 1) / 2) * (W / cols), z = (Math.floor(k / cols) - (rows - 1) / 2) * (D / rows);
      g.add(cyl(pr * 0.3, 0.24, M.steel, x, y + 0.34, z), hex(pr * 0.5, 0.07, M.brass, x, y + 0.24, z),
        mesh(new THREE.CylinderGeometry(pr * 0.5, pr * 0.85, 0.08, 20), M.rubber, x, y + 0.17, z), mesh(new THREE.CylinderGeometry(pr * 0.85, pr * 0.55, 0.06, 20), M.rubber, x, y + 0.1, z),
        mesh(new THREE.CylinderGeometry(pr * 0.55, pr, 0.07, 20), M.rubber, x, y + 0.035, z), hose([V(x, y + 0.47, z), V(x * 0.6, y + 0.82, z * 0.6 + 0.25), V(0.12, y + 0.72, 0.45)], 0.028));
    }
    g.userData = { top: y + 1, set() {} };
    return g;
  }

  // ---- rotary joint ----
  // Rotary actuator or servo with reducer. The output axis is local +Z; flange is returned in userData.
  function rotaryUnit(type) {
    const g = group(), flange = group(cylZ(0.46, 0.14, M.alu, 0, 0, 0), bolts([], 0.04));
    [0, 1, 2, 3, 4, 5].forEach((k) => flange.add(cylZ(0.045, 0.05, M.dark, Math.cos(k * Math.PI / 3) * 0.33, Math.sin(k * Math.PI / 3) * 0.33, 0.09)));
    flange.add(box(0.12, 0.34, 0.04, M.y, 0, 0.26, 0.08));
    flange.position.z = 0.34;
    if (type === "pneumatic") {
      g.add(box(1.15, 1.05, 0.46, M.alu), cylZ(0.5, 0.08, M.dark, 0, 0, 0.24), box(1.5, 0.36, 0.38, M.alu, 0, -0.4, 0), box(0.14, 0.4, 0.42, M.dark, -0.8, -0.4, 0), box(0.14, 0.4, 0.42, M.dark, 0.8, -0.4, 0),
        fitting(-0.45, -0.4, 0.2, 0.7), fitting(0.45, -0.4, 0.2, 0.7), bolts([], 0.04));
      [-0.42, 0.42].forEach((x) => g.add(cyl(0.07, 0.4, M.steel, x, 0.68, 0), hex(0.11, 0.1, M.dark, x, 0.55, 0), cyl(0.09, 0.06, M.rubber, x, 0.9, 0)));
    } else {
      g.add(box(0.95, 0.95, 0.46, M.alu), cylZ(0.48, 0.1, M.dark, 0, 0, 0.23), box(0.72, 0.72, 0.62, M.motor, 0, 0, -0.55), box(0.76, 0.76, 0.08, M.x, 0, 0, -0.27), box(0.5, 0.5, 0.22, M.dark, 0, 0, -0.96), cyl(0.06, 0.2, M.rubber, 0.2, 0.44, -0.62));
    }
    g.add(flange); g.userData = { flange };
    return g;
  }

  // ---- linear joints ----
  // Servo motor, shaft toward +X, origin at the flange face.
  const servo = (s = 0.62) => group(box(s * 1.45, s, s, M.motor, -s * 0.78, 0), box(0.09, s * 1.05, s * 1.05, M.x, -0.05, 0), box(s * 0.45, s * 0.86, s * 0.86, M.dark, -s * 1.72, 0), cylX(s * 0.13, 0.25, M.steel, 0.1, 0), cyl(0.07, 0.22, M.rubber, -s * 0.5, s * 0.6, 0));
  const carriageBlocks = (color) => {
    const g = group(box(1.45, 0.2, 1.35, color, 0, -0.24));
    [-0.42, 0.42].forEach((z) => [-0.45, 0.45].forEach((x) => g.add(box(0.4, 0.22, 0.3, M.dark, x, -0.02, z), box(0.05, 0.22, 0.31, M.y, x - 0.22, -0.02, z), box(0.05, 0.22, 0.31, M.y, x + 0.22, -0.02, z))));
    g.add(bolts([[-0.55, -0.35, -0.55], [0.55, -0.35, -0.55], [-0.55, -0.35, 0.55], [0.55, -0.35, 0.55]], 0.06));
    return g;
  };
  /* Linear axis along local X: rails at y = 0, carriage hangs under them. T = displayed travel.
   * userData.move(x) with x in [-T/2, T/2]; carriage is the group to hang the next joint on. */
  function linearAxis(type, T, color) {
    const g = group(), L = T + 1.7, carriage = group();
    g.add(box(L, 0.14, 1.3, M.alu, 0, 0.2));
    [-0.42, 0.42].forEach((z) => {
      g.add(box(L, 0.1, 0.16, M.steel, 0, 0.04, z), box(L, 0.035, 0.2, M.thread, 0, 0.1, z));
      for (let x = -L / 2 + 0.25; x < L / 2; x += 0.55) g.add(cyl(0.035, 0.02, M.dark, x, -0.015, z, 10));
    });
    carriage.add(carriageBlocks(color));
    let spin = null, run = null;
    if (type === "screw") {
      const r = 0.1, pitch = 0.16, turns = (L - 0.3) / pitch, pts = [];
      for (let k = 0; k <= turns * 14; k++) { const a = k / 14 * Math.PI * 2; pts.push(V(-(L - 0.3) / 2 + k / 14 * pitch, Math.cos(a) * r, Math.sin(a) * r)); }
      spin = group(cylX(r * 0.85, L - 0.3, M.steel), mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length, r * 0.22, 5), M.thread), cylX(r * 1.7, 0.3, M.x, -L / 2 + 0.02), box(0.1, 0.07, 0.07, M.led, -L / 2 + 0.02, r * 1.75));
      spin.position.y = -0.02; g.add(spin);
      [-1, 1].forEach((s) => g.add(box(0.22, 0.42, 0.5, M.dark, s * (L / 2 - 0.2), -0.02), cylX(r * 1.4, 0.24, M.alu, s * (L / 2 - 0.2), -0.02)));
      const m = servo(); m.position.set(-L / 2 - 0.2, -0.02, 0); g.add(m);
      carriage.add(box(0.55, 0.34, 0.42, M.alu, 0, -0.08), cylX(0.17, 0.6, M.steel, 0, -0.02));
    } else if (type === "belt") {
      const r = 0.2, n = Math.round(L / 0.11), teeth = [];
      [-1, 1].forEach((s) => g.add(cylZ(r, 0.34, M.steel, s * (L / 2 - 0.1), -0.02), cylZ(0.06, 0.6, M.dark, s * (L / 2 - 0.1), -0.02), box(0.34, 0.14, 0.62, M.dark, s * (L / 2 - 0.1), 0.2)));
      g.add(box(L - 0.2, 0.045, 0.24, M.rubber, 0, r - 0.02), box(L - 0.2, 0.045, 0.24, M.rubber, 0, -r - 0.02));
      for (let k = 0; k < n; k++) { const o = box(0.05, 0.05, 0.24, M.chainPin); teeth.push(o); g.add(o); }
      run = (x) => teeth.forEach((o, k) => { const at = (((k * (L - 0.2) / n + x) % (L - 0.2)) + (L - 0.2)) % (L - 0.2); o.position.set(-(L - 0.2) / 2 + at, -r - 0.06, 0); });
      const m = servo(0.55); m.rotation.y = -Math.PI / 2; m.position.set(-L / 2 + 0.1, -0.02, -0.38); g.add(m);
      carriage.add(box(0.5, 0.16, 0.34, M.alu, 0, -0.18));
    } else {
      const r = 0.17, body = group(cylX(r, T + 0.55, M.glass, 0, 0));
      body.add(box(0.2, r * 2.5, r * 2.5, M.alu, -(T + 0.55) / 2, 0), box(0.2, r * 2.5, r * 2.5, M.alu, (T + 0.55) / 2, 0));
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([i, k]) => body.add(cylX(0.022, T + 0.6, M.steel, 0, i * r, k * r)));
      body.add(fitting(-(T + 0.55) / 2, 0, r * 1.25, 0.6), fitting((T + 0.55) / 2, 0, r * 1.25, 0.6), cyl(0.03, 0.05, M.led, -T / 2, r + 0.03, r, 10), cyl(0.03, 0.05, M.led, T / 2, r + 0.03, r, 10));
      body.position.y = -0.02; g.add(body);
      carriage.add(cylX(r * 0.96, 0.3, M.x, 0, -0.02), box(0.3, 0.36, 0.1, M.alu, 0, -0.1, r + 0.04));
    }
    g.add(carriage);
    g.userData = { length: L, carriage, move(x) { carriage.position.x = x; if (spin) spin.rotation.x = x * 9; if (run) run(x); } };
    return g;
  }
  /* Plastic cable chain in the XY plane: fixed end at (0, 0), moving end at (x, +2R or -2R), bend toward +X.
   * The length is such that the bend never crosses either end for x in [-T/2, T/2]. */
  function cableChain(T, R, width, down = false) {
    const length = T / 2 + Math.PI * R + 0.5, pitch = 0.17, n = Math.round(length / pitch), sign = down ? -1 : 1;
    const g = group(), links = [];
    for (let k = 0; k < n; k++) {
      const o = group(box(pitch * 0.82, 0.035, width, M.chain, 0, 0.075), box(pitch * 0.82, 0.035, width, M.chain, 0, -0.075),
        box(pitch * 0.95, 0.19, 0.045, M.chain, 0, 0, width / 2), box(pitch * 0.95, 0.19, 0.045, M.chain, 0, 0, -width / 2), cylZ(0.035, width + 0.08, M.chainPin, -pitch * 0.4, 0));
      links.push(o); g.add(o);
    }
    g.add(box(0.3, 0.12, width + 0.1, M.alu, -0.15, -0.1 * sign));
    const end = box(0.26, 0.12, width + 0.1, M.alu); g.add(end);
    g.userData = { move(x) {
      const bend = (length - Math.PI * R + x) / 2;
      links.forEach((o, k) => {
        let s = (k + 0.5) * length / n, px, py, a;
        if (s < bend) { px = s; py = 0; a = 0; }
        else if (s < bend + Math.PI * R) { const q = (s - bend) / R; px = bend + R * Math.sin(q); py = R - R * Math.cos(q); a = q; }
        else { px = bend - (s - bend - Math.PI * R); py = 2 * R; a = Math.PI; }
        o.position.set(px, py * sign, 0); o.rotation.z = a * sign;
      });
      end.position.set(x - 0.13, (2 * R + 0.11) * sign, 0);
    } };
    return g;
  }
  return { M, V, box, cyl, cylX, cylZ, group, fitting, hose, bolts, gripper, clampUnit, vacuumHead, rotaryUnit, linearAxis, cableChain, servo };
}

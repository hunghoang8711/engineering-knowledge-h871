/* 3D illustrations: belt conveyor, rotary timing belt drive, linear belt axis. The player clock runs even without WebGL. */
const host = document.getElementById("bs-3d"), hud = document.getElementById("bs-hud");
const slider = document.getElementById("bs-time"), playBtn = document.getElementById("bs-play");
const D = window.H871Drive;
let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches, time = 0, last = null, view = null;
const label = () => (playBtn.textContent = playing ? "Pause (tạm dừng)" : "Play (chạy)");
label();
playBtn.addEventListener("click", () => { playing = !playing; label(); });
slider.addEventListener("input", () => { playing = false; label(); if (window.h871CALC) time = slider.value / 1000 * window.h871CALC.r.cycle; });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fx = (v, d = 0) => v.toFixed(d);

function hudText({ tool }, s) {
  const q = s.phase;
  if (tool === "conveyor") return `${q.name}\nv = ${fx(s.v * 60, 1)} m/min\nF = ${fx(q.F)} N\nT motor = ${fx(q.T, 2)} N·m`;
  if (tool === "rotary") return `${q.name}\nn2 = ${fx(s.v * 30 / Math.PI)} rpm\nF đai = ${fx(q.F)} N\nT motor = ${fx(q.T, 2)} N·m`;
  return `${q.name}\nx = ${fx(s.x * 1000)} mm\nv = ${fx(s.v * 1000)} mm/s\nF đai = ${fx(q.F)} N\nT motor = ${fx(q.T, 2)} N·m`;
}

async function init3d() {
  const THREE = await import("three");
  const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.1, 300);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.minDistance = 6; controls.maxDistance = 40; controls.enablePan = false; controls.maxPolarAngle = Math.PI * 0.62;
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(5, 10, 7); scene.add(sun);
  scene.add(new THREE.GridHelper(40, 40, 0x2b4263, 0x1a2a42));
  const mat = (color, metal = 0.35, rough = 0.45, opacity = 1) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
  const M = { base: mat(0x475569), steel: mat(0xd7dee8, 0.8, 0.28), dark: mat(0x334155), accent: mat(0x0891b2), load: mat(0xd99a2b, 0.1, 0.7), belt: mat(0x1f2937, 0.1, 0.85), tooth: mat(0x64748b, 0.2, 0.7), mark: mat(0xfbbf24, 0.2, 0.5) };
  const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
  const cylZ = (r, h, m, x = 0, y = 0, z = 0, seg = 40) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); return o; };
  // Pulley rotating about z, with a visible spoke so the rotation reads.
  function pulley(r, w, teeth) {
    const g = new THREE.Group();
    g.add(cylZ(r, w, M.steel, 0, 0, 0, teeth ? Math.min(teeth, 72) : 40), cylZ(r * 0.22, w + 0.5, M.dark));
    g.add(box(r * 1.5, r * 0.16, 0.06, M.accent, 0, 0, w / 2 + 0.03));
    return g;
  }
  // Closed belt path around pulleys at x=0 (radius r1) and x=C (radius r2); at(s) returns point and tangent angle.
  function beltPath(r1, r2, C) {
    const phi = Math.asin(clamp((r2 - r1) / C, -0.99, 0.99));
    const top = Math.PI / 2 + phi, straight = Math.sqrt(Math.max(0.01, C * C - (r2 - r1) ** 2));
    const P = (cx, r, a) => [cx + r * Math.cos(a), r * Math.sin(a)];
    const a2 = r2 * (2 * top), a1 = r1 * (2 * Math.PI - 2 * top), total = 2 * straight + a1 + a2;
    const t1 = P(0, r1, top), t2 = P(C, r2, top), b2 = P(C, r2, -top), b1 = P(0, r1, -top);
    return { total, at(s) {
      s = ((s % total) + total) % total;
      const lerp = (A, B, u) => ({ x: A[0] + (B[0] - A[0]) * u, y: A[1] + (B[1] - A[1]) * u, a: Math.atan2(B[1] - A[1], B[0] - A[0]) });
      if (s < straight) return lerp(t1, t2, s / straight);
      s -= straight;
      if (s < a2) { const a = top - s / r2, p = P(C, r2, a); return { x: p[0], y: p[1], a: a - Math.PI / 2 }; }
      s -= a2;
      if (s < straight) return lerp(b2, b1, s / straight);
      s -= straight; const a = -top - s / r1, p = P(0, r1, a); return { x: p[0], y: p[1], a: a - Math.PI / 2 };
    } };
  }
  function beltMesh(path, width, toothed) {
    const g = new THREE.Group();
    const n = clamp(Math.round(path.total / 0.12), 40, 520), seg = path.total / n;
    const geo = new THREE.BoxGeometry(seg * 1.06, 0.07, width), tooth = new THREE.BoxGeometry(seg * 0.45, 0.1, width);
    const items = [];
    for (let k = 0; k < n; k++) {
      const mark = k % Math.max(6, Math.round(n / 24)) === 0;
      const o = new THREE.Mesh(toothed ? tooth : geo, mark ? M.mark : toothed ? M.tooth : M.belt); items.push(o); g.add(o);
    }
    if (toothed) { // smooth backing under the moving teeth
      for (let k = 0; k < n; k++) { const q = path.at(k * seg), o = new THREE.Mesh(geo, M.belt); o.scale.y = 0.6; o.position.set(q.x, q.y, 0); o.rotation.z = q.a; g.add(o); }
    }
    return { group: g, move(travel) { items.forEach((o, k) => { const q = path.at(k * seg + travel); o.position.set(q.x, q.y, 0); o.rotation.z = q.a; }); } };
  }
  const motor = (x, y, z, r = 0.55) => { const g = new THREE.Group(); g.add(box(r * 2, r * 2, 1.3, M.accent, 0, 0, 0), box(r * 1.6, r * 1.6, 0.5, M.dark, 0, 0, -0.9)); g.position.set(x, y, z); return g; };

  const SCENES = {
    conveyor({ p }) {
      const root = new THREE.Group(), frame = new THREE.Group();
      const C = 9, r = clamp(p.pulley / 120, 0.3, 1.1), W = clamp(p.width / 150, 0.9, 3.4);
      const path = beltPath(r, r, C), belt = beltMesh(path, W, false);
      const a = pulley(r - 0.04, W + 0.1), b = pulley(r - 0.04, W + 0.1); b.position.x = C;
      frame.add(belt.group, a, b, box(C - 2 * r - 0.3, 0.12, W * 0.96, M.base, C / 2, r - 0.14), box(C, 0.3, 0.14, M.dark, C / 2, 0, W / 2 + 0.2), box(C, 0.3, 0.14, M.dark, C / 2, 0, -W / 2 - 0.2), motor(C, 0, -W / 2 - 1.3));
      const count = clamp(Math.round(p.m / 8) || 1, 1, 6), size = Math.min(0.9, W * 0.6), loads = [];
      for (let k = 0; k < (p.m > 0 ? count : 0); k++) { const o = box(size, size * 0.8, size, M.load); loads.push(o); frame.add(o); }
      const th = p.angle * Math.PI / 180, lift = Math.abs(Math.sin(th)) * C / 2;
      frame.position.set(-C / 2 * Math.cos(th), 1.8 + lift - C / 2 * Math.sin(th), 0); frame.rotation.z = th;
      root.add(frame, box(0.2, 1.8, W, M.base, -C / 2 * Math.cos(th), 0.9), box(0.2, 1.8 + lift * 1.6, W, M.base, C / 2 * Math.cos(th) * 0.9, (1.8 + lift * 1.6) / 2));
      return { root, lookY: 1.6 + lift, distance: 17, update(s) {
        const d = s.x * 3.5; // display scale for belt travel
        belt.move(d); a.rotation.z = b.rotation.z = -d / r;
        loads.forEach((o, k) => { const x = ((k * C / loads.length + d) % C + C) % C; o.position.set(x, r + size * 0.4 + 0.05, 0); });
      } };
    },
    rotary({ r }) {
      const root = new THREE.Group(), k = 7 / (r.center + (r.d1 + r.d2) / 2);
      const r1 = r.d1 / 2 * k, r2 = r.d2 / 2 * k, C = r.center * k, W = clamp(r.width * k * 1.5, 0.4, 1.4);
      const path = beltPath(r1, r2, C), belt = beltMesh(path, W, true);
      const a = pulley(r1 - 0.06, W + 0.12, r.d1 ? 36 : 0), b = pulley(r2 - 0.06, W + 0.12, 60); b.position.x = C;
      const g = new THREE.Group(); g.add(belt.group, a, b, motor(0, 0, -W / 2 - 1.1, Math.max(0.45, r1 * 0.8)));
      const disc = cylZ(Math.max(0.5, r2 * 0.75), 0.35, M.load, C, 0, -W / 2 - 0.6); g.add(disc);
      const y = Math.max(r1, r2) + 1;
      g.position.set(-C / 2, y, 0); root.add(g, box(C + 2, 0.2, 3, M.base, 0, 0.1));
      return { root, lookY: y, distance: 15, update(s) {
        const angle = s.x * 0.25; // slowed for display
        belt.move(angle * r2); b.rotation.z = -angle; a.rotation.z = -angle * r2 / r1; disc.rotation.y = angle;
      } };
    },
    linear({ p, r }) {
      const root = new THREE.Group(), axis = new THREE.Group();
      const C = 10, rad = clamp(r.d / 140, 0.35, 0.8), W = clamp(r.width / 40, 0.35, 1.1);
      const path = beltPath(rad, rad, C), belt = beltMesh(path, W, true);
      const a = pulley(rad - 0.06, W + 0.12, p.z1), b = pulley(rad - 0.06, W + 0.12, p.z1); b.position.x = C;
      const size = clamp(0.5 + Math.cbrt(p.m) * 0.25, 0.6, 1.6), carriage = new THREE.Group();
      carriage.add(box(1.4, 0.3, 2, M.accent, 0, rad + 0.18), box(size, size, size, M.load, 0, rad + 0.33 + size / 2));
      axis.add(belt.group, a, b, carriage, motor(0, 0, -W / 2 - 1.1), box(C + 1, 0.3, 0.3, M.steel, C / 2, -rad - 0.25, 0.9), box(C + 1, 0.3, 0.3, M.steel, C / 2, -rad - 0.25, -0.9));
      const th = p.angle * Math.PI / 180, lift = Math.abs(Math.sin(th)) * C / 2;
      axis.position.set(-C / 2 * Math.cos(th), 1.6 + lift - C / 2 * Math.sin(th), 0); axis.rotation.z = th; root.add(axis);
      const travel = C - 2.4, scale = travel / (p.stroke / 1000);
      return { root, lookY: 1.5 + lift, distance: Math.abs(p.angle) > 30 ? 24 : 18, update(s) {
        const x = 1.2 + clamp(s.x * scale, 0, travel);
        carriage.position.x = x; const d = s.x * scale; belt.move(d); a.rotation.z = b.rotation.z = -d / rad;
      } };
    }
  };

  let rig = null, framed = null, home = new THREE.Vector3(), goal = null, stamp = 0;
  function build() {
    const data = window.h871CALC;
    if (!data) return;
    if (rig) { scene.remove(rig.root); rig.root.traverse((o) => o.geometry && o.geometry.dispose()); }
    rig = SCENES[data.tool](data);
    scene.add(rig.root);
    controls.target.set(0, rig.lookY, 0);
    const key = data.tool + "|" + rig.distance + "|" + Math.sign(data.p.angle || 0);
    if (framed !== key) {
      framed = key;
      home = new THREE.Vector3(0.35, 0.34, 0.87).setLength(rig.distance).add(new THREE.Vector3(0, rig.lookY, 0));
      camera.position.copy(home); goal = null;
    }
  }
  const reset = () => { goal = null; camera.position.copy(home); controls.update(); };
  document.getElementById("bs-view-reset").addEventListener("click", reset);
  renderer.domElement.addEventListener("dblclick", reset);
  renderer.domElement.addEventListener("webglcontextlost", (e) => e.preventDefault());
  host.addEventListener("wheel", (e) => {
    e.preventDefault(); e.stopPropagation();
    const delta = clamp(e.deltaY * (e.deltaMode === 1 ? 30 : e.ctrlKey ? 10 : 1), -240, 240);
    goal = clamp((goal ?? camera.position.distanceTo(controls.target)) * Math.exp(delta * 0.0012), controls.minDistance, controls.maxDistance);
  }, { capture: true, passive: false });
  renderer.domElement.addEventListener("pointerdown", () => (goal = null));
  const resize = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); renderer.domElement.style.width = w + "px"; renderer.domElement.style.height = h + "px"; camera.aspect = w / h; camera.fov = w / h < 1.2 ? 52 : 36; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(host); addEventListener("resize", resize); resize();

  return { build, draw(state) {
    if (!rig) return;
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

window.addEventListener("h871:calc", () => view?.build());
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last == null ? 0 : Math.min(0.1, (now - last) / 1000); last = now;
  const data = window.h871CALC;
  if (!data) return;
  if (playing) time += dt * Number(document.getElementById("bs-rate").value);
  const t = ((time % data.r.cycle) + data.r.cycle) % data.r.cycle;
  if (playing) slider.value = Math.round(t / data.r.cycle * 1000);
  const state = D.stateAt(data.r.phases, data.r.cycle, t);
  hud.textContent = hudText(data, state);
  window.h871Cursor?.(t);
  view?.draw(state);
}
requestAnimationFrame(frame);
init3d().then((v) => { view = v; v.build(); }).catch((error) => {
  console.error(error);
  const msg = document.createElement("div"); msg.className = "bs-fallback";
  msg.textContent = "Không tải được mô hình 3D (cần WebGL và kết nối tới cdn.jsdelivr.net). Bảng tính vẫn hoạt động bình thường.";
  host.replaceChildren(msg);
});

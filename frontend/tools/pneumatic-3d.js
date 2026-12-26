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

// Timeline per tool (same total as result.cycle).
function timeline({ tool, p, r }, t) {
  if (tool === "cylinder") {
    const s = phaseAt([["Extend (đẩy ra)", p.te], ["Dwell (dừng)", r.dwell], ["Retract (rút về)", p.tr], ["Dwell (dừng)", r.dwell]], t);
    const x = s.i === 0 ? smooth(s.u) : s.i === 1 ? 1 : s.i === 2 ? 1 - smooth(s.u) : 0;
    return { ...s, x, text: `${s.name}\nx = ${(x * p.stroke).toFixed(0)} mm\nBore Ø${r.bore}\nF = ${(s.i < 2 ? r.Te : r.Tr).toFixed(0)} N (lý thuyết)` };
  }
  if (tool === "vacuum") {
    const s = phaseAt([["Grip (hút phôi)", 0.6], ["Lift (nâng)", p.tz], ["Transfer (di chuyển)", p.th], ["Transfer (di chuyển)", p.th], ["Lower (hạ)", p.tz], ["Release (nhả)", 1.8]], t);
    const lift = s.i === 0 ? 0 : s.i === 1 ? smooth(s.u) : s.i < 4 ? 1 : s.i === 4 ? 1 - smooth(s.u) : 0;
    const move = s.i < 2 ? 0 : s.i === 2 ? 0.5 * s.u * s.u : s.i === 3 ? 1 - 0.5 * (1 - s.u) * (1 - s.u) : s.i === 4 ? 1 : 1 - smooth((s.u - 0.3) / 0.7);
    const holding = s.i < 5;
    return { ...s, lift, move, holding, text: `${s.name}\n${r.d ? p.n + " pad Ø" + r.d : ""}\nF cần = ${r.F.toFixed(0)} N\nF hút = ${r.total.toFixed(0)} N` };
  }
  if (tool === "gripper") {
    const s = phaseAt([["Close (kẹp)", 0.7], ["Lift (nâng)", p.t], ["Hold (giữ)", 1], ["Lower (hạ)", p.t], ["Open (mở)", 1.3]], t);
    const close = s.i === 0 ? smooth(s.u) : s.i < 4 ? 1 : 1 - smooth(s.u * 2);
    const lift = s.i === 1 ? smooth(s.u) : s.i === 2 ? 1 : s.i === 3 ? 1 - smooth(s.u) : 0;
    return { ...s, close, lift, text: `${s.name}\nF/ngón cần = ${r.F.toFixed(0)} N\nTay kẹp = ${p.fSel} N` };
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

  const SCENES = {
    cylinder({ p, r }) {
      const root = new THREE.Group(), axis = new THREE.Group();
      const R = clamp(0.16 + Math.sqrt(r.bore) * 0.055, 0.25, 0.95), rr = R * r.rod / r.bore;
      const S = clamp(p.stroke / 100, 1.2, 4.2), x0 = -(2 * S + 1.6) / 2, y = 1.1;
      const tube = S + 0.5;
      axis.add(box(2 * S + 3.2, 0.22, 2.2, M.base, 0.3, 0.11));
      axis.add(cylX(R * 1.12, tube, M.glass, x0 + tube / 2, y), box(0.22, R * 2.5, R * 2.5, M.dark, x0, y), box(0.22, R * 2.5, R * 2.5, M.dark, x0 + tube, y));
      const piston = cylX(R, 0.22, M.accent, 0, y), rod = cylX(rr, 1, M.steel, 0, y);
      const rear = cylX(R * 0.97, 1, M.air, 0, y), front = cylX(R * 0.97, 1, M.air, 0, y);
      const size = clamp(0.35 + Math.cbrt(p.m) * 0.22, 0.45, 1.7), load = box(size, size, size, M.load, 0, y);
      const push = arrow(0x22d3ee);
      axis.add(piston, rod, rear, front, load, push);
      const th = p.angle * Math.PI / 180;
      axis.rotation.z = th; axis.position.y = Math.abs(Math.sin(th)) * (S + 2);
      root.add(axis);
      return { root, lookY: 1 + axis.position.y * 0.9, steep: p.angle, update(s) {
        const px = x0 + 0.25 + s.x * S, tip = x0 + tube + 0.25 + s.x * S;
        piston.position.x = px; rod.position.x = (px + tip) / 2; rod.scale.y = tip - px; load.position.x = tip + size / 2;
        const a = Math.max(0.02, px - 0.11 - (x0 + 0.11)), b = Math.max(0.02, x0 + tube - 0.11 - (px + 0.11));
        rear.scale.y = a; rear.position.x = x0 + 0.11 + a / 2; front.scale.y = b; front.position.x = px + 0.11 + b / 2;
        rear.visible = s.i < 2; front.visible = s.i >= 2;
        push.position.set(load.position.x, y + size / 2 + 0.35, 0);
        push.setDirection(new THREE.Vector3(s.i < 2 ? 1 : -1, 0, 0)); push.setLength(1.2, 0.3, 0.2);
      } };
    },
    vacuum({ p, r }) {
      const root = new THREE.Group(), head = new THREE.Group(), part = new THREE.Group();
      const vertical = p.lcase === "3", count = Math.min(p.n, 36), cols = Math.ceil(Math.sqrt(count)), rows = Math.ceil(count / cols);
      const pr = clamp(r.d / 160, 0.1, 0.55), gap = pr * 2.6;
      const W = Math.max(1.8, cols * gap + 0.4), D = Math.max(1.4, rows * gap + 0.4), H = 0.45;
      root.add(box(W + 6, 0.2, D + 1, M.base, 0, 0.1));
      part.add(box(W, H, D, M.load));
      head.add(box(W * 0.92, 0.25, D * 0.92, M.dark, 0, 0.55), cyl(0.18, 2.2, M.steel, 0, 1.75));
      for (let k = 0; k < count; k++) {
        const x = (k % cols - (cols - 1) / 2) * gap, z = (Math.floor(k / cols) - (rows - 1) / 2) * gap;
        head.add(cyl(pr * 0.35, 0.4, M.steel, x, 0.32, z), mesh(new THREE.CylinderGeometry(pr * 0.45, pr, 0.18, 24), M.rubber, x, 0.09, z));
      }
      // Case III: the pads face sideways and hold an upright plate.
      const tool = new THREE.Group(); tool.add(head, part);
      part.position.y = -H / 2;
      const up = arrow(0x22d3ee), weight = arrow(0xfbbf24);
      root.add(tool, up, weight);
      return { root, lookY: 2, steep: 0, update(s) {
        const x = vertical ? -0.5 : -1.8 + s.move * 3.6, y = 0.2 + (vertical ? W / 2 : H) + s.lift * 1.8;
        tool.position.set(x, y, 0); tool.rotation.z = vertical ? -Math.PI / 2 : 0;
        head.position.y = 0;
        if (!s.holding) { head.position.y = Math.min(1, s.u * 4) * 0.8; part.position.y = -H / 2; }
        up.position.set(x + (vertical ? 0 : 0), y + (vertical ? W / 2 + 0.3 : 3), 0); up.setDirection(new THREE.Vector3(0, 1, 0)); up.setLength(0.8, 0.3, 0.2); up.visible = s.i === 1;
        weight.position.set(x - (vertical ? 0.6 : 0), y - (vertical ? 0 : 0.1), D / 2 + 0.2); weight.setDirection(new THREE.Vector3(0, -1, 0)); weight.setLength(0.9, 0.3, 0.2); weight.visible = s.holding;
      } };
    },
    gripper({ p }) {
      const root = new THREE.Group(), tool = new THREE.Group();
      const n = Math.round(clamp(p.n, 2, 6)), R = clamp(0.35 + Math.cbrt(p.m) * 0.3, 0.5, 1.5), H = R * 1.5;
      root.add(box(6, 0.2, 4, M.base, 0, 0.1));
      const work = cyl(R, H, M.load, 0, 0.2 + H / 2); root.add(work);
      tool.add(cyl(R + 0.55, 0.7, M.dark, 0, H + 0.75), cyl(0.2, 2, M.steel, 0, H + 2.1));
      const fingers = [], arrows = [];
      for (let k = 0; k < n; k++) {
        const g = new THREE.Group(); g.rotation.y = k / n * Math.PI * 2;
        const f = new THREE.Group(); f.add(box(0.2, H * 0.8 + 0.5, 0.45, M.accent, 0.1, H * 0.6 + 0.25));
        if (p.grip === "form") f.add(box(0.45, 0.16, 0.45, M.accent, -0.12, H * 0.2 - 0.08));
        const a = arrow(0x22d3ee); a.position.set(1.1, H * 0.55, 0); a.setDirection(new THREE.Vector3(-1, 0, 0)); a.setLength(0.8, 0.3, 0.2);
        f.add(a); g.add(f); tool.add(g); fingers.push(f); arrows.push(a);
      }
      root.add(tool);
      return { root, lookY: 1.8, steep: 0, update(s) {
        fingers.forEach((f) => (f.position.x = R + (1 - s.close) * 0.55));
        arrows.forEach((a) => (a.visible = s.close > 0.98));
        tool.position.y = s.lift * 1.6; work.position.y = 0.2 + H / 2 + s.lift * 1.6;
      } };
    },
    rotary({ p, r }) {
      const root = new THREE.Group(), pivot = new THREE.Group(), arm = new THREE.Group();
      const reach = clamp(p.r / 80, 0, 3), mass = clamp(0.25 + Math.cbrt(p.m) * 0.2, 0.35, 1.3);
      let load;
      if (p.shape === "disc") load = cyl(clamp(p.D / 160, 0.4, 2.2), 0.25, M.load);
      else if (p.shape === "plate") load = box(clamp(p.a / 80, 0.5, 4), 0.25, clamp(p.b / 80, 0.3, 3), M.load);
      else load = mesh(new THREE.SphereGeometry(mass * 0.75, 32, 24), M.load, 0, 0, 0);
      load.position.x = reach;
      arm.add(load, cyl(0.32, 0.3, M.accent));
      if (reach > 0.1) arm.add(box(reach, 0.14, 0.3, M.steel, reach / 2));
      pivot.add(arm);
      const horizontal = p.axis === "horizontal", size = Math.max(3.4, reach + 1.6);
      if (horizontal) { pivot.rotation.x = Math.PI / 2; pivot.position.y = size; root.add(box(1.4, 1.4, 1, M.dark, 0, size, -0.65), box(0.6, size, 0.5, M.base, 0, size / 2, -0.9)); }
      else { pivot.position.y = 1.55; root.add(box(2, 0.2, 2, M.base, 0, 0.1), box(1.4, 1.1, 1.4, M.dark, 0, 0.75)); }
      root.add(pivot);
      const sweep = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.5, reach) - 0.05, Math.max(0.5, reach) + 0.05, 64, 1, 0, r.th), new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide }));
      if (horizontal) sweep.position.set(0, size, 0.02); else { sweep.rotation.x = -Math.PI / 2; sweep.position.y = 1.54; }
      root.add(sweep);
      return { root, lookY: horizontal ? size : 1.3, steep: 0, update(s) { arm.rotation.y = (horizontal ? -1 : 1) * s.q * r.th; } };
    }
  };

  let rig = null, framed = null, home = camera.position.clone(), goal = null, stamp = 0;
  function build() {
    const data = window.h871PN;
    if (rig) { scene.remove(rig.root); rig.root.traverse((o) => o.geometry && o.geometry.dispose()); }
    rig = SCENES[data.tool](data);
    scene.add(rig.root);
    controls.target.set(0, rig.lookY, 0);
    const key = data.tool + "|" + rig.steep + "|" + data.p.axis;
    if (framed !== key) {
      framed = key;
      const side = rig.steep > 30 ? -1 : 1;
      home = new THREE.Vector3(side * 6, rig.lookY + 4.5, data.tool === "cylinder" && Math.abs(rig.steep) > 30 ? 19 : 13);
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

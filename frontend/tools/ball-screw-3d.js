/* 3D illustration of the axis; geometry and motion follow the calculator inputs.
 * The player clock runs even when WebGL or the CDN is unavailable. */
const host = document.getElementById("bs-3d");
const hud = document.getElementById("bs-hud");
const slider = document.getElementById("bs-time");
const playBtn = document.getElementById("bs-play");
const BS = window.H871BallScrew;

let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches, time = 0, last = null, view = null;
const label = () => (playBtn.textContent = playing ? "Pause (tạm dừng)" : "Play (chạy)");
label();
playBtn.addEventListener("click", () => { playing = !playing; label(); });
slider.addEventListener("input", () => { playing = false; label(); if (window.h871BS) time = slider.value / 1000 * window.h871BS.r.cycle; });

async function init3d() {
  const THREE = await import("three");
  const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  camera.position.set(6, 6.5, 13);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.6, 0); controls.enableDamping = true;
  // Keep the model on screen: no dolly into the parts or past the far plane, no panning it away.
  controls.minDistance = 7; controls.maxDistance = 34; controls.enablePan = false; controls.maxPolarAngle = Math.PI * 0.62;
  let framedPosition = camera.position.clone();
  const resetView = () => { goal = null; camera.zoom = 1; camera.position.copy(framedPosition); camera.updateProjectionMatrix(); controls.update(); };
  document.getElementById("bs-view-reset").addEventListener("click", resetView);
  renderer.domElement.addEventListener("dblclick", resetView);
  // Eased wheel zoom: take the wheel before OrbitControls (which still handles rotate and pinch).
  let goal = null, last = 0;
  host.addEventListener("wheel", (e) => {
    e.preventDefault(); e.stopPropagation();
    const unit = e.deltaMode === 1 ? 30 : e.ctrlKey ? 10 : 1;
    const delta = Math.max(-240, Math.min(240, e.deltaY * unit));
    const from = goal ?? camera.position.distanceTo(controls.target);
    goal = Math.max(controls.minDistance, Math.min(controls.maxDistance, from * Math.exp(delta * 0.0012)));
  }, { capture: true, passive: false });
  renderer.domElement.addEventListener("pointerdown", () => (goal = null));
  const easeZoom = () => {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (goal == null) return;
    const offset = camera.position.clone().sub(controls.target), d = offset.length();
    const next = d + (goal - d) * (1 - Math.exp(-dt * 10));
    camera.position.copy(controls.target).add(offset.setLength(next));
    if (Math.abs(goal - next) < 0.01) goal = null;
  };
  // A lost WebGL context (GPU reset, memory pressure) can be restored without reloading the page.
  renderer.domElement.addEventListener("webglcontextlost", (e) => e.preventDefault());
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(5, 10, 7); scene.add(sun);
  const grid = new THREE.GridHelper(30, 30, 0x2b4263, 0x1a2a42); scene.add(grid);

  const mat = (color, metal = 0.35, rough = 0.45) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough });
  const M = { base: mat(0x475569), rail: mat(0xcbd5e1, 0.7, 0.3), screw: mat(0xd7dee8, 0.8, 0.28), thread: mat(0x8d9bae, 0.8, 0.3), block: mat(0x334155), motor: mat(0x1f2937), accent: mat(0x0891b2), table: mat(0x22a6c2), load: mat(0xd99a2b, 0.1, 0.7), mark: mat(0xf87171) };
  const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
  const cylX = (r, len, m, x, y, seg = 32) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m); o.rotation.z = Math.PI / 2; o.position.set(x, y, 0); return o; };

  let framed = null, rig = null, spin = [], carriage = null, arrows = null, parts = null;
  function build() {
    const { p, r } = window.h871BS;
    if (rig) { scene.remove(rig); rig.traverse((o) => o.geometry && o.geometry.dispose()); }
    rig = new THREE.Group(); spin = [];
    const LEN = 10, tableW = 1.6;
    // Visual travel follows the stroke-to-span ratio, so short strokes look short on a long screw.
    const travel = (LEN - tableW - 0.6) * Math.min(1, Math.max(0.2, p.stroke / Math.max(p.lb, p.stroke)));
    const radius = Math.min(0.34, Math.max(0.09, p.dia / 1000 * 8));
    const screwLen = travel + tableW + 0.6, x0 = -screwLen / 2, y = 0.85;
    parts = { travel, start: -travel / 2, y, top: 0 };
    rig.add(box(screwLen + 2.6, 0.22, 3, M.base, 0.55 - 0.3, 0.11));
    [-1.1, 1.1].forEach((z) => rig.add(box(screwLen, 0.16, 0.24, M.rail, 0, 0.3, z)));

    const screw = new THREE.Group(); screw.position.set(0, y, 0);
    screw.add(cylX(radius * 0.86, screwLen, M.screw, 0, 0));
    const pitch = Math.min(0.9, Math.max(0.12, p.lead / p.dia * radius * 2)), turns = screwLen / pitch;
    const pts = []; for (let k = 0; k <= turns * 24; k++) { const a = k / 24 * Math.PI * 2; pts.push(new THREE.Vector3(x0 + k / 24 * pitch, Math.cos(a) * radius * 0.9, Math.sin(a) * radius * 0.9)); }
    screw.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length, radius * 0.16, 6), M.thread));
    rig.add(screw); spin.push(screw);

    const support = (x, fixed) => { const w = fixed ? 0.5 : 0.28, g = new THREE.Group(); g.add(box(w, 1.0, 1.1, M.block, x, 0.72)); g.add(cylX(radius * 1.35, w + 0.04, fixed ? M.accent : M.rail, x, y)); rig.add(g); };
    const [motorEnd, farEnd] = p.mount.split("-");
    support(x0 - 0.05, motorEnd === "fixed");
    if (farEnd !== "free") support(-x0 + 0.05, farEnd === "fixed");

    const coupling = new THREE.Group(); coupling.position.set(x0 - 0.62, y, 0);
    coupling.add(cylX(radius * 1.5, 0.55, M.accent, 0, 0), box(0.14, 0.09, 0.09, M.mark, 0, radius * 1.55));
    rig.add(coupling); spin.push(coupling);
    const size = Math.min(1.35, 0.55 + Math.cbrt(p.tRated) * 0.33);
    let mx = x0 - 0.92;
    if (p.ratio !== 1) { rig.add(box(0.55, size * 1.1, size * 1.1, M.block, mx - 0.27, y)); mx -= 0.56; }
    rig.add(box(1.4, size, size, M.motor, mx - 0.7, y), box(0.1, size * 1.04, size * 1.04, M.accent, mx - 0.05, y));

    carriage = new THREE.Group();
    carriage.add(box(tableW, 0.2, 2.7, M.table, 0, 1.45));
    carriage.add(box(0.8, 0.75, 0.9, M.block, 0, y));
    [-1.1, 1.1].forEach((z) => [-0.5, 0.5].forEach((x) => carriage.add(box(0.42, 0.9, 0.42, M.block, x, 0.9, z))));
    const s = Math.min(1.7, 0.35 + Math.cbrt(p.mWork) * 0.22);
    const off = (v, lim) => Math.max(-lim, Math.min(lim, v / 250));
    if (p.mWork > 0) carriage.add(box(Math.min(s, 1.5), s * 0.75, s, M.load, off(p.wx, 1), 1.55 + s * 0.375 + Math.max(0, off(p.wz - 150, 1.2)), off(p.wy, 1.2)));
    parts.top = 1.55 + s * 0.75 + Math.max(0, off(p.wz - 150, 1.2));
    rig.add(carriage);

    // Tilt about the middle of the axis and lift so nothing sinks below the floor.
    const th = p.angle * Math.PI / 180;
    rig.rotation.z = th;
    rig.position.y = Math.abs(Math.sin(th)) * (screwLen / 2 + 2.2);
    controls.target.set(0, 0.9 + rig.position.y * 0.85, 0);
    // Re-frame only when the tilt changes, so a manual orbit survives other edits.
    // Steep axes are viewed from the carriage side and from further back.
    if (framed !== p.angle) {
      framed = p.angle;
      const k = Math.abs(Math.sin(th)), side = p.angle > 30 ? -1 : 1;
      camera.position.set(side * (6 + 3 * k), controls.target.y + 5.5 - 2.5 * k, 13 + 6 * k);
      framedPosition = camera.position.clone();
    }
    scene.add(rig);

    if (arrows) scene.remove(arrows.g);
    const g = new THREE.Group();
    const thrust = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0x22d3ee, 0.35, 0.22);
    const weight = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(), 1, 0xfbbf24, 0.3, 0.2);
    g.add(thrust, weight); scene.add(g);
    arrows = { g, thrust, weight, max: Math.max(r.Fmax, 1) };
  }

  function update(state) {
    const { p, r } = window.h871BS;
    const frac = state.x / p.stroke;
    carriage.position.x = parts.start + frac * parts.travel;
    // Shown at 1/10 of the true angle, capped, to avoid strobing.
    const slow = Math.min(0.1, 3 / Math.max(r.nScrew / 60, 1e-6));
    spin.forEach((o) => (o.rotation.x = state.x / p.lead * Math.PI * 2 * slow));
    rig.updateMatrixWorld(true);
    const at = carriage.localToWorld(new THREE.Vector3(0, parts.top + 0.3, 0));
    const F = state.phase.F;
    const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(rig.quaternion).multiplyScalar(F >= 0 ? 1 : -1);
    arrows.thrust.visible = Math.abs(F) > 0.5;
    arrows.thrust.position.copy(at); arrows.thrust.setDirection(axis); arrows.thrust.setLength(0.5 + 2 * Math.abs(F) / arrows.max, 0.35, 0.22);
    arrows.weight.position.copy(carriage.localToWorld(new THREE.Vector3(0, 1.4, 1.5)));
    arrows.weight.setLength(1.1, 0.3, 0.2);
  }

  const resize = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); renderer.domElement.style.width = w + "px"; renderer.domElement.style.height = h + "px"; camera.aspect = w / h; camera.fov = w / h < 1.2 ? 52 : 36; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(host); addEventListener("resize", resize); resize();
  return { build, update, draw: () => { easeZoom(); controls.update(); renderer.render(scene, camera); } };
}

window.addEventListener("h871:ballscrew", () => { if (view) view.build(); });

function frame(now) {
  requestAnimationFrame(frame);
  const dt = last == null ? 0 : Math.min(0.1, (now - last) / 1000); last = now;
  if (!window.h871BS) return;
  const { r } = window.h871BS;
  if (playing) time += dt * Number(document.getElementById("bs-rate").value);
  const state = BS.stateAt(r, time);
  if (playing) slider.value = Math.round(state.t / r.cycle * 1000);
  hud.textContent = `${state.phase.name}\nt = ${state.t.toFixed(2)} s\nx = ${state.x.toFixed(0)} mm\nv = ${state.v.toFixed(0)} mm/s\nF = ${state.phase.F.toFixed(0)} N (mũi tên xanh)\nT = ${state.phase.T.toFixed(2)} N·m`;
  window.h871Cursor(state.t);
  if (view) { view.update(state); view.draw(); }
}
requestAnimationFrame(frame);

init3d().then((v) => { view = v; if (window.h871BS) v.build(); }).catch(() => {
  const msg = document.createElement("div"); msg.className = "bs-fallback";
  msg.textContent = "Không tải được mô hình 3D (cần WebGL và kết nối tới cdn.jsdelivr.net). Bảng tính vẫn hoạt động bình thường.";
  host.replaceChildren(msg);
});

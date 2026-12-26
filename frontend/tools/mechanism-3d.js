/* Nested 3D model: X carriage > Z slide > rotary joint > tool > product. The player runs even without WebGL. */
const $ = (id) => document.getElementById(id);
const host = $("bs-3d"), hud = $("bs-hud"), slider = $("bs-time"), playBtn = $("bs-play");
const M = window.H871Mech;
let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches, time = 0, last = null, view = null;
const label = () => (playBtn.textContent = playing ? "Pause (tạm dừng)" : "Play (chạy)");
label();
playBtn.addEventListener("click", () => { playing = !playing; label(); });
slider.addEventListener("input", () => { playing = false; label(); if (window.h871MS) time = slider.value / 1000 * window.h871MS.r.cycle * 0.9999; });

async function init3d() {
  const THREE = await import("three");
  const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.1, 300);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.minDistance = 7; controls.maxDistance = 45; controls.maxPolarAngle = Math.PI * 0.62;
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(5, 10, 7); scene.add(sun);
  scene.add(new THREE.GridHelper(40, 40, 0x2b4263, 0x1a2a42));
  const mat = (color, metal = 0.35, rough = 0.45) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough });
  const C = { base: mat(0x475569), steel: mat(0xd7dee8, 0.8, 0.28), dark: mat(0x334155), x: mat(0x0891b2), z: mat(0x7c6cf0), rot: mat(0x0f9d78), tool: mat(0x94a3b8, 0.6), jaw: mat(0xe2e8f0, 0.7, 0.3), work: mat(0xd99a2b, 0.1, 0.7), cup: mat(0x111827, 0.1, 0.9) };
  const add = (parent, mesh, x = 0, y = 0, z = 0) => { mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  const cyl = (r, h, m) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32), m);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  let rig = null, framed = null, home = new THREE.Vector3();
  function build() {
    const data = window.h871MS;
    if (!data) return;
    if (rig) { scene.remove(rig.root); rig.root.traverse((o) => o.geometry && o.geometry.dispose()); }
    const { p, r } = data, root = new THREE.Group();
    const TX = r.x ? clamp(p.x_stroke / 80, 3, 11) : 0, TZ = r.z ? clamp(p.z_stroke / 80, 1.2, 4) : 0;
    const baseY = 5.2 + TZ;
    // X axis
    const x = new THREE.Group(); root.add(x);
    if (r.x) {
      add(root, box(TX + 2.4, 0.25, 0.3, C.steel), 0, baseY, -0.55); add(root, box(TX + 2.4, 0.25, 0.3, C.steel), 0, baseY, 0.55);
      if (r.x.type === "screw") { const s = cyl(0.13, TX + 2.4, C.dark); s.rotation.z = Math.PI / 2; add(root, s, 0, baseY, 0); }
      else if (r.x.type === "belt") add(root, box(TX + 2.4, 0.06, 0.4, C.cup), 0, baseY + 0.15, 0);
      else { const s = cyl(0.3, TX + 1.6, C.tool); s.rotation.z = Math.PI / 2; add(root, s, 0, baseY + 0.1, 0); }
      for (const s of [-1, 1]) add(root, box(0.3, baseY, 1.6, C.base), s * (TX / 2 + 1.35), baseY / 2, -0.2);
    } else add(root, box(0.5, baseY, 1.4, C.base), 0, baseY / 2, -1.2);
    add(x, box(1.7, 0.45, 1.7, C.x), 0, baseY, 0);
    // Z axis hangs in front of the X carriage
    const z = new THREE.Group(); add(x, z, 0, baseY, 1.1);
    if (r.z) {
      add(x, box(0.9, TZ + 1.4, 0.3, C.base), 0, baseY - TZ / 2, 0.85);
      add(z, box(0.8, 0.8, 0.35, C.z), 0, -TZ - 0.3, 0);
      add(z, box(0.35, TZ + 0.6, 0.25, C.z), 0, -TZ / 2, 0);
    } else add(z, box(0.8, 1.2, 0.35, C.base), 0, -0.7, 0);
    const head = add(z, new THREE.Group(), 0, r.z ? -TZ - 0.8 : -1.5, 0.45);
    // Rotary joint: horizontal axis turns about world Z (front), vertical axis about Y.
    const joint = add(head, new THREE.Group(), 0, 0, 0);
    if (r.rotary) {
      const body = cyl(0.55, 0.5, C.rot);
      if (p.rAxis === "horizontal") body.rotation.x = Math.PI / 2;
      add(head, body, 0, p.rAxis === "horizontal" ? 0 : 0.2, p.rAxis === "horizontal" ? -0.2 : 0);
    }
    const unitAt = r.rotary ? clamp(p.rUnit / 80, -2, 2) : 0.7, workAt = r.rotary ? clamp(p.rWork / 80, -3, 3) : 1.6;
    const W = clamp(p.wA / 80, 0.6, 2.2), H = clamp(p.wB / 80, 0.4, 2);
    // tool points down (-y)
    add(joint, box(0.3, Math.max(0.2, Math.abs(unitAt)), 0.3, C.dark), 0, -unitAt / 2, 0);
    add(joint, box(1.3, 0.55, 0.8, C.tool), 0, -unitAt, 0);
    const jaws = [], vacuum = p.tool === "vacuum";
    const work = add(joint, box(W, H, 0.8, C.work), 0, -workAt, 0);
    if (vacuum) {
      const gap = Math.max(0.1, workAt - H / 2 - unitAt - 0.27);
      for (const s of [-1, 1]) { add(joint, cyl(0.07, gap, C.dark), s * W * 0.28, -(unitAt + 0.27 + gap / 2), 0); add(joint, cyl(0.2, 0.12, C.cup), s * W * 0.28, -(workAt - H / 2 - 0.06), 0); }
    } else {
      const len = Math.max(0.3, workAt - unitAt - 0.1);
      for (const s of [-1, 1]) jaws.push({ s, o: add(joint, box(0.16, len, 0.5, C.jaw), 0, -(unitAt + 0.27 + len / 2), 0) });
    }
    // pick and place tables under the product
    const drop = baseY + (r.z ? -TZ - 0.8 : -1.5), pickY = drop - workAt - H / 2;
    const end = r.rotary ? p.angle * Math.PI / 180 : 0;
    const turned = p.rAxis === "horizontal" && r.rotary ? { x: workAt * Math.sin(end), y: -workAt * Math.cos(end) } : { x: 0, y: -workAt };
    const table = (cx, topY, cz) => { if (topY > 0.2) add(root, box(1.8, topY, 1.2, C.base), cx, topY / 2, cz); };
    table(-TX / 2, Math.max(0, pickY), 1.55);
    if (r.x || r.rotary) table(TX / 2 + turned.x, Math.max(0, drop + turned.y - (Math.abs(Math.sin(end)) * W + Math.abs(Math.cos(end)) * H) / 2), 1.55);
    scene.add(root);
    const parked = add(root, box(W, H, 0.8, C.work), 0, 0, 1.55);
    const place = { x: TX / 2 + turned.x, y: drop + turned.y, angle: p.rAxis === "horizontal" ? end : 0 };
    parked.position.set(place.x, place.y, 1.55); parked.rotation.z = place.angle;

    rig = { root, lookY: baseY * 0.55, update(s, done) {
      x.position.x = r.x ? -TX / 2 + s.x * TX : 0;
      z.position.y = baseY + (r.z ? s.z * TZ : 0);
      const a = r.rotary ? s.rot * end : 0;
      joint.rotation.set(0, p.rAxis === "vertical" ? a : 0, p.rAxis === "horizontal" ? a : 0);
      jaws.forEach((j) => (j.o.position.x = j.s * (W / 2 + 0.1 + (1 - s.grip) * 0.28)));
      work.visible = !done && (s.grip > 0.5 || (s.z < 0.02 && s.x < 0.02 && s.rot < 0.02));
      parked.visible = done;
    } };
    const distance = clamp(Math.max(baseY * 2.3, TX * 1.8 + 8), 14, 30);
    controls.target.set(0, rig.lookY, 0);
    const key = [distance, !!r.x, !!r.z, !!r.rotary].join();
    if (framed !== key) { framed = key; home = new THREE.Vector3(0.32, 0.22, 0.92).setLength(distance).add(new THREE.Vector3(0, rig.lookY, 0)); camera.position.copy(home); }
  }
  const reset = () => { camera.position.copy(home); controls.update(); };
  $("bs-view-reset").addEventListener("click", reset);
  renderer.domElement.addEventListener("dblclick", reset);
  renderer.domElement.addEventListener("webglcontextlost", (e) => e.preventDefault());
  const resize = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); renderer.domElement.style.width = w + "px"; renderer.domElement.style.height = h + "px"; camera.aspect = w / h; camera.fov = w / h < 1.2 ? 52 : 36; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(host); resize();
  return { build, draw(s, done) { if (!rig) return; rig.update(s, done); controls.update(); renderer.render(scene, camera); } };
}

window.addEventListener("h871:mechanism", () => view?.build());
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last == null ? 0 : Math.min(0.1, (now - last) / 1000); last = now;
  const data = window.h871MS;
  if (!data) return;
  const { r } = data;
  if (playing) time += dt * Number($("bs-rate").value);
  const t = ((time % r.cycle) + r.cycle) % r.cycle;
  if (playing) slider.value = Math.round(t / r.cycle * 1000);
  const s = M.stateAt(r, t);
  // after release the product stays on the place table
  let sum = 0, released = false;
  for (const q of r.seq) { if (q.name.startsWith("Release")) { released = t > sum + q.t; break; } sum += q.t; }
  hud.textContent = `${s.name}\nt = ${t.toFixed(1)} / ${r.cycle.toFixed(1)} s`;
  view?.draw(s, released);
}
requestAnimationFrame(frame);
init3d().then((v) => { view = v; v.build(); }).catch((error) => {
  console.error(error);
  const msg = document.createElement("div"); msg.className = "bs-fallback";
  msg.textContent = "Không tải được mô hình 3D (cần WebGL và kết nối tới cdn.jsdelivr.net). Bảng tính vẫn hoạt động bình thường.";
  host.replaceChildren(msg);
});

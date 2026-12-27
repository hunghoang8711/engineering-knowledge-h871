/* Nested 3D model built from the joint chain, outermost joint first. The player runs even without WebGL. */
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
    const n = r.joints.length;
    const travel = r.joints.map((q) => q.kind === "rot" ? 0 : q.kind === "z" ? clamp(q.stroke / 100, 0.8, 3) : clamp(q.stroke / 100, 2, 8));
    const zSum = r.joints.reduce((s, q, k) => s + (q.kind === "z" ? travel[k] : 0), 0);
    const baseY = 4.6 + zSum + n * 0.9;
    // Build from the outermost joint inwards; each joint hands a moving group to the next one.
    const movers = [];
    let parent = add(root, new THREE.Group(), 0, baseY, 0);
    for (let k = n - 1; k >= 0; k--) {
      const q = r.joints[k], j = p.joints[k], T = travel[k], outer = k === n - 1;
      const next = new THREE.Group();
      if (q.kind === "x" || q.kind === "y") {
        const rail = add(parent, new THREE.Group());
        if (q.kind === "y") rail.rotation.y = -Math.PI / 2;
        for (const s of [-0.4, 0.4]) add(rail, box(T + 1.6, 0.18, 0.22, C.steel), 0, 0, s);
        if (q.type === "screw") { const m = cyl(0.11, T + 1.6, C.dark); m.rotation.z = Math.PI / 2; add(rail, m); }
        else if (q.type === "belt") add(rail, box(T + 1.6, 0.06, 0.3, C.cup), 0, 0.14, 0);
        else { const m = cyl(0.22, T + 1, C.tool); m.rotation.z = Math.PI / 2; add(rail, m); }
        if (outer) for (const s of [-1, 1]) add(rail, box(0.3, baseY, 1.1, C.base), s * (T / 2 + 0.95), -baseY / 2, -0.2);
        add(parent, next, 0, -0.55, 0);
        const slide = add(next, box(1.2, 0.35, 1.2, q.kind === "x" ? C.x : C.rot), 0, 0.5, 0);
        movers.push({ no: q.no, move(u) { const d = -T / 2 + u * T; if (q.kind === "x") next.position.x = d; else next.position.z = d; } });
        if (q.kind === "y") slide.rotation.y = Math.PI / 2;
      } else if (q.kind === "z") {
        if (outer) add(root, box(0.4, baseY + 0.4, 0.4, C.base), 0, (baseY + 0.4) / 2, -1.1);
        add(parent, box(0.7, T + 1, 0.25, C.base), 0, -T / 2, -0.15);
        add(parent, next, 0, -T - 0.4, 0.3);
        add(next, box(0.7, 0.6, 0.25, C.z), 0, 0, 0); add(next, box(0.28, T + 0.3, 0.2, C.z), 0, T / 2 + 0.2, 0);
        movers.push({ no: q.no, move(u) { next.position.y = -T - 0.4 + u * T; } });
      } else {
        if (outer) add(root, box(0.4, baseY, 0.4, C.base), 0, baseY / 2, -1.1);
        const flat = j.rAxis === "horizontal", body = cyl(0.55, 0.45, C.rot);
        if (flat) body.rotation.x = Math.PI / 2;
        add(parent, body, 0, -0.35, flat ? -0.1 : 0);
        const pivot = add(parent, new THREE.Group(), 0, -0.35, flat ? 0.3 : 0);
        add(pivot, box(0.28, 0.55, 0.28, C.dark), 0, -0.45, 0);
        add(pivot, next, 0, -0.7, 0);
        const end = j.angle * Math.PI / 180;
        movers.push({ no: q.no, move(u) { pivot.rotation.set(0, flat ? 0 : u * end, flat ? u * end : 0); } });
      }
      parent = next;
    }
    // Joint 1: the tool and the product, pointing down.
    const rot = r.joints.findIndex((q) => q.kind === "rot"), first = rot >= 0 ? p.joints[rot] : null;
    const unitAt = first ? clamp(first.rUnit / 90, 0.3, 1.8) : 0.55, workAt = first ? clamp(first.rWork / 90, unitAt + 0.6, 3) : 1.5;
    const W = clamp(p.wA / 80, 0.6, 2.2), H = clamp(p.wB / 80, 0.4, 2);
    add(parent, box(0.26, unitAt, 0.26, C.dark), 0, -unitAt / 2, 0);
    add(parent, box(1.3, 0.5, 0.8, C.tool), 0, -unitAt, 0);
    const jaws = [], work = add(parent, box(W, H, 0.8, C.work), 0, -workAt, 0);
    if (p.tool === "vacuum") {
      const gap = Math.max(0.1, workAt - H / 2 - unitAt - 0.25);
      for (const s of [-1, 1]) { add(parent, cyl(0.07, gap, C.dark), s * W * 0.28, -(unitAt + 0.25 + gap / 2), 0); add(parent, cyl(0.2, 0.12, C.cup), s * W * 0.28, -(workAt - H / 2 - 0.06), 0); }
    } else {
      const len = Math.max(0.3, workAt - unitAt - 0.1);
      for (const s of [-1, 1]) jaws.push({ s, o: add(parent, box(0.16, len, 0.5, C.jaw), 0, -(unitAt + 0.25 + len / 2), 0) });
    }
    scene.add(root);
    // Pose the mechanism at the pick and place points to put the tables under the product.
    const poseAt = (u) => { movers.forEach((m) => { const z = r.joints[m.no - 2].kind === "z"; m.move(z ? 0 : u); }); root.updateMatrixWorld(true); return { pos: work.getWorldPosition(new THREE.Vector3()), quat: work.getWorldQuaternion(new THREE.Quaternion()) }; };
    const pick = poseAt(0), place = poseAt(1);
    const table = (at) => { const top = at.pos.y - Math.max(W, H) / 2 - 0.05; if (top > 0.2) add(root, box(1.6, top, 1.2, C.base), at.pos.x, top / 2, at.pos.z); };
    table(pick); if (pick.pos.distanceTo(place.pos) > 0.5) table(place);
    const parked = add(root, box(W, H, 0.8, C.work));
    parked.position.copy(place.pos); parked.quaternion.copy(place.quat);

    const span = Math.max(Math.abs(place.pos.x - pick.pos.x), Math.abs(place.pos.z - pick.pos.z));
    rig = { root, lookY: baseY * 0.55, update(s, done) {
      movers.forEach((m) => m.move(s["j" + m.no]));
      jaws.forEach((j) => (j.o.position.x = j.s * (W / 2 + 0.1 + (1 - s.grip) * 0.28)));
      const home_ = Object.keys(s).every((key) => key === "name" || key === "grip" || s[key] < 0.02);
      work.visible = !done && (s.grip > 0.5 || home_);
      parked.visible = done;
    } };
    const distance = clamp(Math.max(baseY * 2.2, span * 2 + 9), 14, 38);
    controls.target.set(0, rig.lookY, 0);
    const key = [distance, ...r.joints.map((q) => q.kind)].join();
    if (framed !== key) { framed = key; home = new THREE.Vector3(0.42, 0.26, 0.87).setLength(distance).add(new THREE.Vector3(0, rig.lookY, 0)); camera.position.copy(home); }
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
  for (const q of r.seq) { if (q.name.startsWith("Nhả")) { released = t > sum + q.t; break; } sum += q.t; }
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

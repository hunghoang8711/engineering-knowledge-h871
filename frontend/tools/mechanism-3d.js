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
  const { makeParts } = await import("./parts-3d.js?v=20261227-r3");
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.1, 300);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.minDistance = 4; controls.maxDistance = 45; controls.maxPolarAngle = Math.PI * 0.62;
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(5, 10, 7); scene.add(sun);
  scene.add(new THREE.GridHelper(40, 40, 0x2b4263, 0x1a2a42));
  const P = makeParts(THREE), { M: MT, box, cyl, group } = P;
  const add = (parent, o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); parent.add(o); return o; };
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
    const baseY = 5.2 + zSum + n * 1.1;
    // Build from the outermost joint inwards; each joint hands a moving group to the next one.
    const movers = [];
    let parent = add(root, group(), 0, baseY, 0);
    for (let k = n - 1; k >= 0; k--) {
      const q = r.joints[k], j = p.joints[k], T = travel[k], outer = k === n - 1;
      const next = group();
      if (q.kind === "x" || q.kind === "y") {
        const rail = add(parent, group());
        if (q.kind === "y") rail.rotation.y = -Math.PI / 2;
        const axis = add(rail, P.linearAxis(q.type, T, q.kind === "x" ? MT.x : MT.y));
        const R = 0.34, chain = q.chain ? add(rail, P.cableChain(T, R, 0.42), 0, 0.42, -0.98) : null;
        if (chain) add(rail, box(axis.userData.length, 0.05, 0.55, MT.base), 0, 0.29, -0.98);
        const arm = chain ? add(rail, group(box(0.14, 0.07, 0.55, MT.dark, 0, 1.2, -0.74), box(0.14, 1.5, 0.07, MT.dark, 0, 0.47, -0.66))) : null;
        if (outer) for (const s of [-1, 1]) add(rail, group(box(0.34, baseY, 0.34, MT.base, 0, 0, -0.7), box(0.34, baseY, 0.34, MT.base, 0, 0, 0.7), box(0.34, 0.18, 1.74, MT.base, 0, baseY / 2 + 0.05, 0), box(0.9, 0.1, 1.9, MT.dark, 0, -baseY / 2 + 0.05, 0)), s * (T / 2 + 0.7), -baseY / 2 + 0.3, 0);
        add(parent, next, 0, -0.62, 0);
        movers.push({ no: q.no, move(u) {
          const d = -T / 2 + u * T;
          if (q.kind === "x") { next.position.x = d; axis.userData.move(d); if (chain) { chain.userData.move(d); arm.position.x = d - 0.13; } }
          else { next.position.z = d; axis.userData.move(d); if (chain) { chain.userData.move(d); arm.position.x = d - 0.13; } }
        } });
      } else if (q.kind === "z") {
        if (outer) add(root, group(box(0.45, baseY + 0.5, 0.45, MT.base, 0, (baseY + 0.5) / 2, -1.25), box(1.6, 0.14, 1.6, MT.dark, 0, 0.07, -1.25), box(0.45, 0.35, 1.1, MT.base, 0, baseY + 0.25, -0.75)));
        // Vertical axis: the same linear module turned upright; its carriage drives the next joint.
        const stand = add(parent, group(), 0, -T / 2 - 0.5, -0.45);
        stand.rotation.order = "XYZ";
        const turned = add(stand, group()); turned.rotation.z = Math.PI / 2;
        const tilt = add(turned, group()); tilt.rotation.x = -Math.PI / 2;
        const axis = add(tilt, P.linearAxis(q.type, T, MT.z));
        // +Z of the stand: carriage face. The next joint hangs in front of it.
        add(parent, next, 0, -T - 0.5, 0.3);
        const plate = add(next, box(0.9, 0.7, 0.16, MT.z), 0, 0, -0.3); plate.castShadow = false;
        add(next, box(0.5, 0.16, 0.5, MT.z), 0, -0.2, -0.08);
        const chain = q.chain ? add(stand, group(), -0.85, 0, 0) : null;
        const loop = chain ? add(chain, P.cableChain(T, 0.28, 0.36)) : null;
        if (chain) { chain.rotation.z = Math.PI / 2; add(stand, box(0.3, 0.1, 0.5, MT.dark), -0.95, 0, 0.1); }
        const link = chain ? add(stand, box(0.75, 0.08, 0.3, MT.dark), -0.95, 0, 0) : null;
        movers.push({ no: q.no, move(u) {
          const d = -T / 2 + u * T;
          next.position.y = -T - 0.5 + u * T; axis.userData.move(d);
          if (loop) { loop.userData.move(d); link.position.y = d - 0.13; }
        } });
      } else {
        const axis = j.rAxis, flat = axis !== "vertical", alongX = axis === "x";
        if (outer) add(root, group(box(0.45, baseY, 0.45, MT.base, 0, baseY / 2, -1.6), box(1.6, 0.14, 1.6, MT.dark, 0, 0.07, -1.6), box(0.45, 0.3, 1.2, MT.base, 0, baseY - 0.15, -1.1)));
        const unit = add(parent, P.rotaryUnit(j.type), alongX ? -0.25 : 0, -0.55, flat && !alongX ? -0.25 : 0);
        if (alongX) unit.rotation.y = Math.PI / 2; else if (!flat) unit.rotation.x = Math.PI / 2;
        const pivot = add(parent, group(), alongX ? 0.24 : 0, -0.55, flat && !alongX ? 0.24 : 0);
        add(pivot, box(0.34, 0.6, 0.12, MT.alu), 0, -0.42, 0);
        add(pivot, box(0.5, 0.1, 0.4, MT.dark), 0, -0.74, 0);
        add(pivot, next, 0, -0.95, 0);
        const end = j.angle * Math.PI / 180, flange = unit.userData.flange;
        const dir = Number(j.rDir) || 1;
        movers.push({ no: q.no, move(u) { const t = u * end * dir; pivot.rotation.set(alongX ? t : 0, flat ? 0 : t, flat && !alongX ? t : 0); flange.rotation.z = flat ? t : -t; } });
      }
      parent = next;
    }
    // Joint 1: the tool and the product, hanging from a wrist that carries the tool tilt.
    const rot = r.joints.findIndex((q) => q.kind === "rot"), first = rot >= 0 ? p.joints[rot] : null;
    const W = clamp(p.wA / 80, 0.6, 2.2), H = clamp(p.wB / 80, 0.4, 2), D = 0.8;
    const tool = p.tool === "vacuum" ? P.vacuumHead(p.pads, W, H, D) : p.tool === "clamp" ? P.clampUnit(W, H) : P.gripper(p.fingers, W, H);
    const top = tool.userData.top;
    const drop = first ? clamp(first.rWork / 90, top + 0.5, 3.4) : top + 0.8;
    add(parent, cyl(0.2, 0.14, MT.alu), 0, -0.07, 0);
    add(parent, box(0.24, Math.max(0.1, drop - top), 0.24, MT.dark), 0, -Math.max(0.1, drop - top) / 2, 0);
    const wrist = add(parent, group(), 0, -drop, 0);
    // X = three x, Y = three -z, Z (up) = three y. Turn about X, then Y, then Z.
    const turn = (x, y, z, deg) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z), (Number(deg) || 0) * Math.PI / 180);
    wrist.quaternion.copy(turn(0, 1, 0, p.toolRz).multiply(turn(0, 0, -1, p.toolRy)).multiply(turn(1, 0, 0, p.toolRx)));
    add(wrist, tool);
    const work = add(wrist, group(box(W, H, D, MT.work), box(W * 0.5, H * 0.3, 0.02, MT.brass)));
    work.children[1].position.z = D / 2 + 0.01;
    add(parent, P.hose([P.V(0.15, -0.1, 0.2), P.V(0.7, -drop * 0.4, 0.55), P.V(0.3, -drop + top * 0.7, 0.45)]));
    scene.add(root);
    // Pose the mechanism at the pick and place points to put the nests under the product.
    const poseAt = (u) => { movers.forEach((m) => { const z = r.joints[m.no - 2].kind === "z"; m.move(z ? 0 : u); }); root.updateMatrixWorld(true); return { pos: work.getWorldPosition(new THREE.Vector3()), quat: work.getWorldQuaternion(new THREE.Quaternion()) }; };
    const pick = poseAt(0), place = poseAt(1);
    const nest = (at) => {
      const under = new THREE.Vector3(0, -H / 2 - 0.08, 0).applyQuaternion(at.quat).add(at.pos);
      if (under.y > at.pos.y + 0.01) return; // product held from below: no nest
      const plate = add(root, box(W + 0.3, 0.14, D + 0.3, MT.alu)); plate.position.copy(under); plate.quaternion.copy(at.quat);
      const h = under.y - 0.12;
      if (h > 0.2) add(root, group(box(0.5, h, 0.5, MT.base, 0, h / 2, 0), box(1.6, 0.14, 1.2, MT.dark, 0, 0.07, 0)), under.x, 0, under.z - 0.1);
    };
    // Axis triad on the floor: X red, Y green, Z blue.
    [[1, 0, 0, 0xf87171], [0, 0, -1, 0x4ade80], [0, 1, 0, 0x60a5fa]].forEach(([x, y, z, c]) => root.add(new THREE.ArrowHelper(new THREE.Vector3(x, y, z), new THREE.Vector3(pick.pos.x - 1.6, 0.2, 1.6), 1.2, c, 0.3, 0.18)));
    nest(pick); if (pick.pos.distanceTo(place.pos) > 0.5) nest(place);
    const parked = add(root, box(W, H, D, MT.work));
    parked.position.copy(place.pos); parked.quaternion.copy(place.quat);

    const span = Math.max(Math.abs(place.pos.x - pick.pos.x), Math.abs(place.pos.z - pick.pos.z));
    rig = { root, lookY: baseY * 0.6, update(s, done) {
      movers.forEach((m) => m.move(s["j" + m.no]));
      tool.userData.set(s.grip);
      const home_ = Object.keys(s).every((key) => key === "name" || key === "grip" || s[key] < 0.02);
      work.visible = !done && (s.grip > 0.5 || home_);
      parked.visible = done;
    } };
    const distance = clamp(Math.max(baseY * 1.5, span * 1.45 + 6), 11, 38);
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

/* Motion Simulator page. The 3D file is read in the browser only; it is never uploaded. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const M = window.H871Motion;
const K = window.H871Kin;
const noProduct = () => ({ nodes: [], events: {}, edited: {}, chosen: false, mu: 0.2 });
const noKin = () => ({ joints: [], actions: {}, edited: {}, off: false, product: noProduct() });
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

const state = { modelName: "", model: null, nodes: new Map(), pathOf: new Map(), unit: 1, records: [], links: {}, carriedBy: {}, pivots: {}, selected: "", orient: [0, 0, 0, 1], moves: [], solo: "", t: 0, playing: false, touched: [], kin: noKin(), notes: {} };

/* ---------- 3D scene ---------- */
const host = $("bs-3d");
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1e6);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
host.appendChild(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
// Eased, bounded wheel zoom: the model can never end up behind the near or past the far plane.
let goal = null, lastZoom = 0;
host.addEventListener("wheel", (e) => {
  e.preventDefault();
  e.stopPropagation();
  const unit = e.deltaMode === 1 ? 30 : e.ctrlKey ? 10 : 1;
  const delta = Math.max(-240, Math.min(240, e.deltaY * unit));
  const from = goal ?? camera.position.distanceTo(controls.target);
  goal = Math.max(controls.minDistance, Math.min(controls.maxDistance, from * Math.exp(delta * 0.0012)));
}, { capture: true, passive: false });
renderer.domElement.addEventListener("pointerdown", () => (goal = null));
renderer.domElement.addEventListener("dblclick", () => { if (state.model) fit(); });
// A lost WebGL context can then be restored without reloading the page.
renderer.domElement.addEventListener("webglcontextlost", (e) => e.preventDefault());
function easeZoom(now) {
  const dt = Math.min(0.05, (now - lastZoom) / 1000);
  lastZoom = now;
  if (goal === null) return;
  const offset = camera.position.clone().sub(controls.target), d = offset.length();
  const next = d + (goal - d) * (1 - Math.exp(-dt * 10));
  camera.position.copy(controls.target).add(offset.setLength(next));
  if (Math.abs(goal - next) < goal / 500) goal = null;
}
scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(1, 2, 1.5);
scene.add(sun);
const axes = new THREE.AxesHelper(1);
scene.add(axes);
const marker = new THREE.Box3Helper(new THREE.Box3(), 0x22d3ee);
marker.visible = false;
scene.add(marker);
const resize = () => {
  const w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return; // a zero size would leave the camera with an invalid aspect
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // browser zoom changes it
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
};
new ResizeObserver(resize).observe(host);
addEventListener("resize", resize);

const HIDDEN = 1; // a layer the camera does not draw; unlike .visible it does not hide children
function fit() {
  state.model.updateMatrixWorld(true);
  const all = new THREE.Box3().setFromObject(state.model), seen = new THREE.Box3();
  state.model.traverse((o) => { if (o.isMesh && o.layers.isEnabled(0)) { o.geometry.computeBoundingBox(); seen.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
  const box = seen.isEmpty() ? all : seen;
  const full = all.getSize(new THREE.Vector3()).length() || 1, size = box.getSize(new THREE.Vector3()).length() || 1, c = box.getCenter(new THREE.Vector3());
  camera.near = full / 2000;
  camera.far = full * 20;
  controls.minDistance = Math.min(full * 0.08, size * 0.5);
  controls.maxDistance = full * 5;
  goal = null;
  camera.updateProjectionMatrix();
  camera.position.copy(c).add(new THREE.Vector3(0.6, 0.45, 0.75).multiplyScalar(size));
  controls.target.copy(c);
  controls.update();
  axes.visible = true;
  axes.scale.setScalar(full * 0.15);
  axes.position.copy(all.min);
}

// Frame a box, keeping the direction the camera looks from.
function lookAt(box) {
  const centre = box.getCenter(new THREE.Vector3()), radius = box.getSize(new THREE.Vector3()).length() / 2;
  const away = camera.position.clone().sub(controls.target).normalize();
  goal = null;
  controls.minDistance = Math.min(controls.minDistance, radius);
  camera.position.copy(centre).addScaledVector(away, (radius / Math.sin((camera.fov * Math.PI) / 360)) * 1.1);
  controls.target.copy(centre);
  controls.update();
}

/* ---------- model ---------- */
function rememberHome() {
  state.model.updateMatrixWorld(true);
  state.nodes.forEach((node) => { node.userData.homeWorld = node.matrixWorld.clone(); delete node.userData.center; });
}
// Turn the whole model; motion axes stay the world X, Y, Z shown in the view.
function applyOrient() {
  state.touched.forEach((node) => { node.matrix.copy(node.userData.home); node.matrix.decompose(node.position, node.quaternion, node.scale); });
  state.touched = [];
  state.model.quaternion.fromArray(state.orient).multiply(state.model.userData.baseQuat);
  rememberHome();
}
function setOrient(next, about) {
  if (!state.model) return;
  if (about) ({ links: state.links, pivots: state.pivots } = M.turnSetup(state.links, state.pivots, about));
  turnJoints(new THREE.Quaternion().fromArray(next).multiply(new THREE.Quaternion().fromArray(state.orient).invert()));
  state.orient = next;
  applyOrient();
  fit();
  $("ms-hits").textContent = "";
  changed();
}
["x", "y", "z"].forEach((a, i) => $("ms-turn-" + a).addEventListener("click", () => {
  const axis = new THREE.Vector3().setComponent(i, 1);
  setOrient(new THREE.Quaternion().setFromAxisAngle(axis, Math.PI / 2).multiply(new THREE.Quaternion().fromArray(state.orient)).normalize().toArray(), a);
}));
$("ms-turn-reset").addEventListener("click", () => {
  // Arbitrary turns are not replayed back onto the links, so warn when there are any.
  if (Object.keys(state.links).length && !confirm("Về hướng gốc của file? Trục X, Y, Z của các liên kết đã nhập giữ nguyên, hãy kiểm tra lại chuyển động.")) return;
  setOrient([0, 0, 0, 1]);
});
$("ms-fit").addEventListener("click", () => { if (state.model) fit(); });

const resetHooks = [], menuHooks = [], treeHooks = [], selectHooks = [];
const reset = () => { state.solo = ""; drafts.clear(); resetHooks.forEach((f) => f()); };

let original = [];
// Paths (names from the top) identify parts in links and saved setups.
function index() {
  state.nodes = new Map();
  state.pathOf = new Map();
  state.model.updateMatrixWorld(true);
  const walk = (node, path) => {
    const used = new Map();
    node.children.forEach((child) => {
      const base = (child.name || child.type).replaceAll("/", "_");
      const n = (used.get(base) || 0) + 1;
      used.set(base, n);
      const p = (path ? path + "/" : "") + base + (n > 1 ? "#" + n : "");
      child.userData.home = child.matrix.clone();
      child.userData.homeWorld = child.matrixWorld.clone();
      delete child.userData.center;
      state.nodes.set(p, child);
      state.pathOf.set(child, p);
      walk(child, p);
    });
  };
  walk(state.model, "");
}
function resetPose() {
  state.touched.forEach((node) => { node.matrix.copy(node.userData.home); node.matrix.decompose(node.position, node.quaternion, node.scale); });
  state.touched = [];
}

/* ---------- moving parts between assemblies ---------- */
// Puts one part under another assembly ("" = top) without changing where it sits in space.
function relocate(from, to) {
  const node = state.nodes.get(from), target = to ? state.nodes.get(to) : state.model;
  if (!node || !target || node.parent === target) return false;
  for (let o = target; o; o = o.parent) if (o === node) return false;
  state.model.updateMatrixWorld(true);
  target.attach(node);
  index();
  return true;
}
function rebuild(moves) {
  resetPose();
  original.forEach(({ node, children }) => children.forEach((child) => node.add(child)));
  original.forEach(({ node, matrix }) => { if (node !== state.model) { node.matrix.copy(matrix); matrix.decompose(node.position, node.quaternion, node.scale); } });
  index();
  state.moves = moves.filter((m) => relocate(m.node, m.to));
}
// Links, pivots and open branches follow their parts to the new paths.
function keepPaths(change) {
  const nodeAt = new Map(state.nodes);
  const result = change();
  const next = (path) => state.pathOf.get(nodeAt.get(path)) || path;
  const rekey = (object, value = (v) => v) => Object.fromEntries(Object.entries(object).map(([k, v]) => [next(k), value(v)]));
  Object.values(state.links).forEach((link) => { if (link.node) link.node = next(link.node); });
  state.carriedBy = rekey(state.carriedBy, next);
  state.pivots = rekey(state.pivots);
  state.kin.joints.forEach((j) => { j.nodes = j.nodes.map(next); if (j.base) j.base = next(j.base); });
  state.kin.product.nodes = state.kin.product.nodes.map(next);
  state.selected = state.selected ? next(state.selected) : "";
  open = new Set([...open].map(next));
  return result;
}
function afterMove(text) {
  if (state.selected) reveal(state.selected);
  $("ms-hits").textContent = "";
  renderTree();
  changed();
  say(text);
}
function movePart(from, to) {
  const name = from.split("/").pop();
  resetPose();
  const done = keepPaths(() => { const ok = relocate(from, to); if (ok) state.moves.push({ node: from, to }); return ok; });
  if (!done) { say("Không chuyển được vào vị trí này.", true); return; }
  if (to) open.add(state.pathOf.get(state.nodes.get(to)) || to);
  afterMove("Đã chuyển " + name + " vào " + (to ? to.split("/").pop() : "cấp trên cùng") + ".");
}
$("ms-undo-move").addEventListener("click", () => {
  if (!state.moves.length) { say("Chưa có lần chuyển nào để hoàn tác."); return; }
  keepPaths(() => rebuild(state.moves.slice(0, -1)));
  afterMove("Đã hoàn tác lần chuyển cuối.");
});

/* ---------- show / hide ---------- */
function meshesOf(path) {
  const out = [];
  (path ? state.nodes.get(path) : state.model)?.traverse((o) => { if (o.isMesh) out.push(o); });
  return out;
}
const show = (meshes, on) => meshes.forEach((o) => o.layers.set(on ? 0 : HIDDEN));
function setVisible(path, on) { show(meshesOf(path), on); renderTree(); showSelection(); }
function isolate(path) { show(meshesOf(""), false); setVisible(path, true); fit(); }
$("ms-show-all").addEventListener("click", () => { if (state.model) { setVisible("", true); fit(); } });
$("ms-hide-all").addEventListener("click", () => { if (state.model) setVisible("", false); });

/* ---------- right-click menu of the tree ---------- */
let cut = "";
const menu = $("ms-menu");
const closeMenu = () => { menu.hidden = true; };
function openMenu(path, x, y) {
  const name = path.split("/").pop();
  menu.textContent = "";
  const item = (text, run, disabled) => {
    const b = el("button", "", text);
    b.type = "button";
    b.disabled = !!disabled;
    b.onclick = () => { closeMenu(); run(); };
    menu.append(b);
  };
  menu.append(el("strong", "", name));
  item("Chỉ hiện chi tiết này", () => isolate(path));
  item("Hiện thêm chi tiết này", () => setVisible(path, true));
  item("Ẩn chi tiết này", () => setVisible(path, false));
  item("Hiện tất cả", () => $("ms-show-all").click());
  item("Ẩn tất cả", () => $("ms-hide-all").click());
  item("Cắt để chuyển cụm", () => { cut = path; say("Đã cắt " + name + ". Chuột phải vào cụm đích và chọn Dán."); });
  item("Dán vào cụm này", () => { const from = cut; cut = ""; movePart(from, path); }, !cut || !state.nodes.has(cut));
  item("Chuyển ra cấp trên cùng", () => movePart(path, ""), !path.includes("/"));
  menuHooks.forEach((f) => f(path, item));
  menu.hidden = false;
  menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + "px";
  menu.style.top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8)) + "px";
  menu.querySelector("button")?.focus();
}
addEventListener("pointerdown", (e) => { if (!menu.contains(e.target)) closeMenu(); });
addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });
addEventListener("scroll", closeMenu, true);

/* ---------- drag and drop in the tree ---------- */
let dragged = "";
function dropTarget(element, path) {
  const allowed = () => dragged && dragged !== path && !(path + "/").startsWith(dragged + "/") && parentOf(dragged) !== path;
  element.addEventListener("dragover", (e) => { if (!allowed()) return; e.preventDefault(); e.stopPropagation(); element.classList.add("drop"); });
  element.addEventListener("dragleave", () => element.classList.remove("drop"));
  element.addEventListener("drop", (e) => { e.preventDefault(); e.stopPropagation(); element.classList.remove("drop"); if (!allowed()) return; const from = dragged; dragged = ""; movePart(from, path); });
}
dropTarget($("ms-drop-top"), "");

function setModel(object, name, unit) {
  if (state.model) {
    scene.remove(state.model);
    state.model.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => m.dispose()); });
  }
  state.model = object;
  state.modelName = name;
  state.orient = [0, 0, 0, 1];
  object.userData.baseQuat = object.quaternion.clone();
  state.moves = [];
  scene.add(object);
  object.updateMatrixWorld(true);
  // Remembered so that moves made in the tree can be undone.
  original = [];
  object.traverse((o) => original.push({ node: o, children: [...o.children], matrix: o.matrix.clone() }));
  index();
  open = state.nodes.size <= 80 ? branches() : new Set();
  if (!open.size) {
    let paths = [...state.nodes.keys()].filter((p) => !p.includes("/"));
    while (paths.length === 1) {
      open.add(paths[0]);
      paths = [...state.nodes.keys()].filter((p) => parentOf(p) === paths[0]);
    }
  }
  const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
  // glTF is in metres by convention, but many CAD exports keep millimetres.
  state.unit = unit || (Math.max(size.x, size.y, size.z) > 50 ? 1 : 0.001);
  $("ms-unit").value = String(state.unit);
  state.links = {}; state.carriedBy = {}; state.pivots = {}; state.touched = []; state.selected = ""; state.kin = noKin();
  showAxis(null);
  picking = null;
  restore();
  // A setup opened from the project bar waits for its 3D file.
  if (pending && name !== "demo") {
    const { data, accept } = pending;
    pending = null;
    if (accept(name)) { load(data); save(); } // so a plain visit later shows the same
  }
  // A new machine with no saved setup gets its kinematic tree built from the names.
  autoDraft();
  reset();
  fit();
  renderAll();
  if (kinOn() && state.records.length) setPlaying(true);
  window.dispatchEvent(new Event("h871-model"));
}

/* ---------- kinematic tree: fixed and moving groups, nested ---------- */
const kinOn = () => state.kin.joints.length > 0;
function autoDraft() {
  if (state.modelName !== "demo" && !state.kin.off && !kinOn() && !Object.values(state.links).some((l) => l.confirmed) && draftJoints()) save();
}
function draftJoints() {
  if (!K || !state.model) return false;
  resetPose();
  state.model.updateMatrixWorld(true);
  const parts = [];
  for (const [path, node] of state.nodes) { const box = boxOf(node); if (box) parts.push({ path, box }); }
  const joints = K.draft(parts);
  if (!joints.some((j) => j.type !== "none")) return false;
  state.kin = { ...noKin(), joints };
  return true;
}
// Operations not edited by hand follow the current chart and tree.
function refreshActions() {
  if (!kinOn()) { state.notes = {}; return; }
  const auto = K.chartActions(state.records, state.kin.joints);
  const actions = {};
  state.records.forEach((r) => {
    // By hand first, then the AI's reading, then the rules; an AI "nothing moves" does not erase a rule.
    const read = K.reading(state.kin.ai, r.key, state.kin.joints);
    const list = state.kin.edited[r.key] ? state.kin.actions[r.key] : read?.actions.length ? read.actions : auto.actions[r.key];
    if (list?.length) actions[r.key] = list;
  });
  // Edited operations of another chart are kept for when it comes back.
  Object.keys(state.kin.edited).forEach((key) => { if (state.kin.actions[key]) actions[key] = state.kin.actions[key]; });
  state.kin.actions = actions;
  state.notes = auto.notes;
  refreshProduct();
  state.kin.joints.forEach((j) => { if (!j.touched && auto.angles[j.id] !== undefined) { j.stroke = auto.angles[j.id]; j.sure = true; } });
}
// A slide or turn direction: picked on the model, or one of the three view axes.
const directionOf = (j) => (j.dir ? new THREE.Vector3(...j.dir).normalize() : AXIS["xyz".indexOf(j.axis)].clone());
const mainAxis = (v) => "xyz"[[0, 1, 2].sort((a, b) => Math.abs(v[b]) - Math.abs(v[a]))[0]];
// The part named as the product, unless the user chose it; its events follow the chart.
const PRODUCT = /s[aả]n[ _.-]*ph[aẩ]m|^[\d._ -]*(product|ph[oô]i)/i;
function refreshProduct() {
  const product = state.kin.product;
  if (!product.chosen) {
    product.nodes = [];
    for (const path of state.nodes.keys()) {
      if (PRODUCT.test(path.split("/").pop().normalize("NFC")) && !product.nodes.some((p) => path.startsWith(p + "/"))) product.nodes.push(path);
    }
  }
  const auto = K.productEvents(state.records, state.kin.joints), events = {};
  state.records.forEach((r) => {
    const read = K.reading(state.kin.ai, r.key, state.kin.joints);
    const steps = K.stepList(product.edited[r.key] ? product.events[r.key] : read?.product.length ? read.product : auto[r.key]).map((step) => {
      // Until a place is picked, a loose product ends in the middle of the unit it goes into.
      if (!K.TRAVELS.includes(step.do) || step.to) return step;
      const joint = state.kin.joints.find((j) => j.id === step.carrier), box = joint && homeBox(joint.nodes);
      return box ? { ...step, to: box.getCenter(new THREE.Vector3()).divideScalar(state.unit).toArray(), guess: true } : step;
    });
    if (steps.length || product.edited[r.key]) events[r.key] = steps;
  });
  Object.keys(product.edited).forEach((key) => { if (product.events[key]) events[key] = events[key] || product.events[key]; });
  product.events = events;
}
// Box of parts in their as-modelled pose, whatever is on screen.
function homeBox(paths) {
  const box = new THREE.Box3();
  paths.forEach((path) => state.nodes.get(path)?.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    const chain = [];
    for (let n = o; n && n !== state.model; n = n.parent) chain.push(n.userData.home);
    const world = state.model.matrixWorld.clone();
    chain.reverse().forEach((m) => world.multiply(m));
    box.union(o.geometry.boundingBox.clone().applyMatrix4(world));
  }));
  return box.isEmpty() ? null : box;
}
/* Where the product is: a list of steps, each of which replaces "how the product moves" from its time on.
   Held or set down, it rides rigidly on its carrier; let go, it stays; loose, it slides or falls to a
   place picked on the model. Up is the view's Y axis. */
const UP = new THREE.Vector3(0, 1, 0);
function productTrack() {
  const { nodes, events } = state.kin.product, home = homeBox(nodes);
  if (!home) return null;
  const centre = home.getCenter(new THREE.Vector3()), size = home.getSize(new THREE.Vector3());
  const carrierAt = (id, time) => {
    const values = K.valuesAt(state.kin.joints, active(), state.kin.actions, time), out = new THREE.Matrix4();
    K.chain(state.kin.joints, id).forEach((c) => out.multiply(jointMatrix(c, values[c.id])));
    return out;
  };
  const split = (m) => {
    const q = new THREE.Quaternion(), p = new THREE.Vector3();
    m.decompose(p, q, new THREE.Vector3());
    return { q, p: centre.clone().applyMatrix4(m) };
  };
  const join = (p, q) => new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z));
  let pose = () => new THREE.Matrix4();
  const track = [];
  K.productTimeline(active(), events).forEach(({ key, index, step, time, seconds }) => {
    const before = pose, carrier = state.kin.joints.some((j) => j.id === step.carrier) ? step.carrier : "";
    const now = before(time);
    let next = null;
    if (step.do === "grab" || step.do === "ride") {
      if (!carrier) return;
      const offset = carrierAt(carrier, time).invert().multiply(now);
      next = (tm) => carrierAt(carrier, tm).multiply(offset);
    } else if (step.do === "release") next = () => now;
    else if (step.to) {
      const from = split(now), base = carrierAt(carrier, time), turn = split(base).q;
      const local = turn.clone().invert().multiply(from.q);
      const goal = new THREE.Vector3(...step.to).multiplyScalar(state.unit);
      if (step.normal) {
        const normal = new THREE.Vector3(...step.normal).normalize();
        // Under a face that carries it, lay the product flat; a steep face only stops it, as it is.
        if (normal.y > 0.5) {
          const up = UP.clone().applyQuaternion(from.q.clone().invert()), a = "xyz".indexOf(mainAxis(up.toArray()));
          const own = new THREE.Vector3().setComponent(a, Math.sign(up.getComponent(a)) || 1);
          local.premultiply(new THREE.Quaternion().setFromUnitVectors(own.applyQuaternion(local), normal));
        }
        // Keep the product outside the face: half its size along the normal away from the picked point.
        const along = normal.clone().applyQuaternion(local.clone().invert());
        goal.addScaledVector(normal, (Math.abs(along.x) * size.x + Math.abs(along.y) * size.y + Math.abs(along.z) * size.z) / 2);
      }
      // The resting place is given in the carrier's as-modelled pose; without one it is a point in space.
      const end = step.normal ? join(goal, local) : base.clone().invert().multiply(join(goal, turn.clone().multiply(local)));
      const rest = (tm) => carrierAt(carrier, tm).multiply(end);
      next = (tm) => {
        const f = seconds > 0 ? Math.max(0, Math.min(1, (tm - time) / seconds)) : 1;
        if (f >= 1) return rest(tm);
        const to = split(rest(tm)), along = step.do === "rest" ? f * f * (3 - 2 * f) : f * f;
        const p = from.p.clone().lerp(to.p, step.do === "fall" ? f : along);
        if (step.do === "fall") p.y = from.p.y + (to.p.y - from.p.y) * along;
        return join(p, from.q.clone().slerp(to.q, along));
      };
      const to = split(rest(time + seconds)).p;
      track.push({ key, index, step, time, seconds, carrier, pose: next, travel: from.p.distanceTo(to) / state.unit, drop: (from.p.y - to.y) / state.unit });
      pose = next;
      return;
    } else return;
    track.push({ key, index, step, time, seconds: 0, carrier, pose: next });
    pose = next;
  });
  // The pose in force at time t is that of the last step begun.
  const at = (t) => {
    let current = null;
    for (const item of track) { if (t < item.time) break; current = item; }
    return current ? current.pose(t) : new THREE.Matrix4();
  };
  return { track, at, carrierAt };
}
const productMatrix = (t) => productTrack()?.at(t);
/* Travel figures of every loose step, and resting faces that get steeper than the friction angle. */
function productReport() {
  const found = productTrack(), out = { travels: [], steep: [] };
  if (!found) return out;
  const limit = K.frictionAngle(state.kin.product.mu), end = M.cycleTime(active());
  found.track.forEach((item, i) => {
    if (!K.TRAVELS.includes(item.step.do)) return;
    out.travels.push({ key: item.key, index: item.index, travel: item.travel, drop: item.drop });
    if (!item.step.normal || item.step.normal[1] <= 0.5) return;
    // While the product rests on the face, look at how far the face tilts.
    const until = found.track[i + 1]?.time ?? end;
    // On arrival, then after each later operation that moves the carrier of the face.
    const arrive = item.time + item.seconds, carried = new Set(K.chain(state.kin.joints, item.carrier).map((c) => c.id));
    const checks = [{ key: item.key, t: arrive }, ...active()
      .filter((r) => r.end > arrive + 1e-6 && r.start < until - 1e-6 && state.kin.actions[r.key]?.some((a) => carried.has(a.joint)))
      .map((r) => ({ key: r.key, t: Math.min(r.end, until) })).sort((a, b) => a.t - b.t)];
    for (const { key, t } of checks) {
      const q = new THREE.Quaternion();
      found.carrierAt(item.carrier, t).decompose(new THREE.Vector3(), q, new THREE.Vector3());
      const tilt = (new THREE.Vector3(...item.step.normal).normalize().applyQuaternion(q).angleTo(UP) * 180) / Math.PI;
      if (tilt > limit + 0.5 && tilt < 120) { out.steep.push({ key, tilt }); break; }
    }
  });
  return out;
}
function poseProduct(t) {
  const world = state.kin.product.nodes.length && productMatrix(t);
  if (!world) return;
  state.kin.product.nodes.forEach((path) => {
    const node = state.nodes.get(path);
    if (!node) return;
    placeNode(node, world.clone().multiply(node.userData.homeWorld));
    state.touched.push(node);
  });
}
// Joint axes and centres are in view coordinates, so they turn with the model.
function turnJoints(q) {
  Object.values(state.kin.product.events).flatMap(K.stepList).forEach((e) => { ['to', 'normal'].forEach((k) => { if (e[k]) e[k] = new THREE.Vector3(...e[k]).applyQuaternion(q).toArray(); }); });
  state.kin.joints.forEach((j) => {
    const turned = directionOf(j).applyQuaternion(q).toArray();
    j.axis = mainAxis(turned);
    const sign = turned["xyz".indexOf(j.axis)] < 0 ? -1 : 1;
    // A picked direction turns as it is; a named axis stays positive and the travel flips instead.
    if (j.dir) j.dir = turned;
    else if (sign < 0) {
      j.stroke = -j.stroke;
      const { min, max } = j;
      if (max !== undefined) j.min = -max; else delete j.min;
      if (min !== undefined) j.max = -min; else delete j.max;
      Object.values(state.kin.actions).flat().forEach((a) => { if (a.joint === j.id && a.value !== undefined) a.value = -a.value; });
    }
    if (j.at) j.at = new THREE.Vector3(...j.at).applyQuaternion(q).toArray();
    j.pivot = new THREE.Vector3(...j.pivot).applyQuaternion(q).toArray().map((v) => Math.round(v * 100) / 100 || 0);
  });
}
function jointMatrix(joint, value) {
  const out = new THREE.Matrix4(), axis = directionOf(joint);
  if (joint.type === "slide") return out.makeTranslation(...axis.multiplyScalar(value * state.unit).toArray());
  if (joint.type !== "rotate") return out;
  const c = joint.pivot.map((v) => v * state.unit);
  return out.makeTranslation(...c)
    .multiply(new THREE.Matrix4().makeRotationAxis(axis, rad(value)))
    .multiply(new THREE.Matrix4().makeTranslation(-c[0], -c[1], -c[2]));
}
function placeNode(node, world) {
  node.parent.updateWorldMatrix(true, false);
  node.matrix.copy(node.parent.matrixWorld).invert().multiply(world);
  node.matrix.decompose(node.position, node.quaternion, node.scale);
  node.updateMatrixWorld(true);
}
// Jog: the pose at the current time with one joint held where the user drags it.
function jog(id, value) {
  setPlaying(false);
  resetPose();
  state.model.updateMatrixWorld(true);
  poseJoints({ ...K.valuesAt(state.kin.joints, active(), state.kin.actions, state.t), [id]: value });
  showSelection();
}
function poseJoints(values) {
  const moved = [];
  state.kin.joints.forEach((joint) => {
    const world = new THREE.Matrix4();
    K.chain(state.kin.joints, joint.id).forEach((c) => world.multiply(jointMatrix(c, values[c.id])));
    joint.nodes.forEach((path) => { if (state.nodes.has(path)) moved.push({ path, world }); });
  });
  moved.sort((a, b) => a.path.split("/").length - b.path.split("/").length);
  followGuide(values);
  state.touched = moved.map((x) => state.nodes.get(x.path));
  moved.forEach(({ path, world }) => placeNode(state.nodes.get(path), world.clone().multiply(state.nodes.get(path).userData.homeWorld)));
}

let pending = null;
// Shows a saved setup now when its file is open (true), otherwise when a file is opened.
function openSaved(data, accept) {
  if (data?.format !== "h871-motion-1") throw new Error("Không phải cấu hình Motion Simulator.");
  if (data.model !== state.modelName) { pending = { data, accept }; return false; }
  pending = null;
  load(data);
  reset();
  autoDraft();
  save();
  fit();
  renderAll();
  return true;
}

const draco = new DRACOLoader().setDecoderPath("https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/");
// A .gltf may point to .bin and texture files; they are served from the files picked together with it.
let companions = new Map(), missing = [];
const manager = new THREE.LoadingManager();
const baseName = (url) => { const last = url.split(/[\\/]/).pop(); try { return decodeURIComponent(last).toLowerCase(); } catch { return last.toLowerCase(); } };
manager.setURLModifier((url) => {
  if (/^(data:|blob:|https:\/\/cdn\.jsdelivr\.net\/)/.test(url)) return url;
  const found = companions.get(baseName(url));
  if (found) return found;
  missing.push(baseName(url));
  return "data:,"; // never fetch a path taken from the model file
});
const loader = new GLTFLoader(manager).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);

/* STEP keeps the CAD assembly names; it is converted in a worker so the page stays responsive. */
function readStep(buffer) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./motion-step-worker.js?v=20261231-fix1", import.meta.url));
    const finish = (fn, value) => { worker.terminate(); fn(value); };
    worker.onmessage = (e) => (e.data.error ? finish(reject, new Error(e.data.error)) : finish(resolve, e.data));
    worker.onerror = (e) => finish(reject, new Error(e.message || "không tải được bộ đọc STEP"));
    worker.postMessage(buffer, [buffer]);
  });
}

function buildStep({ root, meshes }) {
  const materials = new Map();
  const material = (color) => {
    const key = color ? color.join(",") : "";
    if (!materials.has(key)) {
      const m = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.2, roughness: 0.65, side: THREE.DoubleSide });
      if (color) m.color.setRGB(color[0], color[1], color[2], THREE.SRGBColorSpace);
      materials.set(key, m);
    }
    return materials.get(key);
  };
  const mesh = (data, name) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(data.attributes.position.array, 3));
    if (data.attributes.normal) g.setAttribute("normal", new THREE.Float32BufferAttribute(data.attributes.normal.array, 3));
    g.setIndex(data.index.array);
    if (!data.attributes.normal) g.computeVertexNormals();
    const out = new THREE.Mesh(g, material(data.color));
    out.name = name;
    return out;
  };
  const node = (source) => {
    const name = source.name || "";
    const own = source.meshes.map((i) => meshes[i]);
    if (own.length === 1 && !source.children.length) return mesh(own[0], name || own[0].name || "Part");
    const group = new THREE.Group();
    group.name = name || "Assembly";
    own.forEach((data, i) => group.add(mesh(data, data.name || (name || "Part") + "_" + (i + 1))));
    source.children.forEach((child) => group.add(node(child)));
    return group;
  };
  const top = node(root);
  // The scene root is not listed in the tree, so keep a named top assembly as a child of it.
  const scene = new THREE.Group();
  if (!root.name && !root.meshes.length) scene.add(...top.children);
  else scene.add(top);
  return scene;
}

// Picking the same file again must still fire "change"; the name stays visible until then.
$("ms-glb").addEventListener("click", (e) => { e.target.value = ""; });
$("ms-glb").addEventListener("change", (e) => openFiles([...e.target.files]));

let openedFiles = [];
async function openFiles(files) {
  if (!files.length) return false;
  const main = files.filter((f) => /\.(glb|gltf|stp|step)$/i.test(f.name));
  if (main.length !== 1) { say("Chọn đúng một file .step, .glb hoặc .gltf (glTF kèm các file .bin, ảnh nếu có).", true); return false; }
  const file = main[0];
  say("Đang đọc " + file.name + "…", false, true);
  companions = new Map(files.filter((f) => f !== file).map((f) => [f.name.toLowerCase(), URL.createObjectURL(f)]));
  missing = [];
  try {
    const data = await file.arrayBuffer();
    if (/\.gltf$/i.test(file.name)) {
      const json = JSON.parse(new TextDecoder().decode(data));
      const lost = (json.buffers || []).map((b) => b.uri).filter((u) => u && !u.startsWith("data:") && !companions.has(baseName(u)));
      if (lost.length) throw new Error("thiếu file " + lost.map(baseName).join(", ") + ". Hãy chọn cùng lúc file .gltf và các file này.");
    }
    const isStep = /\.(stp|step)$/i.test(file.name);
    if (isStep) say("Đang đọc " + file.name + "… file lớn có thể mất vài phút.", false, true);
    await painted();
    const object = isStep ? buildStep(await readStep(data)) : (await loader.parseAsync(data, "")).scene;
    setPlaying(false);
    state.t = 0;
    if (state.modelName === "demo" && !state.ownChart) state.records = []; // demo operations never carry over, a chosen chart does
    openedFiles = [file, ...files.filter((f) => f !== file)];
    setModel(object, file.name, isStep ? 1 : 0);
    window.H871MotionFiles?.put(file.name, openedFiles);
    say("Đã mở " + file.name + " · " + state.nodes.size + " cụm và chi tiết." + (missing.length ? " Thiếu ảnh: " + [...new Set(missing)].join(", ") + "." : ""));
    return true;
  } catch (err) {
    say("Không mở được file: " + err.message, true);
    return false;
  } finally {
    // Textures finish decoding after parseAsync resolves, so release the URLs a little later.
    const used = [...companions.values()];
    setTimeout(() => used.forEach((u) => URL.revokeObjectURL(u)), 60_000);
  }
}
function fileLine() {
  $("ms-file").textContent = state.modelName && state.modelName !== "demo"
    ? "File 3D đang mở: " + state.modelName + " · Time Chart: " + (state.records.length ? state.records.length + " công đoạn" : "chưa có") : "";
}

/* ---------- animation ---------- */
const AXIS = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const rad = THREE.MathUtils.degToRad;

function pivotOf(path) {
  const node = state.nodes.get(path);
  if (!node.userData.center) {
    // Home centre: transform the current bounding-box centre back to the home pose.
    const c = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
    node.userData.center = c.applyMatrix4(node.matrixWorld.clone().invert()).applyMatrix4(node.userData.homeWorld);
  }
  const off = state.pivots[path] || [0, 0, 0];
  return node.userData.center.clone().add(new THREE.Vector3(...off).multiplyScalar(state.unit));
}

function motionMatrix(path, pose) {
  const p = pose[path], out = new THREE.Matrix4();
  if (!p) return out;
  if (p.turn.some(Boolean)) {
    const c = pivotOf(path), q = new THREE.Quaternion();
    p.turn.forEach((deg, i) => { if (deg) q.premultiply(new THREE.Quaternion().setFromAxisAngle(AXIS[i], rad(deg))); });
    out.makeTranslation(c.x, c.y, c.z)
      .multiply(new THREE.Matrix4().makeRotationFromQuaternion(q))
      .multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  }
  return out.premultiply(new THREE.Matrix4().makeTranslation(...p.move.map((v) => v * state.unit)));
}

const active = () => (state.solo ? state.records.filter((r) => r.mechanism === state.solo) : state.records);
function range() {
  const list = active();
  if (!list.length) return [0, 0];
  return [state.solo ? Math.min(...list.map((r) => r.start)) : 0, M.cycleTime(list)];
}
function setSolo(mechanism) {
  state.solo = mechanism;
  state.t = range()[0];
  applyPose(state.t);
  showTime();
}

function applyPose(t) {
  if (!state.model) return;
  // Return everything moved last frame to its home pose.
  state.touched.forEach((node) => { node.matrix.copy(node.userData.home); node.matrix.decompose(node.position, node.quaternion, node.scale); });
  state.model.updateMatrixWorld(true);
  guide.visible = false;
  if (kinOn()) { state.touched = []; poseJoints(K.valuesAt(state.kin.joints, active(), state.kin.actions, t)); poseProduct(t); showSelection(); return; }
  const pose = M.poseAt(active(), state.links, t);
  const moved = new Set([...Object.keys(pose), ...Object.keys(state.carriedBy)].filter((p) => state.nodes.has(p)));
  const list = [...moved].map((path) => ({ path, chain: M.carryChain(path, state.carriedBy, moved).filter((p) => state.nodes.has(p)) }))
    .sort((a, b) => a.path.split("/").length - b.path.split("/").length);
  state.touched = list.map((x) => state.nodes.get(x.path));
  list.forEach(({ path, chain }) => {
    const node = state.nodes.get(path), world = new THREE.Matrix4();
    [...chain, path].forEach((p) => world.multiply(motionMatrix(p, pose)));
    world.multiply(node.userData.homeWorld);
    node.parent.updateWorldMatrix(true, false);
    node.matrix.copy(node.parent.matrixWorld).invert().multiply(world);
    node.matrix.decompose(node.position, node.quaternion, node.scale);
    node.updateMatrixWorld(true);
  });
  showSelection();
}

function showSelection() {
  const node = state.nodes.get(state.selected);
  marker.visible = !!node;
  if (node) marker.box.setFromObject(node);
}

let last = 0;
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (state.playing) {
    const [from, to] = range(), ahead = dt * Number($("ms-speed").value);
    if (stepping) {
      state.t = Math.min(stepping[1], state.t + ahead);
      if (state.t >= stepping[1]) halt();
    } else state.t = to > from ? from + ((Math.max(from, state.t) - from + ahead) % (to - from)) : from;
    applyPose(state.t);
    showTime();
  }
  easeZoom(now);
  controls.update();
  renderer.render(scene, camera);
});

function showTime() {
  const [from, to] = range();
  $("bs-time").value = to > from ? Math.round(((state.t - from) / (to - from)) * 1000) : 0;
  $("ms-clock").textContent = state.t.toFixed(2) + " / " + to.toFixed(2) + " s" + (state.solo ? " · chỉ " + state.solo : "");
  // In step mode the operations of the step stay marked after it stops at its end.
  const now = active().filter((r) => (segment ? r.start < segment[1] && r.end > segment[0] : state.t >= r.start && state.t < r.end));
  const marks = stops(), index = segment ? marks.indexOf(segment[1]) : -1;
  $("ms-step-no").textContent = index > 0 ? "Bước " + index + "/" + (marks.length - 1) : "";
  $("bs-hud").textContent = now.map((r) => r.mechanism + " · " + r.operation).join("  |  ");
  document.querySelectorAll("#ms-ops .ms-op, #ms-acts .ms-act").forEach((row) => row.classList.toggle("now", now.some((r) => r.key === row.dataset.key)));
}

function setPlaying(on) {
  segment = stepping = null;
  state.playing = on && M.cycleTime(state.records) > 0;
  $("bs-play").textContent = state.playing ? "Pause (tạm dừng)" : "Play (chạy)";
}
/* ---------- one step at a time: from one start or end in the time chart to the next ---------- */
let segment = null, stepping = null; // the step shown; the same while it is running
function stops() {
  const [from, to] = range();
  return [...new Set([from, to, ...active().flatMap((r) => [r.start, r.end])].map((t) => Math.round(t * 1000) / 1000))].filter((t) => t >= from && t <= to).sort((a, b) => a - b);
}
function halt() {
  state.playing = false;
  stepping = null;
  $("bs-play").textContent = "Play (chạy)";
}
function stepForward() {
  const marks = stops();
  if (marks.length < 2) return;
  // Pressed again while a step runs: finish it at once and start the next one.
  let at = stepping ? stepping[1] : state.t;
  let next = marks.find((t) => t > at + 1e-3);
  if (next === undefined) { at = marks[0]; next = marks[1]; }
  setPlaying(true);
  state.t = at;
  segment = stepping = [at, next];
  applyPose(state.t);
  showTime();
}
function stepBack() {
  const marks = stops(), before = marks.filter((t) => t < state.t - 1e-3);
  if (marks.length < 2) return;
  setPlaying(false);
  state.t = before.length ? before[before.length - 1] : marks[0];
  const i = marks.indexOf(state.t);
  segment = i > 0 ? [marks[i - 1], marks[i]] : null;
  applyPose(state.t);
  showTime();
}
$("ms-step-next").addEventListener("click", stepForward);
$("ms-step-prev").addEventListener("click", stepBack);
$("bs-play").addEventListener("click", () => setPlaying(!state.playing));
$("bs-time").addEventListener("input", (e) => { setPlaying(false); const [from, to] = range(); state.t = from + (e.target.value / 1000) * (to - from); applyPose(state.t); showTime(); });
$("ms-unit").addEventListener("change", (e) => { state.unit = Number(e.target.value); changed(); });

/* ---------- selection ---------- */
function select(path) {
  state.selected = path;
  showSelection();
  renderSelected();
  if (path) reveal(path);
  renderTree();
  selectHooks.forEach((f) => f(path));
  const row = $("ms-tree").querySelector("button.on");
  if (row) {
    const box = $("ms-tree").getBoundingClientRect(), at = row.getBoundingClientRect();
    if (at.top < box.top || at.bottom > box.bottom) $("ms-tree").scrollTop += at.top - box.top - box.height / 2;
  }
}

let down = null;
renderer.domElement.addEventListener("pointerdown", (e) => {
  down = [e.clientX, e.clientY];
  // Picked coordinates are those of the as-modelled pose.
  if (picking && state.model) { setPlaying(false); resetPose(); state.model.updateMatrixWorld(true); }
});
renderer.domElement.addEventListener("pointerup", (e) => {
  if (!down || !state.model || e.button !== 0 || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
  const r = renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const hit = ray.intersectObject(state.model, true).find((h) => h.object.layers.isEnabled(0) && h.object.material.visible !== false);
  if (picking) { if (hit) picking(snap(hit, e), hit, e); return; }
  select(hit ? state.pathOf.get(hit.object) || "" : "");
});

/* ---------- snapping: a vertex, or the centre and direction of the clicked face ---------- */
let picking = null;
function hitAt(e) {
  if (!state.model) return null;
  const r = renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  return ray.intersectObject(state.model, true).find((h) => h.object.layers.isEnabled(0) && h.object.material.visible !== false) || null;
}
function setPicking(handler) {
  picking = handler;
  renderer.domElement.style.cursor = handler ? "crosshair" : "";
  if (handler) { setPlaying(false); resetPose(); state.model.updateMatrixWorld(true); }
}
// Everything is returned in view millimetres, with the model in its as-modelled pose.
function snap(hit, event) {
  const mesh = hit.object, g = mesh.geometry, mm = (v) => v.toArray().map((x) => x / state.unit);
  const screen = (v) => { const r = renderer.domElement.getBoundingClientRect(), q = v.clone().project(camera); return Math.hypot(((q.x + 1) / 2) * r.width + r.left - event.clientX, ((1 - q.y) / 2) * r.height + r.top - event.clientY); };
  const corners = [hit.face.a, hit.face.b, hit.face.c].map((i) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, i).applyMatrix4(mesh.matrixWorld));
  const corner = corners.sort((a, b) => screen(a) - screen(b))[0];
  const out = { path: state.pathOf.get(mesh) || "", point: mm(hit.point), vertex: screen(corner) < 14 ? mm(corner) : null, face: null };
  const face = window.H871Pick?.faceAt(g.attributes.position.array, g.index?.array || null, hit.faceIndex);
  if (face) out.face = { type: face.type, center: mm(new THREE.Vector3(...face.center).applyMatrix4(mesh.matrixWorld)), axis: new THREE.Vector3(...face.axis).transformDirection(mesh.matrixWorld).toArray() };
  return out;
}

/* ---------- axis of one joint, drawn over the model ---------- */
const guide = new THREE.Group();
scene.add(guide);
function showAxis(joint) {
  guide.children.forEach((o) => { o.traverse((c) => { c.geometry?.dispose(); c.material?.dispose(); }); });
  guide.clear();
  guide.userData.id = joint?.id || "";
  guide.matrixAutoUpdate = false;
  guide.matrix.identity();
  if (!joint || !state.model || joint.type === "none") return;
  const span = new THREE.Box3().setFromObject(state.model).getSize(new THREE.Vector3()).length() * 0.08;
  const dir = directionOf(joint), at = new THREE.Vector3(...joint.pivot).multiplyScalar(state.unit);
  if (joint.type === "slide") {
    const box = new THREE.Box3();
    joint.nodes.forEach((n) => { if (state.nodes.has(n)) box.expandByObject(state.nodes.get(n)); });
    if (box.isEmpty()) return;
    if (joint.at) at.set(...joint.at).multiplyScalar(state.unit); else box.getCenter(at);
    if (joint.stroke < 0) dir.negate();
  }
  const arrow = new THREE.ArrowHelper(dir, at, span, 0xf43f5e, span * 0.2, span * 0.1);
  arrow.traverse((c) => { if (c.material) { c.material.depthTest = false; c.renderOrder = 10; } });
  const dot = new THREE.Mesh(new THREE.SphereGeometry(span * 0.04, 16, 12), new THREE.MeshBasicMaterial({ color: 0xf43f5e, depthTest: false }));
  dot.position.copy(at);
  dot.renderOrder = 10;
  guide.add(arrow, dot);
  const values = K.valuesAt(state.kin.joints, active(), state.kin.actions, state.t);
  followGuide(values);
}
// The arrow rides on whatever carries its joint.
function followGuide(values) {
  const joint = state.kin.joints.find((j) => j.id === guide.userData.id);
  if (!joint) { guide.visible = false; return; }
  guide.visible = true;
  guide.matrix.identity();
  K.chain(state.kin.joints, joint.id).slice(0, -1).forEach((c) => guide.matrix.multiply(jointMatrix(c, values[c.id])));
  guide.matrixWorldNeedsUpdate = true;
}

function renderSelected() {
  const box = $("ms-selected");
  box.textContent = "";
  if (!state.selected) { box.append(el("p", "ms-hint", "Bấm vào một chi tiết trên mô hình hoặc trong cây cụm để chọn.")); return; }
  const parts = state.selected.split("/");
  box.append(el("strong", "", parts.at(-1)));
  const up = el("button", "back-button", "↑ Lên cụm cha");
  up.type = "button";
  up.disabled = parts.length < 2;
  up.onclick = () => select(parts.slice(0, -1).join("/"));
  box.append(up);
  const carry = el("label", "ms-line", "Đi theo cụm (carried by)");
  const pick = el("select");
  pick.append(new Option("— theo cây CAD —", ""));
  [...new Set(Object.values(state.links).map((l) => l.node))].filter((p) => p && p !== state.selected && state.nodes.has(p))
    .forEach((p) => pick.append(new Option(p.split("/").pop(), p)));
  pick.value = state.carriedBy[state.selected] || "";
  pick.onchange = () => { if (pick.value) state.carriedBy[state.selected] = pick.value; else delete state.carriedBy[state.selected]; changed(); };
  carry.append(pick);
  box.append(carry);
  if (Object.values(state.links).some((l) => l.node === state.selected && l.type === "rotate")) {
    const line = el("label", "ms-line", "Dời tâm quay X / Y / Z (mm), tính từ tâm cụm");
    const off = state.pivots[state.selected] || [0, 0, 0];
    off.forEach((v, i) => {
      const input = el("input");
      input.type = "number";
      input.value = v;
      input.onchange = () => { const next = [...(state.pivots[state.selected] || [0, 0, 0])]; next[i] = Number(input.value) || 0; state.pivots[state.selected] = next; changed(); };
      line.append(input);
    });
    box.append(line);
  }
}

// Collapsible tree with every assembly level; only the branches that are open get drawn.
let open = new Set();
const parentOf = (path) => path.split("/").slice(0, -1).join("/");
const reveal = (path) => { for (let p = parentOf(path); p; p = parentOf(p)) open.add(p); };
const branches = () => new Set([...state.nodes.keys()].map(parentOf).filter(Boolean));

function renderTree() {
  const box = $("ms-tree"), query = $("ms-search").value.trim().toLowerCase(), top = box.scrollTop;
  const hasChildren = branches();
  box.textContent = "";
  let shown = 0;
  for (const [path] of state.nodes) { // insertion order is depth-first
    const parts = path.split("/");
    if (query) { if (!parts.at(-1).toLowerCase().includes(query)) continue; }
    else if (parts.some((_, i) => i && !open.has(parts.slice(0, i).join("/")))) continue;
    if (++shown > 1500) { box.append(el("p", "ms-hint", "Còn nữa: thu gọn bớt hoặc gõ tên để tìm.")); break; }
    const row = el("div", "ms-row");
    row.style.paddingLeft = (query ? 0 : (parts.length - 1) * 14) + "px";
    const toggle = el("button", "ms-toggle", !query && hasChildren.has(path) ? (open.has(path) ? "▾" : "▸") : "");
    toggle.type = "button";
    toggle.disabled = !toggle.textContent;
    toggle.setAttribute("aria-label", "Mở hoặc thu gọn " + parts.at(-1));
    toggle.onclick = () => { if (!open.delete(path)) open.add(path); renderTree(); };
    const name = el("button", path === state.selected ? "on" : "", parts.at(-1));
    name.type = "button";
    name.dataset.path = path;
    name.title = parts.join(" › ");
    name.onclick = () => select(path);
    const eye = el("input");
    eye.type = "checkbox";
    const meshes = meshesOf(path), visible = meshes.filter((o) => o.layers.isEnabled(0)).length;
    eye.checked = !meshes.length || visible === meshes.length;
    eye.indeterminate = visible > 0 && visible < meshes.length;
    eye.disabled = !meshes.length;
    eye.title = "Hiện / ẩn";
    eye.setAttribute("aria-label", "Hiện hoặc ẩn " + parts.at(-1));
    eye.onchange = () => setVisible(path, eye.checked);
    name.draggable = true;
    name.addEventListener("dragstart", (e) => { dragged = path; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", parts.at(-1)); });
    name.addEventListener("dragend", () => { dragged = ""; });
    dropTarget(name, path);
    row.addEventListener("contextmenu", (e) => { e.preventDefault(); openMenu(path, e.clientX || row.getBoundingClientRect().left, e.clientY || row.getBoundingClientRect().bottom); });
    row.append(toggle, eye, name);
    box.append(row);
  }
  box.scrollTop = top;
  treeHooks.forEach((f) => f(box));
}
$("ms-expand").addEventListener("click", () => { open = branches(); renderTree(); });
$("ms-collapse").addEventListener("click", () => { open = new Set(); renderTree(); });
$("ms-search").addEventListener("input", renderTree);

/* ---------- operation links ---------- */
function renderOps() {
  const box = $("ms-ops");
  box.textContent = "";
  if (!state.records.length) { box.append(el("p", "ms-hint", "Chưa có Time Chart. Chọn biểu đồ đã lưu, dán từ Excel hoặc mở mẫu.")); return; }
  state.records.forEach((r) => {
    const link = state.links[r.key] || { node: "", type: "move", axis: "x", value: 0 };
    const row = el("div", "ms-op");
    row.dataset.key = r.key;
    const title = el("div", "ms-op-title");
    title.append(el("strong", "", r.operation), el("small", "", r.mechanism + " · " + r.start + " → " + Number(r.end.toFixed(3)) + " s"));
    if (link.estimated) title.append(el("small", "ms-warn", "≈ ước lượng, cần xác nhận"));
    const attach = el("button", "back-button", link.node ? link.node.split("/").pop() : "Gắn cụm đang chọn");
    attach.type = "button";
    attach.title = link.node ? "Bấm để đổi sang cụm đang chọn, hoặc xem cụm đã gắn" : "Chọn cụm trên mô hình trước";
    attach.onclick = () => {
      if (state.selected && state.selected !== link.node) { const next = { ...link, node: state.selected }; delete next.estimated; delete next.confirmed; state.links[r.key] = next; changed(); }
      else if (link.node) select(link.node);
      else say("Hãy chọn một cụm trên mô hình trước.", true);
    };
    const edit = (field, control) => {
      control.value = link[field];
      control.onchange = () => { const next = { ...link, [field]: field === "value" ? Number(control.value) || 0 : control.value }; delete next.estimated; delete next.confirmed; state.links[r.key] = next; changed(); };
      return control;
    };
    const type = el("select");
    type.append(new Option("Tịnh tiến (mm)", "move"), new Option("Quay (độ)", "rotate"), new Option("Đứng yên", "none"));
    const axis = el("select");
    ["x", "y", "z"].forEach((a) => axis.append(new Option(a.toUpperCase(), a)));
    const value = el("input");
    value.type = "number";
    value.step = "any";
    const clear = el("button", "back-button", "✕");
    clear.type = "button";
    clear.title = "Bỏ liên kết";
    clear.onclick = () => { delete state.links[r.key]; changed(); };
    row.append(title, attach, edit("type", type), edit("axis", axis), edit("value", value), clear);
    box.append(row);
  });
}

$("ms-pair").addEventListener("click", () => {
  // Only operations without a part are filled; what is already linked stays as it is.
  const locked = new Set(Object.keys(state.links).filter((k) => state.links[k].node || state.links[k].type === "none"));
  const { links, filled } = M.completePairs(state.records, state.links, locked);
  state.links = links;
  changed();
  say(filled.length ? "Đã điền " + filled.length + " công đoạn về từ công đoạn đi." : "Không có công đoạn về nào cần điền.");
});

const drafts = new Map(); // comments typed but not sent survive redraws

/* ---------- parts recognised from their code, name and shape ---------- */
const P = window.H871Parts;
function boxOf(node) {
  const b = new THREE.Box3().setFromObject(node);
  return b.isEmpty() ? null : { min: b.min.toArray().map((v) => v / state.unit), max: b.max.toArray().map((v) => v / state.unit) };
}
function recognise() {
  if (!state.model) return [];
  resetPose();
  state.model.updateMatrixWorld(true);
  const out = [];
  for (const [path, node] of state.nodes) {
    // Sub-parts of a recognised actuator are not listed again.
    if (out.some((p) => p.drive && path.startsWith(p.path + "/"))) continue;
    const info = P.readName(path.split("/").pop()), box = info && boxOf(node);
    if (!box) continue;
    const children = node.children.map((c) => ({ name: c.name, box: boxOf(c) })).filter((c) => c.box);
    out.push({ ...info, path, box, drive: !!(info.bore || info.size), dir: P.axisOf(info, box, children) });
  }
  return out;
}
const near = (a, b) => Math.abs(a - b) < 0.5;
// Pivot offset (mm) that puts a part's rotation centre on a shaft or rotary actuator.
function pivotFor(path, part) {
  const node = state.nodes.get(path), keep = state.pivots[path];
  delete state.pivots[path];
  const own = pivotOf(path).divideScalar(state.unit);
  if (keep) state.pivots[path] = keep;
  return [0, 1, 2].map((i) => {
    const along = part.dir && "xyz"[i] === part.dir.axis; // position along the shaft does not matter
    return along ? 0 : Math.round(((part.box.min[i] + part.box.max[i]) / 2 - own.getComponent(i)) * 100) / 100 || 0;
  });
}
function suggestions(g, parts) {
  const node = state.nodes.get(g.node);
  if (!node) return [];
  return P.match(g.node, boxOf(node), g.type, parts).map((part) => {
    const change = [], axis = part.dir?.axis;
    if (part.stroke && g.stroke !== null && !near(g.stroke, part.stroke)) change.push("hành trình " + part.stroke + " mm");
    if (axis && g.axis !== axis && (part.kind !== "cylinder" || part.dir.sign || part.rank < 2)) change.push("trục " + axis.toUpperCase());
    if (part.angle && g.stroke !== null && !near(g.stroke, part.angle)) change.push("góc " + part.angle + "°");
    let pivot = null;
    if (g.type === "rotate") {
      const next = pivotFor(g.node, part), old = state.pivots[g.node] || [0, 0, 0];
      if (next.some((v, i) => !near(v, old[i]))) { pivot = next; change.push("tâm quay"); }
    }
    return { part, change, pivot };
  });
}
function applySuggestion(g, s) {
  const { part, change, pivot } = s;
  if (part.stroke && g.stroke !== null) state.links = M.setStroke(state.links, g.keys, part.stroke);
  if (part.angle && g.stroke !== null) state.links = M.setStroke(state.links, g.keys, part.angle);
  if (change.some((c) => c.startsWith("trục "))) state.links = M.setAxis(state.links, g.keys, part.dir.axis);
  if (pivot) state.pivots[g.node] = pivot;
}
// After an AI trial run: a catalogue code on the moving part itself beats a guess.
function applyPartCodes() {
  const parts = recognise();
  let count = 0;
  M.groupsOf(state.records, state.links).forEach((g) => {
    if (!g.keys.every((k) => state.links[k].estimated && !state.links[k].confirmed)) return;
    const found = suggestions(g, parts).filter((s) => s.part.rank === 0 && s.part.stroke);
    if (found.length !== 1 || !found[0].change.length) return;
    applySuggestion(g, found[0]);
    count += g.keys.length;
  });
  return count;
}
function renderParts(parts) {
  const box = $("ms-parts");
  box.textContent = "";
  $("ms-parts-count").textContent = "Linh kiện nhận ra từ mã và tên (" + parts.length + ")";
  if (!parts.length) box.append(el("p", "ms-hint", "Chưa nhận ra linh kiện nào. Tên trong file 3D cần có mã (ví dụ CDQ2B32-50, MGPM20-50, SC63x100) hoặc chữ rail, ray, shaft, trục, chốt."));
  parts.slice(0, 100).forEach((p) => {
    const b = el("button", "ms-part", P.describe(p));
    b.type = "button";
    b.onclick = () => select(p.path);
    box.append(b);
  });
}
function renderMechanisms() {
  const box = $("ms-mechs");
  box.textContent = "";
  const names = [...new Set(state.records.map((r) => r.mechanism))];
  if (state.solo && !names.includes(state.solo)) state.solo = "";
  $("ms-play-all").disabled = !state.solo;
  if (!names.length) {
    renderParts(recognise()); box.append(el("p", "ms-hint", "Chưa có Time Chart.")); return; }
  const groups = M.groupsOf(state.records, state.links);
  const parts = recognise();
  renderParts(parts);
  const act = (text, run) => { const b = el("button", "back-button", text); b.type = "button"; b.onclick = run; return b; };
  const apply = (links) => { state.links = links; changed(); };
  names.forEach((name) => {
    const ops = state.records.filter((r) => r.mechanism === name), keys = ops.map((r) => r.key);
    const linked = keys.filter((k) => state.links[k]?.node || state.links[k]?.type === "none").length;
    const guessed = keys.filter((k) => state.links[k]?.estimated).length;
    const confirmed = keys.every((k) => state.links[k]?.confirmed);
    const card = el("div", "ms-mech" + (state.solo === name ? " solo" : ""));
    const head = el("div", "ms-mech-head");
    head.append(el("strong", "", name), el("small", confirmed ? "ms-ok" : guessed || linked < keys.length ? "ms-warn" : "ms-hint",
      confirmed ? "✓ đã xác nhận" : linked + "/" + keys.length + " công đoạn đã gắn" + (guessed ? " · " + guessed + " ước lượng" : "")));
    head.append(act("▶ Chạy riêng", () => { setSolo(name); renderMechanisms(); setPlaying(true); }));
    const ok = act("✓ Đúng rồi", () => {
      const next = { ...state.links };
      keys.forEach((k) => { if (next[k]) { next[k] = { ...next[k], confirmed: true }; delete next[k].estimated; } });
      apply(next);
      say("Đã xác nhận " + name + ".");
    });
    ok.disabled = confirmed || linked < keys.length;
    head.append(ok);
    card.append(head);
    groups.filter((g) => g.mechanism === name).forEach((g) => {
      const line = el("div", "ms-group");
      const part = act(g.node.split("/").pop(), () => select(g.node));
      part.title = "Chọn cụm này trên mô hình";
      const flip = act("⇄ Đảo chiều", () => apply(M.reverse(state.links, g.keys)));
      const axis = el("select");
      if (!g.axis) axis.append(new Option("nhiều trục", ""));
      ["x", "y", "z"].forEach((a) => axis.append(new Option("Trục " + a.toUpperCase(), a)));
      axis.value = g.axis;
      axis.onchange = () => { if (axis.value) apply(M.setAxis(state.links, g.keys, axis.value)); };
      const stroke = el("input");
      stroke.type = "number";
      stroke.min = 0;
      stroke.step = "any";
      stroke.value = g.stroke ?? "";
      stroke.placeholder = "nhiều mức";
      stroke.disabled = g.stroke === null;
      stroke.setAttribute("aria-label", (g.type === "move" ? "Hành trình (mm) " : "Góc (độ) ") + name);
      stroke.onchange = () => { if (stroke.value !== "") apply(M.setStroke(state.links, g.keys, Number(stroke.value))); };
      line.append(part, flip, axis, stroke, el("span", "ms-hint", g.type === "move" ? "mm" : "độ"));
      card.append(line);
      suggestions(g, parts).forEach((s) => {
        const hint = el("div", "ms-suggest");
        const name = act(s.part.path.split("/").pop(), () => select(s.part.path));
        name.title = "Chọn linh kiện này trên mô hình";
        hint.append(el("span", "ms-hint", P.describe(s.part) + (s.part.rank === 2 ? " · nằm kề cụm" : "") + (!s.change.length && (s.part.stroke || s.part.dir || g.type === "rotate") ? " · ✓ khớp" : "")), name);
        if (s.change.length) hint.append(act("Áp dụng " + s.change.join(", "), () => { applySuggestion(g, s); changed(); say("Đã lấy " + s.change.join(", ") + " theo " + s.part.code + "."); }));
        card.append(hint);
      });
    });
    const ask = el("div", "ms-ask");
    const input = el("input");
    input.type = "text";
    input.maxLength = 1500;
    input.placeholder = "Nhắn AI sửa cơ cấu này, ví dụ: ty đẩy phải đi theo cả tấm đẩy";
    input.setAttribute("aria-label", "Nhận xét cho " + name);
    input.value = drafts.get(name) || "";
    input.oninput = () => drafts.set(name, input.value);
    const send = () => {
      const text = input.value.trim();
      if (!text) return;
      drafts.delete(name);
      input.value = "";
      window.H871MotionPage.aiFix?.(text, name);
    };
    input.onkeydown = (e) => { if (e.key === "Enter") send(); };
    ask.append(input, act("AI sửa", send));
    card.append(ask);
    box.append(card);
  });
}
$("ms-play-all").addEventListener("click", () => { setSolo(""); renderMechanisms(); setPlaying(true); });

function renderChecks() {
  const box = $("ms-checks");
  box.textContent = "";
  if (!state.records.length || kinOn()) return;
  const list = M.checks(state.records, state.links, state.nodes);
  if (!list.length) box.append(el("p", "ms-ok", "✓ Mọi công đoạn đã gắn cụm, không trùng điều khiển, các cụm về đúng vị trí đầu."));
  list.forEach((c) => box.append(el("p", "ms-" + c.level, c.text)));
  box.append(el("p", "ms-hint", "Chưa kiểm tra va chạm, giới hạn hành trình và tốc độ cơ cấu."));
}

const renderHooks = [];
function renderPanels() { renderSelected(); renderOps(); renderMechanisms(); renderChecks(); renderHooks.forEach((f) => f()); }
function renderAll() { refreshActions(); fileLine(); renderTree(); renderPanels(); applyPose(state.t); showTime(); }
function changed() { refreshActions(); save(); renderPanels(); applyPose(state.t); showTime(); }
// working: shown highlighted with a spinner, here and over the 3D view.
function say(text, bad, working) {
  const m = $("ms-message"), over = $("ms-loading");
  m.textContent = text;
  m.classList.toggle("ms-error", !!bad);
  m.classList.toggle("h871-busy", !!working);
  over.textContent = working ? text : "";
  over.hidden = !working;
}
const painted = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));

/* ---------- save / load ---------- */
const config = () => ({ format: "h871-motion-1", model: state.modelName, unit: state.unit, records: state.records, links: state.links, carriedBy: state.carriedBy, pivots: state.pivots, orient: state.orient, moves: state.moves, kin: state.kin });
const storeKey = () => "h871-motion:" + state.modelName;
function save() { try { localStorage.setItem(storeKey(), JSON.stringify(config())); } catch { /* storage full or blocked */ } }
function load(data) {
  if (data?.format !== "h871-motion-1") throw new Error("Không phải file cấu hình Motion Simulator.");
  state.records = data.records || []; state.links = data.links || {}; state.carriedBy = data.carriedBy || {}; state.pivots = data.pivots || {};
  state.unit = data.unit || state.unit;
  const kin = data.kin || {};
  const product = kin.product || {};
  state.kin = { ...noKin(), ai: kin.ai?.ops ? kin.ai : null, off: !!kin.off, actions: kin.actions || {}, edited: kin.edited || {},
    product: { nodes: Array.isArray(product.nodes) ? product.nodes.filter((n) => typeof n === "string") : [], events: product.events || {}, edited: product.edited || {}, chosen: !!product.chosen, mu: product.mu >= 0 ? product.mu : 0.2 },
    joints: Array.isArray(kin.joints) ? kin.joints.filter((j) => j && typeof j.id === "string" && Array.isArray(j.nodes) && Array.isArray(j.pivot) && "xyz".includes(j.axis)) : [] };
  $("ms-unit").value = String(state.unit);
  state.orient = Array.isArray(data.orient) && data.orient.length === 4 && data.orient.every(Number.isFinite) ? data.orient : [0, 0, 0, 1];
  if (state.model) {
    rebuild(Array.isArray(data.moves) ? data.moves.filter((m) => m && typeof m.node === "string" && typeof m.to === "string") : []);
    applyOrient();
  }
}
function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey()) || "null");
    if (!saved) return;
    // A chart the user has just chosen wins over the one stored with the model.
    const current = state.records;
    load(saved);
    if (current.length) state.records = current;
  } catch { /* ignore broken saved data */ }
}
$("ms-export").addEventListener("click", () => {
  const a = el("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(config(), null, 1)], { type: "application/json" }));
  a.download = (state.modelName.replace(/\.[^.]+$/, "") || "motion") + ".motion.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$("ms-import").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try { load(JSON.parse(await file.text())); fit(); save(); renderAll(); say("Đã nạp cấu hình " + file.name + "."); }
  catch (err) { say(err.message, true); }
  e.target.value = "";
});

function setRecords(records, label) {
  if (!records.length) { say("Không đọc được công đoạn nào (cần Start và Duration).", true); return; }
  state.records = records;
  state.ownChart = true;
  state.t = 0;
  reset();
  changed();
  say("Đã nạp " + records.length + " công đoạn từ " + label + ".");
  if (kinOn()) setPlaying(true);
}
$("ms-paste-use").addEventListener("click", () => setRecords(M.recordsFromText($("ms-paste").value), "nội dung dán"));

async function listCharts() {
  const cfg = window.H871_SUPABASE_CONFIG, pick = $("ms-chart");
  if (!cfg?.url || !window.supabase?.createClient) return;
  const client = window.supabase.createClient(cfg.url, cfg.anonKey);
  const { data: session } = await client.auth.getSession();
  if (!session?.session) { pick.options[0].text = "Đăng nhập H871 để chọn Time Chart đã lưu"; return; }
  const { data, error } = await client.from("project_cycle_time_charts").select("id,title,project_id").order("updated_at", { ascending: false });
  if (error) { pick.options[0].text = "Không tải được danh sách Time Chart"; return; }
  pick.options[0].text = data.length ? "— chọn Time Chart đã lưu —" : "Chưa có Time Chart nào";
  data.forEach((c) => { const option = new Option(c.title, c.id); option.dataset.project = c.project_id || ""; pick.append(option); });
  pick.disabled = !data.length;
  window.dispatchEvent(new Event("h871-charts"));
  pick.addEventListener("change", async () => {
    if (!pick.value) return;
    say("Đang mở Time Chart…", false, true);
    const res = await client.from("project_cycle_time_charts").select("title,chart_data").eq("id", pick.value).maybeSingle();
    if (res.error || !res.data) { say("Không mở được Time Chart này.", true); return; }
    say("");
    setRecords(M.recordsFromChart(res.data.chart_data), res.data.title);
  });
}

/* ---------- demo cell: door cylinder, pusher, rotary arm ---------- */
function demo() {
  openedFiles = [];
  state.ownChart = false;
  const root = new THREE.Group();
  const box = (name, size, at, color, parent = root) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.6 }));
    mesh.name = name;
    mesh.position.set(...at);
    parent.add(mesh);
    return mesh;
  };
  const group = (name) => { const g = new THREE.Group(); g.name = name; root.add(g); return g; };
  box("Base", [600, 20, 360], [0, -10, 0], 0x475569);
  const pusher = group("Pusher");
  box("Pusher_body", [120, 50, 60], [-220, 35, 0], 0x94a3b8, pusher);
  const rod = box("Pusher_rod", [130, 16, 16], [-135, 35, 0], 0xe2e8f0, pusher);
  box("Pusher_plate", [12, 50, 70], [71, 0, 0], 0x22d3ee, rod);
  const door = group("Door");
  box("Door_panel", [16, 160, 150], [90, 90, -90], 0xf59e0b, door);
  const rotary = group("Rotary");
  box("Rotary_base", [70, 60, 70], [190, 30, 60], 0x94a3b8, rotary);
  const arm = box("Rotary_arm", [150, 16, 30], [135, 70, 60], 0xa78bfa, rotary);
  box("Gripper", [30, 40, 40], [-70, -10, 0], 0x34d399, arm);
  state.records = [];
  setModel(root, "demo");
  state.records = M.recordsFromText("Door\tOpen\t0\t1\nPusher\tForward\t1\t1.5\nRotary\tSwing to chute\t2.5\t1.2\nPusher\tBack\t2.6\t1\nRotary\tReturn\t4\t1.2\nDoor\tClose\t5.2\t1");
  const set = (i, node, type, axis, value) => { state.links[state.records[i].key] = { node, type, axis, value }; };
  state.links = {}; state.carriedBy = {}; state.pivots = { "Rotary/Rotary_arm": [55, 0, 0] };
  set(0, "Door/Door_panel", "move", "y", 150);
  set(1, "Pusher/Pusher_rod", "move", "x", 90);
  set(2, "Rotary/Rotary_arm", "rotate", "y", -90);
  set(3, "Pusher/Pusher_rod", "move", "x", -90);
  set(4, "Rotary/Rotary_arm", "rotate", "y", 90);
  set(5, "Door/Door_panel", "move", "y", -150);
  state.t = 0;
  renderAll();
  setPlaying(true);
  window.dispatchEvent(new Event("h871-model"));
  say("Đang chạy cụm mẫu: cửa, xylanh đẩy, tay quay.");
}
$("ms-demo").addEventListener("click", demo);

// The saved operations are worth seeing even before the 3D file is there.
function showSavedChart(data) {
  setPlaying(false);
  state.records = data.records || [];
  state.ownChart = true;
  state.links = {};
  state.t = 0;
  reset();
  renderAll();
}

window.H871MotionPage = { state, M, openSaved, openFiles, showSavedChart, files: () => openedFiles, say, recognise, applyPartCodes, fit, setPlaying, setSolo, renderMechanisms, layoutKey: () => JSON.stringify([state.orient, state.moves]), applyPose, changed, showTime, select, load, config, onReset: (f) => resetHooks.push(f), rules: () => K.chartActions(state.records, state.kin.joints).actions, onRender: (f) => renderHooks.push(f), kinOn, homeBox, productReport, draftJoints, boxOf, resetPose, jog, setPicking, showAxis, directionOf, mainAxis, scene, camera, canvas: renderer.domElement, lookAt, target: () => controls.target.toArray(), hitAt, renderTree, onMenu: (f) => menuHooks.push(f), onTree: (f) => treeHooks.push(f), onSelect: (f) => selectHooks.push(f) };
demo();
// The page starts clean; the last file of this browser opens only when asked for.
window.H871MotionFiles?.last().then((files) => {
  if (!files) return;
  const again = $("ms-reopen");
  again.textContent = "↻ Mở lại file gần nhất: " + files[0].name;
  again.hidden = false;
  again.onclick = () => openFiles(files);
});
listCharts().catch(() => { $("ms-chart").options[0].text = "Không kết nối được để tải Time Chart"; });

/* Setting up one mechanism on the model: choose the moving group and its fixed base in the tree,
 * then click a face, edge or circle to give the direction or the rotation centre. */
import * as THREE from "three";

const page = window.H871MotionPage;
const K = window.H871Kin;
const P = window.H871Pick;
const { state } = page;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const button = (text, onclick, cls) => { const b = el("button", cls || "back-button", text); b.type = "button"; b.onclick = onclick; return b; };
const leaf = (path) => (path ? path.split("/").pop() : "Khung máy (đứng yên)");
const round = (v) => Math.round(v * 100) / 100 || 0;

let pending = ""; // moving group waiting for its base
let session = null; // { id, snapshot, typed, note }

const joints = () => state.kin.joints;
const current = () => session && joints().find((j) => j.id === session.id);
function ownerOf(path) {
  for (let p = path; p; p = p.split("/").slice(0, -1).join("/")) {
    const joint = joints().find((j) => j.nodes.includes(p));
    if (joint) return joint;
  }
  return null;
}
// A mechanism rides on whatever moves its base, whichever was set up first.
function relink() {
  joints().forEach((j) => {
    if (j.base === undefined) return;
    const owner = ownerOf(j.base);
    j.parent = owner && K.canCarry(joints(), j.id, owner.id) ? owner.id : "";
  });
}
function centreOf(path) {
  page.resetPose();
  const node = state.nodes.get(path), box = node && page.boxOf(node);
  return box ? box.min.map((v, i) => round((v + box.max[i]) / 2)) : [0, 0, 0];
}

/* ---------- drawing: hover preview and the line between a mechanism and its base ---------- */
const preview = new THREE.Group(), link = new THREE.Group();
page.scene.add(preview, link);
function clear(group) {
  group.traverse((o) => { if (o !== group) { o.geometry?.dispose(); o.material?.dispose?.(); } });
  group.clear();
}
const onTop = (object) => { object.traverse((o) => { if (o.material) { o.material.depthTest = false; o.renderOrder = 11; } }); return object; };
// Markers keep about the same size on screen however far the view is.
const span = (at) => page.camera.position.distanceTo(at) * 0.1;
const dotAt = (at, color, size) => { const m = new THREE.Mesh(new THREE.SphereGeometry(size, 14, 10), new THREE.MeshBasicMaterial({ color })); m.position.copy(at); return onTop(m); };

function showLink(joint) {
  clear(link);
  if (!joint || !state.model) return;
  const boxOf = (paths) => { const box = new THREE.Box3(); paths.forEach((p) => { if (state.nodes.has(p)) box.expandByObject(state.nodes.get(p)); }); return box; };
  const moving = boxOf(joint.nodes), base = boxOf(joint.base ? [joint.base] : []);
  if (moving.isEmpty()) return;
  link.add(onTop(new THREE.Box3Helper(moving, 0xf59e0b)));
  if (base.isEmpty()) return;
  const a = moving.getCenter(new THREE.Vector3()), b = base.getCenter(new THREE.Vector3());
  link.add(onTop(new THREE.Box3Helper(base, 0x3b82f6)), onTop(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: 0xfacc15 }))),
    dotAt(a, 0xf59e0b, span(a) * 0.07), dotAt(b, 0x3b82f6, span(b) * 0.07));
}

/* ---------- what is under the cursor ---------- */
const topologies = new WeakMap();
function featureAt(event) {
  const hit = page.hitAt(event);
  if (!hit) return null;
  const mesh = hit.object, g = mesh.geometry;
  if (!topologies.has(g)) topologies.set(g, P.topology(g.attributes.position.array, g.index?.array || null));
  const topo = topologies.get(g), face = P.faceOf(topo, hit.faceIndex);
  if (!face) return null;
  // An edge is taken when the cursor is within a few pixels of it.
  const local = mesh.worldToLocal(hit.point.clone());
  const scale = mesh.getWorldScale(new THREE.Vector3()).x || 1;
  const pixel = (2 * Math.tan(THREE.MathUtils.degToRad(page.camera.fov / 2)) * hit.distance) / page.canvas.clientHeight;
  const edge = P.edgeAt(topo, face, local.toArray(), (8 * pixel) / scale);
  const found = edge || face;
  const world = (p) => new THREE.Vector3(...p).applyMatrix4(mesh.matrixWorld);
  const axis = new THREE.Vector3(...found.axis).transformDirection(mesh.matrixWorld);
  // Arrows leave the surface towards the viewer.
  if (axis.dot(page.camera.getWorldDirection(new THREE.Vector3())) > 0) axis.negate();
  const kind = edge ? (edge.type === "line" ? "edge" : "circle") : face.type === "cylinder" ? "cylinder" : face.round ? "disc" : "face";
  return { kind, center: world(found.center), axis, mesh, world, face, edge };
}
const NAMES = { edge: "Cạnh thẳng: hướng song song với cạnh", circle: "Đường tròn: tâm quay", cylinder: "Mặt trụ: trục quay", disc: "Mặt tròn: tâm quay", face: "Mặt phẳng: hướng vuông góc với mặt" };

function drawPreview(f) {
  clear(preview);
  if (!f) return;
  const size = span(f.center);
  if (f.edge) {
    preview.add(onTop(new THREE.Line(new THREE.BufferGeometry().setFromPoints(f.edge.points.map(f.world)), new THREE.LineBasicMaterial({ color: 0xfacc15 }))));
  } else {
    const g = new THREE.BufferGeometry().setFromPoints(f.face.triangles.flat().map(f.world));
    preview.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })));
  }
  preview.add(dotAt(f.center, 0xfacc15, size * 0.05), onTop(new THREE.ArrowHelper(f.axis, f.center, size, 0xfacc15, size * 0.22, size * 0.12)));
}
let hover = null, queued = false;
page.canvas.addEventListener("pointermove", (e) => {
  if (!session || e.buttons) return;
  hover = e;
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    if (!session) return;
    const f = featureAt(hover);
    drawPreview(f);
    $("ms-setup-hover").textContent = f ? NAMES[f.kind] : "Đưa chuột lên mặt, cạnh hoặc đường tròn.";
  });
});
page.canvas.addEventListener("pointerleave", () => clear(preview));

/* ---------- applying a picked feature ---------- */
function setType(joint, type) {
  if (joint.type === type) return;
  joint.type = type;
  joint.stroke = type === "rotate" ? 90 : 50;
  delete joint.min;
  delete joint.max;
}
function use(f) {
  const joint = current();
  if (!joint || !f) return;
  const turns = f.kind === "circle" || f.kind === "cylinder" || f.kind === "disc";
  // The feature decides the kind of motion, until the user has chosen one.
  if (!session.typed && f.kind !== "none") setType(joint, turns ? "rotate" : "slide");
  const v = f.axis.toArray(), main = page.mainAxis(v);
  joint.axis = main;
  if (v["xyz".indexOf(main)] > 0.999) delete joint.dir; else joint.dir = v;
  const at = f.center.toArray().map((x) => round(x / state.unit));
  if (joint.type === "rotate") joint.pivot = at; else joint.at = at;
  joint.sure = true;
  session.note = NAMES[f.kind];
  refresh();
}

/* ---------- the panel beside the 3D view ---------- */
function refresh() {
  page.changed();
  page.renderTree();
  const joint = current();
  page.showAxis(joint);
  showLink(joint);
  renderPanel();
}
function number(value, onchange, label) {
  const i = el("input");
  i.type = "number";
  i.step = "any";
  i.value = value;
  i.setAttribute("aria-label", label);
  i.onchange = () => { onchange(Number(i.value) || 0); refresh(); };
  return i;
}
function renderPanel() {
  const box = $("ms-setup"), joint = current();
  box.textContent = "";
  box.hidden = !joint;
  box.parentElement.classList.toggle("setup", !!joint);
  if (!joint) return;
  const row = (...items) => { const r = el("div", "ms-jrow"); r.append(...items); return r; };
  const name = el("input");
  name.type = "text";
  name.value = joint.name;
  name.setAttribute("aria-label", "Tên cơ cấu");
  name.onchange = () => { joint.name = name.value.trim() || joint.name; refresh(); };
  const type = el("select");
  [["slide", "Tịnh tiến"], ["rotate", "Xoay"]].forEach(([v, t]) => type.append(new Option(t, v)));
  if (joint.type === "none") type.append(new Option("Chưa rõ", "none"));
  type.value = joint.type;
  type.setAttribute("aria-label", "Dạng chuyển động");
  type.onchange = () => { session.typed = true; setType(joint, type.value); if (type.value === "rotate" && !joint.pivot.some(Boolean)) joint.pivot = joint.at || centreOf(joint.nodes[0]); refresh(); };

  box.append(el("h3", "", "Thiết lập cơ cấu"), name,
    row(el("span", "ms-tag moving", "Di chuyển"), el("span", "", joint.nodes.map(leaf).join(", "))),
    row(el("span", "ms-tag base", "Gốc"), el("span", "", leaf(joint.base ?? "")), button("Đổi", () => choose(joint.nodes[0], true))),
    row(el("span", "ms-hint", "Dạng"), type));
  const help = el("div", "ms-setup-pick");
  help.append(el("strong", "", "Bấm trên mô hình để lấy hướng"),
    el("small", "ms-hint", "Mặt phẳng: hướng vuông góc mặt · Cạnh: hướng theo cạnh · Đường tròn, mặt tròn, mặt trụ: tâm quay."));
  const hovering = el("small", "ms-ok", "Đưa chuột lên mặt, cạnh hoặc đường tròn.");
  hovering.id = "ms-setup-hover";
  help.append(hovering);
  if (session.note) help.append(el("small", "", "Đã chọn: " + session.note));
  box.append(help);

  if (joint.type !== "none") {
    const unit = joint.type === "rotate" ? "độ" : "mm", [min, max] = K.limits(joint);
    const range = (lo, hi) => { joint.min = Math.min(lo, hi); joint.max = Math.max(lo, hi); joint.stroke = Math.abs(joint.max) >= Math.abs(joint.min) ? joint.max : joint.min; };
    const axis = el("select");
    ["x", "y", "z"].forEach((a) => axis.append(new Option("Trục " + a.toUpperCase(), a)));
    if (joint.dir) axis.append(new Option("Theo mặt/cạnh đã chọn", "picked"));
    axis.value = joint.dir ? "picked" : joint.axis;
    axis.setAttribute("aria-label", "Hướng");
    axis.onchange = () => { if (axis.value !== "picked") { delete joint.dir; joint.axis = axis.value; refresh(); } };
    box.append(row(el("span", "ms-hint", "Hướng"), axis, button("⇄ Đảo chiều", () => {
      joint.stroke = -joint.stroke;
      joint.min = -max;
      joint.max = -min;
      refresh();
    })));
    if (joint.type === "rotate") box.append(el("span", "ms-hint", "Tâm quay X / Y / Z (mm)"), row(...joint.pivot.map((v, i) => number(v, (n) => { joint.pivot[i] = n; }, "Tâm " + "XYZ"[i]))));
    box.append(row(el("span", "ms-hint", "Hành trình từ"), number(min, (v) => range(v, max), "Giới hạn dưới"), el("span", "ms-hint", "đến"), number(max, (v) => range(min, v), "Giới hạn trên"), el("span", "ms-hint", unit)));
    const slider = el("input"), shown = el("span", "ms-hint", "0 " + unit);
    slider.type = "range";
    slider.min = min;
    slider.max = max;
    slider.step = "any";
    slider.value = 0;
    slider.setAttribute("aria-label", "Kéo thử");
    slider.oninput = () => { page.jog(joint.id, Number(slider.value)); shown.textContent = round(Number(slider.value)) + " " + unit; };
    box.append(row(el("span", "ms-hint", "Kéo thử"), slider, shown));
  }
  const actions = row(button("✓ Accept (lưu)", accept, "sheet-btn primary"), button("Huỷ", cancel));
  actions.classList.add("ms-setup-actions");
  box.append(actions);
}

/* ---------- the flow ---------- */
function open(moving, base) {
  if (session) cancel();
  if (state.modelName === "demo") { page.say("Hãy mở file 3D của bạn trước.", true); return; }
  pending = "";
  const snapshot = JSON.stringify(state.kin);
  let joint = joints().find((j) => j.nodes.includes(moving));
  if (!joint) {
    let n = 1;
    while (joints().some((j) => j.id === "u" + n)) n++;
    joint = { id: "u" + n, name: leaf(moving), path: moving, parent: "", nodes: [moving], type: "slide", axis: "x", stroke: 50, pivot: [0, 0, 0], sure: false, why: "Thiết lập trên cây" };
    joints().push(joint);
  }
  joint.touched = true;
  if (base !== undefined) joint.base = base;
  else if (joint.base === undefined) joint.base = joints().find((j) => j.id === joint.parent)?.nodes[0] || "";
  state.kin.off = false;
  relink();
  session = { id: joint.id, snapshot, typed: false, note: "" };
  state.t = 0;
  page.setPlaying(false);
  page.setPicking((spot, hit, event) => use(featureAt(event)));
  refresh();
  page.say("Bấm vào mặt, cạnh hoặc đường tròn trên mô hình để lấy hướng, rồi bấm Accept.");
  $("bs-3d").scrollIntoView({ block: "nearest", behavior: "smooth" });
}
function close() {
  session = null;
  page.setPicking(null);
  page.showAxis(null);
  clear(preview);
  clear(link);
  renderPanel();
}
function accept() {
  relink();
  const name = current()?.name;
  close();
  page.changed();
  page.renderTree();
  page.say("Đã lưu cơ cấu " + name + " vào bảng thông số bên dưới.");
}
function cancel() {
  if (!session) return;
  state.kin = JSON.parse(session.snapshot);
  close();
  page.changed();
  page.renderTree();
  page.say("Đã huỷ thiết lập.");
}

// Waits for the base: a click in the tree or on the model, or the frame button.
function choose(moving, keep) {
  if (!keep && session) cancel();
  pending = moving;
  const message = $("ms-choose");
  message.textContent = "";
  message.hidden = false;
  message.append(el("span", "", "Cụm di chuyển: " + leaf(moving) + ". Bấm vào gốc cố định trong cây hoặc trên mô hình."),
    button("Gốc là khung máy", () => picked("")), button("Thôi", () => { done(); if (session) resume(); }));
  page.setPicking((spot) => picked(spot.path));
}
const done = () => { pending = ""; $("ms-choose").hidden = true; page.setPicking(null); };
const resume = () => page.setPicking((spot, hit, event) => use(featureAt(event)));
function picked(base) {
  const moving = pending;
  if (base && (base === moving || base.startsWith(moving + "/"))) { page.say("Gốc cố định không thể là chính cụm di chuyển hay chi tiết bên trong nó.", true); return; }
  done();
  if (session) {
    const joint = current();
    joint.base = base;
    relink();
    resume();
    refresh();
  } else open(moving, base);
}

page.onSelect((path) => { if (pending && path) picked(path); });
page.onMenu((path, item) => {
  if (state.modelName === "demo") return;
  item("⚙ Đặt làm cụm di chuyển…", () => choose(path));
  if (pending) item("⚓ Làm gốc cố định cho " + leaf(pending), () => picked(path), path === pending || path.startsWith(pending + "/"));
});
// Badges in the tree show which groups move and what they are measured from.
page.onTree((tree) => {
  tree.querySelectorAll("button[data-path]").forEach((b) => {
    const path = b.dataset.path, moving = joints().find((j) => j.nodes.includes(path)), used = joints().filter((j) => j.base === path);
    if (moving) {
      const tag = el("span", "ms-tag moving", "di chuyển → " + leaf(moving.base ?? joints().find((j) => j.id === moving.parent)?.nodes[0] ?? ""));
      b.append(tag);
    }
    if (used.length) b.append(el("span", "ms-tag base", "⚓ gốc của " + used.map((j) => j.name).join(", ")));
  });
});
page.onReset(() => { if (session) { session = null; page.setPicking(null); clear(preview); clear(link); renderPanel(); } pending = ""; $("ms-choose").hidden = true; });
addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (pending) { done(); if (session) resume(); } else if (session) cancel(); });

window.H871MotionSetup = { open, choose, showLink, active: () => !!session };

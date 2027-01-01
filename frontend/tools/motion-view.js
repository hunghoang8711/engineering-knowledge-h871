/* Motion Simulator: look at one moving unit at a time. The rest is faded or hidden by swapping materials,
   so the show / hide state of the tree is left alone. */
import * as THREE from "three";
const page = window.H871MotionPage;
const K = window.H871Kin;
const { state } = page;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const leaf = (path) => path.split("/").pop();

const view = { checked: new Set(), rest: "ghost", product: true, model: null };
const ghost = new THREE.MeshStandardMaterial({ color: 0x64748b, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide });
const gone = new THREE.MeshBasicMaterial({ visible: false });

const meshesUnder = (paths) => {
  const out = new Set();
  paths.forEach((p) => state.nodes.get(p)?.traverse((o) => { if (o.isMesh) out.add(o); }));
  return out;
};

// What can be looked at: whole assemblies that hold a mechanism, then each moving group on its own.
export function units() {
  const out = [];
  if (page.kinOn()) {
    const joints = state.kin.joints.filter((j) => !j.jaw && j.type !== "none");
    const tops = new Set(joints.map((j) => K.chain(state.kin.joints, j.id)[0].path.split("/").slice(0, 2).join("/")));
    tops.forEach((top) => out.push({ id: "a:" + top, name: leaf(top), paths: [top] }));
    joints.forEach((j) => {
      const carried = state.kin.joints.filter((k) => K.chain(state.kin.joints, k.id).some((c) => c.id === j.id));
      out.push({ id: j.id, name: j.name, sub: true, paths: carried.flatMap((k) => k.nodes) });
    });
  } else {
    const byName = new Map();
    state.records.forEach((r) => {
      const node = state.links[r.key]?.node;
      if (!node || !state.nodes.has(node)) return;
      if (!byName.has(r.mechanism)) byName.set(r.mechanism, new Set());
      byName.get(r.mechanism).add(node);
    });
    byName.forEach((paths, name) => out.push({ id: "m:" + name, name, paths: [...paths] }));
  }
  return out;
}
export const productMeshes = () => meshesUnder(page.kinOn() ? state.kin.product.nodes : []);
export function unitMeshes(unit) {
  const product = productMeshes();
  return new Set([...meshesUnder(unit.paths)].filter((m) => !product.has(m)));
}
export const viewState = () => ({ checked: [...view.checked], rest: view.rest, product: view.product });

function apply() {
  if (!state.model) return [];
  const list = units();
  view.checked.forEach((id) => { if (!list.some((u) => u.id === id)) view.checked.delete(id); });
  const chosen = new Set();
  list.filter((u) => view.checked.has(u.id)).forEach((u) => unitMeshes(u).forEach((m) => chosen.add(m)));
  const framed = [...chosen];
  if (chosen.size && view.product) productMeshes().forEach((m) => chosen.add(m));
  state.model.traverse((o) => {
    if (!o.isMesh) return;
    o.userData.solid ||= o.material;
    o.material = !view.checked.size || chosen.has(o) ? o.userData.solid : view.rest === "hide" ? gone : ghost;
  });
  return framed;
}
// Frame the chosen parts, keeping the direction the user is looking from.
function frame(meshes) {
  if (!meshes.length) { page.fit(); return; }
  state.model.updateMatrixWorld(true);
  const box = new THREE.Box3();
  meshes.forEach((m) => { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); });
  page.lookAt(box);
}

function render() {
  if (view.model !== state.model) { view.model = state.model; view.checked.clear(); }
  apply();
  const panel = $("ms-view");
  if (panel.hidden) return;
  panel.textContent = "";
  panel.append(el("strong", "", "Xem theo cụm"));
  const list = units();
  const tick = (text, checked, onchange, sub) => {
    const row = el("label", sub ? "ms-view-row sub" : "ms-view-row"), box = el("input");
    box.type = "checkbox";
    box.checked = checked;
    box.onchange = () => onchange(box.checked);
    row.append(box, el("span", "", text));
    return row;
  };
  const choose = () => { const meshes = apply(); render(); frame(meshes); };
  if (!list.length) panel.append(el("small", "ms-hint", "Chưa có cụm chuyển động. Hãy mở file 3D và dựng cơ cấu trước."));
  list.forEach((u) => panel.append(tick(u.name, view.checked.has(u.id), (on) => { view.checked[on ? "add" : "delete"](u.id); choose(); }, u.sub)));
  const rest = el("select");
  rest.setAttribute("aria-label", "Phần còn lại");
  [["ghost", "Phần còn lại: làm mờ"], ["hide", "Phần còn lại: ẩn"]].forEach(([v, t]) => rest.add(new Option(t, v, false, v === view.rest)));
  rest.onchange = () => { view.rest = rest.value; apply(); };
  panel.append(rest);
  if (page.kinOn() && state.kin.product.nodes.length) panel.append(tick("Luôn hiện sản phẩm", view.product, (on) => { view.product = on; apply(); }));
  const all = el("button", "back-button", "Bỏ lọc cụm");
  all.type = "button";
  all.onclick = () => { view.checked.clear(); choose(); };
  panel.append(all);
}
$("ms-view-open").addEventListener("click", () => { $("ms-view").hidden = !$("ms-view").hidden; render(); });
page.onRender(render);
page.onReset(() => { view.checked.clear(); $("ms-view").hidden = true; });

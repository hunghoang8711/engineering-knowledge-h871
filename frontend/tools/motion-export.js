/* Motion Simulator: save the simulation as one HTML file that plays on its own, without a network.
   The motion is recorded frame by frame, so the file needs no mechanism logic, only the meshes, one
   track per moving group and a small viewer. */
import * as THREE from "three";
import { units, unitMeshes, productMeshes, viewState } from "./motion-view.js?v=20270101-view1";
const page = window.H871MotionPage;
const { state, M } = page;
const $ = (id) => document.getElementById(id);
const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js";
const RATE = 30; // recorded frames per second

function record() {
  const cycle = M.cycleTime(state.records), count = cycle > 0 ? Math.min(3600, Math.ceil(cycle * RATE) + 1) : 1;
  const meshes = [];
  state.model.traverse((o) => { if (o.isMesh && o.layers.isEnabled(0)) meshes.push(o); });
  const frames = meshes.map(() => []);
  for (let i = 0; i < count; i++) {
    page.applyPose(count > 1 ? (i * cycle) / (count - 1) : 0);
    state.model.updateMatrixWorld(true);
    meshes.forEach((m, n) => frames[n].push(m.matrixWorld.clone()));
  }

  const chunks = [];
  let offset = 0;
  const put = (array) => {
    const at = offset, bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength), pad = (4 - (bytes.length % 4)) % 4;
    chunks.push(bytes, new Uint8Array(pad));
    offset += bytes.length + pad;
    return at;
  };
  const tracks = [], seen = new Map(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  const list = meshes.map((mesh, n) => {
    const first = frames[n][0], back = first.clone().invert(), data = new Float32Array(count * 7);
    let moves = false;
    frames[n].forEach((now, i) => {
      now.clone().multiply(back).decompose(p, q, s);
      data.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w], i * 7);
      if (p.length() > 1e-6 * state.unit || Math.abs(q.w) < 0.9999999) moves = true;
    });
    let track = -1;
    if (moves) {
      const key = Array.from(data, (x) => x.toFixed(4)).join();
      if (!seen.has(key)) { seen.set(key, tracks.length); tracks.push(put(data)); }
      track = seen.get(key);
    }
    // Vertices as 16-bit steps inside the mesh's own box.
    const at = mesh.geometry.attributes.position, world = new Float64Array(at.count * 3), box = new THREE.Box3();
    for (let i = 0; i < at.count; i++) {
      v.fromBufferAttribute(at, i).applyMatrix4(first);
      box.expandByPoint(v);
      v.toArray(world, i * 3);
    }
    const size = box.getSize(new THREE.Vector3()).toArray(), min = box.min.toArray();
    const packed = new Uint16Array(at.count * 3);
    for (let i = 0; i < packed.length; i++) packed[i] = size[i % 3] ? Math.round(((world[i] - min[i % 3]) / size[i % 3]) * 65535) : 0;
    const index = mesh.geometry.index ? Uint32Array.from(mesh.geometry.index.array) : Uint32Array.from({ length: at.count }, (_, i) => i);
    const material = [].concat(mesh.userData.solid || mesh.material)[0];
    return { color: "#" + material.color.getHexString(), track, min, size, vertex: put(packed), vertices: at.count, index: put(index), indices: index.length };
  });

  const numbers = (set) => meshes.flatMap((m, n) => (set.has(m) ? [n] : []));
  const header = {
    title: state.modelName, cycle, frames: count, tracks, meshes: list,
    records: state.records.map((r) => ({ mechanism: r.mechanism, operation: r.operation, start: r.start, end: r.end })),
    units: units().map((u) => ({ id: u.id, name: u.name, sub: !!u.sub, meshes: numbers(unitMeshes(u)) })),
    product: numbers(productMeshes()), view: viewState(),
    camera: { position: page.camera.position.toArray(), target: page.target(), fov: page.camera.fov }
  };
  const head = new TextEncoder().encode(JSON.stringify(header)), pad = (4 - (head.length % 4)) % 4;
  const blob = new Blob([new Uint32Array([head.length + pad]), head, new TextEncoder().encode(" ".repeat(pad)), ...chunks]);
  return blob;
}

async function base64(blob) {
  const url = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
  return url.slice(url.indexOf(",") + 1);
}

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const inline = (code) => code.replace(/<\/(script)/gi, "<\\/$1");

async function build() {
  const library = await fetch(THREE_URL).then((r) => { if (!r.ok) throw new Error("không tải được thư viện 3D (" + r.status + ")"); return r.text(); });
  const viewer = await fetch("./tools/motion-viewer.js?v=20270101-view1").then((r) => { if (!r.ok) throw new Error("không tải được trình xem"); return r.text(); });
  const t = state.t, solo = state.solo;
  state.solo = "";
  let data;
  try { data = record(); } finally { state.solo = solo; state.t = t; page.applyPose(t); }
  const packed = await base64(await new Response(data.stream().pipeThrough(new CompressionStream("gzip"))).blob());
  return ['<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    "<title>", escapeHtml(state.modelName), " · mô phỏng chuyển động</title></head><body>",
    '<script id="data" type="application/octet-stream">', packed, "</scr" + "ipt>",
    "<script>", inline(library), "</scr" + "ipt>",
    "<script>", inline(viewer), "</scr" + "ipt></body></html>"];
}

$("ms-export-html").addEventListener("click", async () => {
  if (!state.model || state.modelName === "demo") { page.say("Hãy mở file 3D của bạn trước.", true); return; }
  if (!confirm("File HTML chứa hình 3D (dạng lưới) của các chi tiết đang hiện. Ai nhận file đều xem được và trích lại được hình. Tiếp tục?")) return;
  const button = $("ms-export-html");
  button.disabled = true;
  page.setPlaying(false);
  page.say("Đang ghi chuyển động và đóng gói file HTML…", false, true);
  try {
    await new Promise((r) => setTimeout(r, 50));
    const blob = new Blob(await build(), { type: "text/html" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (state.modelName.replace(/\.[^.]+$/, "").replace(/[^\p{L}\d._ -]+/gu, " ").trim() || "mo phong") + " mo phong.html";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    page.say("Đã xuất “" + a.download + "” (" + (blob.size / 1048576).toFixed(1) + " MB). Mở file bằng trình duyệt là chạy, không cần mạng.");
  } catch (e) {
    page.say("Chưa xuất được file HTML: " + e.message, true);
  }
  button.disabled = false;
});

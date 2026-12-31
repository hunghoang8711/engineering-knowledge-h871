/* Approximate interference check: sample the cycle and report mesh surfaces that start crossing
 * between a moving part and another part. Pairs already touching at t = 0 are ignored. */
import * as THREE from "three";
import { MeshBVH } from "https://cdn.jsdelivr.net/npm/three-mesh-bvh@0.7.8/build/index.module.js";

export async function findInterference(page, { step = 0.1, maxSamples = 200, onProgress } = {}) {
  const { state, M } = page;
  if (!state.model || !state.records.length) return { hits: [], skipped: 0 };
  page.setSolo(""); // the whole machine is checked, not the mechanism being reviewed
  const total = M.cycleTime(state.records), n = Math.min(maxSamples, Math.max(2, Math.ceil(total / step)));
  const meshes = [];
  let triangles = 0, skipped = 0;
  // The product is meant to touch what holds it.
  const product = new Set(page.kinOn() ? state.kin.product.nodes.flatMap((n) => { const out = []; state.nodes.get(n)?.traverse((o) => out.push(o)); return out; }) : []);
  state.model.traverse((o) => {
    if (product.has(o)) return;
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const count = (o.geometry.index?.count || o.geometry.attributes.position.count) / 3;
    if (triangles + count > 1_500_000) { skipped++; return; }
    triangles += count;
    meshes.push(o);
  });
  // The moving part each mesh belongs to (itself or its nearest moving ancestor or carrier).
  const kin = page.kinOn();
  // Parts of the same group move together, so they are never tested against each other.
  const group = new Map(kin ? state.kin.joints.flatMap((j) => j.nodes.map((n) => [n, j.jaw ? "jaws of " + j.parent : j.id])) : []);
  const movers = new Set(kin ? group.keys() : [...Object.values(state.links).filter((l) => l.node && l.type !== "none").map((l) => l.node), ...Object.keys(state.carriedBy)]);
  const same = (a, b) => a === b || (kin && !!a && !!b && group.get(a) === group.get(b));
  const owner = meshes.map((m) => {
    for (let o = m; o && o !== state.model; o = o.parent) { const p = state.pathOf.get(o); if (movers.has(p)) return p; }
    return "";
  });
  const trees = new Map();
  const tree = (g) => { if (!trees.has(g)) trees.set(g, new MeshBVH(g.clone())); return trees.get(g); };
  const boxes = meshes.map(() => new THREE.Box3()), rel = new THREE.Matrix4();
  const overlap = (i, j) => {
    if (!boxes[i].intersectsBox(boxes[j])) return false;
    rel.copy(meshes[i].matrixWorld).invert().multiply(meshes[j].matrixWorld);
    return tree(meshes[i].geometry).intersectsGeometry(meshes[j].geometry, rel);
  };
  const baseline = new Set(), found = new Map(), back = state.t;
  try {
    for (let s = 0; s <= n; s++) {
      const t = (total * s) / n;
      page.applyPose(t);
      meshes.forEach((m, i) => { m.geometry.computeBoundingBox(); boxes[i].copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld); });
      for (let i = 0; i < meshes.length; i++) {
        if (!owner[i]) continue;
        for (let j = 0; j < meshes.length; j++) {
          if (same(owner[j], owner[i]) || (owner[j] && j < i)) continue;
          const pair = i + ":" + j;
          if (s > 0 && baseline.has(pair)) continue;
          if (!overlap(i, j)) continue;
          if (s === 0) { baseline.add(pair); continue; }
          const a = owner[i], b = owner[j] || state.pathOf.get(meshes[j]) || meshes[j].name;
          const key = a + "|" + b;
          if (!found.has(key)) found.set(key, { a, b, t });
        }
      }
      if (s % 10 === 9) { onProgress?.(s / n); await new Promise((r) => setTimeout(r)); }
    }
  } finally {
    trees.clear();
    page.applyPose(back);
  }
  return { hits: [...found.values()].slice(0, 30), skipped };
}

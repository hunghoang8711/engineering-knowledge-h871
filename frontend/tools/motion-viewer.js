/* The player inside an exported simulation file. Classic script: it runs from a file on disk.
   Needs the global THREE and the packed data in <script id="data">. */
(async function () {
  "use strict";
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (text, onclick, label) => { const b = el("button", "", text); b.type = "button"; b.onclick = onclick; if (label) b.title = label; return b; };
  const style = el("style");
  style.textContent = "html,body{margin:0;height:100%;overflow:hidden;background:#0b1526;color:#e2e8f0;font:13px system-ui,Segoe UI,sans-serif}body{display:flex;flex-direction:column}#stage{position:relative;flex:1;min-height:0}canvas{display:block;touch-action:none;width:100%;height:100%}button,select{background:#13233b;color:#a5f3fc;border:1px solid #31445e;border-radius:8px;padding:7px 11px;font:inherit;cursor:pointer}#bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px;border-top:1px solid #31445e}#bar input{flex:1 1 180px}#hud{position:absolute;left:10px;top:10px;max-width:calc(100% - 20px);box-sizing:border-box;background:#0b1526cc;border:1px solid #155e75;border-radius:8px;padding:7px 10px;pointer-events:none}.panel{position:absolute;top:52px;bottom:10px;width:min(300px,calc(100% - 20px));box-sizing:border-box;overflow:auto;background:#0b1526ee;border:1px solid #31445e;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px;height:fit-content;max-height:calc(100% - 62px)}.panel[hidden]{display:none}#views{right:10px}#chart{left:10px}.panel label{display:flex;gap:6px;align-items:flex-start;overflow-wrap:anywhere}.panel label.sub{padding-left:16px}.op{text-align:left;color:#e2e8f0}.op.now{background:#164e63;border-color:#22d3ee}.op small{display:block;color:#94a3b8}";
  document.head.append(style);
  const stage = el("div"), hud = el("div"), bar = el("div");
  stage.id = "stage"; hud.id = "hud"; bar.id = "bar";
  stage.append(hud);
  document.body.append(stage, bar);
  hud.textContent = "Đang mở mô phỏng…";

  let buffer;
  try {
    const packed = atob(document.getElementById("data").textContent.trim()), bytes = new Uint8Array(packed.length);
    for (let i = 0; i < packed.length; i++) bytes[i] = packed.charCodeAt(i);
    buffer = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  } catch (e) {
    hud.textContent = "Không mở được dữ liệu. Hãy dùng Chrome, Edge, Firefox hoặc Safari bản mới.";
    return;
  }
  const headLength = new Uint32Array(buffer, 0, 1)[0], data = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headLength))), base = 4 + headLength;

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(data.camera.fov, 1, 0.01, 1e6);
  scene.background = new THREE.Color(0x0b1526);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(1, 2, 1.5);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 2.2), sun);

  const materials = new Map();
  const solid = (color) => {
    if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, metalness: 0.2, roughness: 0.65, side: THREE.DoubleSide }));
    return materials.get(color);
  };
  const ghost = new THREE.MeshStandardMaterial({ color: 0x64748b, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide });
  const meshes = data.meshes.map((m) => {
    const packed = new Uint16Array(buffer, base + m.vertex, m.vertices * 3), position = new Float32Array(packed.length);
    for (let i = 0; i < packed.length; i++) position[i] = m.min[i % 3] + (packed[i] / 65535) * m.size[i % 3];
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(position, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, base + m.index, m.indices), 1));
    g.computeVertexNormals();
    g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, solid(m.color));
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    return mesh;
  });

  /* ---------- motion ---------- */
  const tracks = data.tracks.map((at) => new Float32Array(buffer, base + at, data.frames * 7));
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  function pose(t) {
    const x = data.cycle > 0 ? Math.max(0, Math.min(1, t / data.cycle)) * (data.frames - 1) : 0;
    const i = Math.floor(x), j = Math.min(data.frames - 1, i + 1), f = x - i;
    const matrices = tracks.map((d) => {
      pa.fromArray(d, i * 7).lerp(pb.fromArray(d, j * 7), f);
      qa.fromArray(d, i * 7 + 3).slerp(qb.fromArray(d, j * 7 + 3), f);
      return new THREE.Matrix4().compose(pa, qa, one);
    });
    meshes.forEach((mesh, n) => { const k = data.meshes[n].track; if (k >= 0) { mesh.matrix.copy(matrices[k]); mesh.matrixWorldNeedsUpdate = true; } });
  }

  /* ---------- camera ---------- */
  const target = new THREE.Vector3().fromArray(data.camera.target);
  const orbit = new THREE.Spherical().setFromVector3(new THREE.Vector3().fromArray(data.camera.position).sub(target));
  const home = { target: target.clone(), orbit: orbit.clone() };
  function place() {
    orbit.phi = Math.max(0.02, Math.min(Math.PI - 0.02, orbit.phi));
    camera.position.setFromSpherical(orbit).add(target);
    camera.near = orbit.radius / 200;
    camera.far = orbit.radius * 200;
    camera.updateProjectionMatrix();
    camera.lookAt(target);
  }
  function pan(dx, dy) {
    const step = (2 * orbit.radius * Math.tan((camera.fov * Math.PI) / 360)) / stage.clientHeight;
    camera.updateMatrix();
    target.add(new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0).multiplyScalar(-dx * step));
    target.add(new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1).multiplyScalar(dy * step));
  }
  const pointers = new Map(), canvas = renderer.domElement;
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button !== 0 || e.shiftKey }); });
  const drop = (e) => pointers.delete(e.pointerId);
  canvas.addEventListener("pointerup", drop);
  canvas.addEventListener("pointercancel", drop);
  canvas.addEventListener("pointermove", (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (pointers.size === 1) {
      if (p.pan) pan(dx, dy);
      else { orbit.theta -= dx * 0.008; orbit.phi -= dy * 0.008; }
    } else {
      const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)[1];
      const before = Math.hypot(p.x - other.x, p.y - other.y), after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (before > 0 && after > 0) orbit.radius *= before / after;
      pan(dx / 2, dy / 2);
    }
    p.x = e.clientX; p.y = e.clientY;
    place();
  });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); orbit.radius *= Math.exp(Math.sign(e.deltaY) * 0.1); place(); }, { passive: false });

  /* ---------- which units are shown ---------- */
  const view = { checked: new Set(data.view.checked), rest: data.view.rest, product: data.view.product };
  function show() {
    const chosen = new Set();
    data.units.filter((u) => view.checked.has(u.id)).forEach((u) => u.meshes.forEach((n) => chosen.add(n)));
    const framed = [...chosen];
    if (chosen.size && view.product) data.product.forEach((n) => chosen.add(n));
    meshes.forEach((mesh, n) => {
      const on = !view.checked.size || chosen.has(n);
      mesh.visible = on || view.rest !== "hide";
      mesh.material = on ? solid(data.meshes[n].color) : ghost;
    });
    return framed.map((n) => meshes[n]);
  }
  function frame(list) {
    if (!list.length) { target.copy(home.target); orbit.copy(home.orbit); place(); return; }
    const box = new THREE.Box3();
    list.forEach((m) => box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrix)));
    box.getCenter(target);
    orbit.radius = (box.getSize(pa).length() / 2 / Math.sin((camera.fov * Math.PI) / 360)) * 1.1;
    place();
  }

  /* ---------- player and panels ---------- */
  let t = 0, playing = data.cycle > 0, stop = null, segment = null;
  const marks = [...new Set([0, data.cycle, ...data.records.flatMap((r) => [r.start, r.end])].map((x) => Math.round(x * 1000) / 1000))].filter((x) => x >= 0 && x <= data.cycle).sort((a, b) => a - b);
  const play = button("", () => { playing = !playing; stop = segment = null; label(); });
  const label = () => { play.textContent = playing ? "Pause (tạm dừng)" : "Play (chạy)"; };
  const slider = el("input");
  slider.type = "range"; slider.min = 0; slider.max = 1000; slider.setAttribute("aria-label", "Thời gian trong chu kỳ");
  slider.oninput = () => { playing = false; stop = segment = null; t = (slider.value / 1000) * data.cycle; label(); update(); };
  const clock = el("span"), speed = el("select");
  speed.setAttribute("aria-label", "Tốc độ phát");
  [0.25, 0.5, 1, 2, 4].forEach((s) => speed.add(new Option("×" + s, s, s === 1, s === 1)));
  const next = button("Chạy 1 bước ⏭", () => {
    if (marks.length < 2) return;
    let at = stop !== null ? stop : t, to = marks.find((m) => m > at + 1e-3);
    if (to === undefined) { at = marks[0]; to = marks[1]; }
    t = at; stop = to; segment = [at, to]; playing = true; label(); update();
  });
  const back = button("⏮ Lùi bước", () => {
    const before = marks.filter((m) => m < t - 1e-3);
    t = before.length ? before[before.length - 1] : marks[0] || 0;
    const i = marks.indexOf(t);
    segment = i > 0 ? [marks[i - 1], marks[i]] : null;
    stop = null; playing = false; label(); update();
  });
  const views = el("div", "panel"), chart = el("div", "panel");
  views.id = "views"; chart.id = "chart"; views.hidden = chart.hidden = true;
  stage.append(views, chart);
  const toggle = (panel, other) => () => { panel.hidden = !panel.hidden; other.hidden = true; };
  bar.append(play, back, next, button("👁 Xem theo cụm", toggle(views, chart)), button("📋 Time Chart", toggle(chart, views)),
    button("Vừa khung", () => frame(show())), slider, clock, speed);

  const tick = (text, checked, onchange, sub) => {
    const row = el("label", sub ? "sub" : ""), box = el("input");
    box.type = "checkbox"; box.checked = checked; box.onchange = () => onchange(box.checked);
    row.append(box, el("span", "", text));
    return row;
  };
  function panel() {
    views.textContent = "";
    views.append(el("strong", "", "Xem theo cụm"));
    data.units.forEach((u) => views.append(tick(u.name, view.checked.has(u.id), (on) => { view.checked[on ? "add" : "delete"](u.id); frame(show()); }, u.sub)));
    const rest = el("select");
    rest.setAttribute("aria-label", "Phần còn lại");
    [["ghost", "Phần còn lại: làm mờ"], ["hide", "Phần còn lại: ẩn"]].forEach(([v, text]) => rest.add(new Option(text, v, false, v === view.rest)));
    rest.onchange = () => { view.rest = rest.value; show(); };
    views.append(rest);
    if (data.product.length) views.append(tick("Luôn hiện sản phẩm", view.product, (on) => { view.product = on; show(); }));
    views.append(button("Bỏ lọc cụm", () => { view.checked.clear(); panel(); frame(show()); }));
  }
  panel();
  const rows = data.records.map((r) => {
    const row = button("", () => { t = r.start; stop = segment = null; playing = true; label(); update(); });
    row.className = "op";
    row.append(el("span", "", r.operation), el("small", "", r.mechanism + " · " + r.start + " → " + Number(r.end.toFixed(3)) + " s"));
    chart.append(row);
    return row;
  });

  function update() {
    pose(t);
    slider.value = data.cycle > 0 ? Math.round((t / data.cycle) * 1000) : 0;
    clock.textContent = t.toFixed(2) + " / " + data.cycle.toFixed(2) + " s";
    const on = data.records.map((r) => (segment ? r.start < segment[1] && r.end > segment[0] : t >= r.start && t < r.end));
    rows.forEach((row, i) => row.classList.toggle("now", on[i]));
    hud.textContent = data.records.filter((_, i) => on[i]).map((r) => r.mechanism + " · " + r.operation).join("  |  ") || data.title;
  }
  new ResizeObserver(() => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }).observe(stage);

  place();
  label();
  update();
  show();
  let last = 0;
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (playing) {
      const ahead = dt * Number(speed.value);
      if (stop !== null) {
        t = Math.min(stop, t + ahead);
        if (t >= stop) { playing = false; stop = null; label(); }
      } else t = (t + ahead) % data.cycle;
      update();
    }
    renderer.render(scene, camera);
  });
  window.simulation = { data, meshes, view, time: () => t };
})();

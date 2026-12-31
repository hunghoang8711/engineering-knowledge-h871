/* Editing panels of the kinematic tree and of "operation -> joints". */
const page = window.H871MotionPage;
const K = window.H871Kin;
const { state } = page;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const button = (text, onclick) => { const b = el("button", "back-button", text); b.type = "button"; b.onclick = onclick; return b; };
const leaf = (path) => path.split("/").pop();
const TYPES = [["slide", "Tịnh tiến"], ["rotate", "Xoay"], ["none", "Chưa rõ (đứng yên)"]];
const changed = () => { page.changed(); };
const touch = (joint) => { joint.touched = true; joint.sure = true; changed(); };

function select(options, value, onchange, label) {
  const s = el("select");
  options.forEach(([v, t]) => s.append(new Option(t, v)));
  s.value = value;
  s.setAttribute("aria-label", label);
  s.onchange = () => onchange(s.value);
  return s;
}
function number(value, onchange, label) {
  const i = el("input");
  i.type = "number";
  i.step = "any";
  i.value = value;
  i.setAttribute("aria-label", label);
  i.onchange = () => onchange(Number(i.value) || 0);
  return i;
}
// Try one joint on its own, without the chart.
function preview(joint) {
  page.setPlaying(false);
  
  const started = performance.now();
  const step = (now) => {
    const f = Math.min(1, (now - started) / 2000), to = f < 0.5 ? f * 2 : 2 - f * 2;
    const temp = [{ key: "preview", start: 0, duration: 1, end: 1, mechanism: "", operation: "" }];
    const keep = { records: state.records, actions: state.kin.actions, solo: state.solo };
    state.records = temp;
    state.solo = "";
    state.kin.actions = { preview: [{ joint: joint.id, to: "B" }] };
    try { page.applyPose(to); } finally { state.records = keep.records; state.kin.actions = keep.actions; state.solo = keep.solo; }
    if (f < 1) requestAnimationFrame(step); else page.applyPose(state.t);
  };
  requestAnimationFrame(step);
}

function jointCard(joint) {
  const joints = state.kin.joints, depth = K.chain(joints, joint.id).length - 1;
  const card = el("div", "ms-joint" + (joint.type === "none" ? " unknown" : ""));
  card.style.marginLeft = Math.min(depth, 4) * 22 + "px";

  const head = el("div", "ms-jrow");
  const name = el("input");
  name.type = "text";
  name.value = joint.name;
  name.setAttribute("aria-label", "Tên khớp");
  name.onchange = () => { joint.name = name.value.trim() || joint.name; changed(); };
  head.append(el("span", "", depth ? "↳" : "▣"), name, el("small", joint.type === "none" || !joint.sure ? "ms-warn" : "ms-ok", joint.type === "none" ? "chọn loại chuyển động" : joint.sure ? "✓" : "≈ cần kiểm tra"),
    button("▶ Thử", () => preview(joint)),
    button("✕", () => {
      // Children move up to the parent of the removed joint.
      state.kin.joints = joints.filter((j) => j !== joint);
      state.kin.joints.forEach((j) => { if (j.parent === joint.id) j.parent = joint.parent; });
      Object.keys(state.kin.actions).forEach((key) => { state.kin.actions[key] = state.kin.actions[key].filter((a) => a.joint !== joint.id); });
      if (!state.kin.joints.length) state.kin.off = true;
      changed();
    }));

  const motion = el("div", "ms-jrow");
  const parents = [["", "Khung máy (đứng yên)"], ...joints.filter((j) => j !== joint && K.canCarry(joints, joint.id, j.id)).map((j) => [j.id, j.name])];
  motion.append(el("span", "ms-hint", "Đi theo"), select(parents, joint.parent, (v) => { joint.parent = v; changed(); }, "Khớp cha"),
    select(TYPES, joint.type, (v) => { if (v === "rotate" && joint.type !== "rotate") joint.stroke = 90; joint.type = v; if (v === "rotate" && !joint.pivot.some(Boolean)) joint.pivot = centerOf(joint); touch(joint); }, "Loại chuyển động"));
  if (joint.type !== "none") {
    motion.append(select(["x", "y", "z"].map((a) => [a, "Trục " + a.toUpperCase()]), joint.axis, (v) => { joint.axis = v; touch(joint); }, "Trục"),
      el("span", "ms-hint", "A → B"), number(joint.stroke, (v) => { joint.stroke = v; touch(joint); }, "Hành trình"), el("span", "ms-hint", joint.type === "rotate" ? "độ" : "mm"),
      button("⇄", () => { joint.stroke = -joint.stroke; touch(joint); }));
  }
  card.append(head, motion);
  if (joint.type === "rotate") {
    const pivot = el("div", "ms-jrow");
    pivot.append(el("span", "ms-hint", "Tâm quay X / Y / Z (mm)"), ...joint.pivot.map((v, i) => number(v, (next) => { joint.pivot[i] = next; touch(joint); }, "Tâm quay " + "XYZ"[i])),
      button("Lấy tâm cụm đang chọn", () => {
        const node = state.nodes.get(state.selected);
        if (!node) { page.say("Hãy chọn trục hoặc cơ cấu xoay trên mô hình trước.", true); return; }
        page.resetPose();
        const box = page.boxOf(node);
        if (box) { joint.pivot = box.min.map((v, i) => Math.round((v + box.max[i]) * 50) / 100); touch(joint); }
      }));
    card.append(pivot);
  }
  const members = el("div", "ms-jrow");
  members.append(el("span", "ms-hint", "Gồm:"));
  joint.nodes.forEach((path) => {
    const chip = el("span", "ms-chip");
    const show = el("button", "", leaf(path));
    show.type = "button";
    show.title = path.split("/").join(" › ");
    show.onclick = () => page.select(path);
    const drop = el("button", "", "✕");
    drop.type = "button";
    drop.setAttribute("aria-label", "Bỏ " + leaf(path) + " khỏi khớp");
    drop.onclick = () => { joint.nodes = joint.nodes.filter((n) => n !== path); changed(); };
    chip.append(show, drop);
    members.append(chip);
  });
  members.append(button("+ cụm đang chọn", () => {
    if (!state.nodes.has(state.selected)) { page.say("Hãy chọn một cụm hoặc chi tiết trước.", true); return; }
    state.kin.joints.forEach((j) => { j.nodes = j.nodes.filter((n) => n !== state.selected); });
    joint.nodes.push(state.selected);
    changed();
  }));
  card.append(members, el("small", "ms-hint", joint.why || ""));
  return card;
}

function centerOf(joint) {
  page.resetPose();
  const node = state.nodes.get(joint.nodes[0]), box = node && page.boxOf(node);
  return box ? box.min.map((v, i) => Math.round((v + box.max[i]) * 50) / 100) : [0, 0, 0];
}

function renderJoints() {
  const box = $("ms-joints");
  box.textContent = "";
  const joints = state.kin.joints;
  if (!joints.length) {
    box.append(el("p", "ms-hint", state.modelName === "demo" ? "Mở file 3D của bạn để dựng cây khớp." : "Chưa có khớp. Đặt tên cụm có chữ DI-CHUYEN / chuyển động / XOAY thì trang tự dựng, hoặc chọn cụm rồi bấm “+ Khớp từ cụm đang chọn”."));
    return;
  }
  const moving = joints.flatMap((j) => j.nodes);
  let still = 0, total = 0;
  state.model?.traverse((o) => {
    if (!o.isMesh) return;
    total++;
    for (let n = o; n && n !== state.model; n = n.parent) if (moving.includes(state.pathOf.get(n))) return;
    still++;
  });
  box.append(el("p", "ms-ok", joints.length + " khớp · " + still + "/" + total + " chi tiết đứng yên."));
  const walk = (parent) => joints.filter((j) => j.parent === parent).forEach((j) => { box.append(jointCard(j)); walk(j.id); });
  walk("");
}

function setActions(key, list) {
  state.kin.actions[key] = list;
  state.kin.edited[key] = true;
  changed();
}
function renderActions() {
  const box = $("ms-acts"), joints = state.kin.joints;
  box.textContent = "";
  if (!state.records.length) { box.append(el("p", "ms-hint", "Chưa có Time Chart. Chọn biểu đồ đã lưu hoặc dán từ Excel.")); return; }
  const options = joints.map((j) => [j.id, j.name]);
  state.records.forEach((r) => {
    const row = el("div", "ms-act");
    row.dataset.key = r.key;
    const title = el("div", "ms-op-title");
    title.append(el("strong", "", r.operation), el("small", "", r.mechanism + " · " + r.start + " → " + Number(r.end.toFixed(3)) + " s"));
    const side = el("div");
    const list = state.kin.actions[r.key] || [];
    list.forEach((action, i) => {
      const line = el("div", "ms-jrow");
      const update = (patch) => setActions(r.key, list.map((a, n) => (n === i ? { ...a, ...patch } : a)));
      line.append(select(options, action.joint, (v) => update({ joint: v }), "Khớp"), select([["B", "đến B"], ["A", "về A"]], action.to, (v) => update({ to: v }), "Vị trí"),
        button("✕", () => setActions(r.key, list.filter((_, n) => n !== i))));
      side.append(line);
    });
    if (!list.length) side.append(el("small", state.kin.edited[r.key] ? "ms-hint" : "ms-warn", state.kin.edited[r.key] ? "Không khớp nào chuyển động" : state.notes[r.key] || "Không khớp nào chuyển động"));
    side.append(button("+ khớp", () => setActions(r.key, [...list, { joint: (joints.find((j) => !list.some((a) => a.joint === j.id)) || joints[0]).id, to: "B" }])));
    row.append(title, side);
    box.append(row);
  });
}

function render() {
  const on = page.kinOn();
  $("ms-kin-panel").hidden = state.modelName === "demo";
  $("ms-act-panel").hidden = !on;
  $("ms-mech-panel").hidden = on;
  $("ms-ops-panel").hidden = on;
  $("ms-kin-off").hidden = !on;
  $("ms-kin-add").disabled = !state.nodes.has(state.selected);
  renderJoints();
  if (on) renderActions();
  const checks = $("ms-checks");
  if (on && state.records.length) {
    const idle = state.records.filter((r) => !state.kin.actions[r.key]?.length);
    const unused = state.kin.joints.filter((j) => !state.records.some((r) => state.kin.actions[r.key]?.some((a) => a.joint === j.id)));
    const end = K.valuesAt(state.kin.joints, state.records, state.kin.actions, page.M.cycleTime(state.records));
    const away = state.kin.joints.filter((j) => Math.abs(end[j.id]) > 0.01);
    if (idle.length) checks.append(el("p", "ms-warn", idle.length + " công đoạn không làm chuyển động gì (cụm không có trong file 3D hoặc chưa gắn khớp)."));
    if (unused.length) checks.append(el("p", "ms-warn", "Khớp chưa có công đoạn nào: " + unused.map((j) => j.name).join("; ")));
    if (away.length) checks.append(el("p", "ms-warn", "Cuối chu kỳ chưa về vị trí đầu: " + away.map((j) => j.name).join("; ")));
    if (!idle.length && !unused.length && !away.length) checks.append(el("p", "ms-ok", "✓ Mọi công đoạn đều có khớp, mọi khớp về đúng vị trí đầu."));
    checks.append(el("p", "ms-hint", "Chưa kiểm tra va chạm, giới hạn hành trình và tốc độ cơ cấu."));
  }
}

$("ms-kin-auto").addEventListener("click", () => {
  if (state.modelName === "demo" || !state.model) { page.say("Hãy mở file 3D của bạn trước.", true); return; }
  if (page.kinOn() && !confirm("Dựng lại sẽ thay cây khớp và các chỉnh sửa hiện tại. Tiếp tục?")) return;
  if (!page.draftJoints()) { page.say("Không thấy cụm nào có tên gợi ý chuyển động (DI-CHUYEN, chuyển động, XOAY…). Hãy chọn cụm và thêm khớp.", true); return; }
  changed();
  page.say("Đã dựng " + state.kin.joints.length + " khớp từ tên.");
  if (state.records.length) page.setPlaying(true);
});
$("ms-kin-add").addEventListener("click", () => {
  if (!state.nodes.has(state.selected)) return;
  let n = 1;
  while (state.kin.joints.some((j) => j.id === "u" + n)) n++;
  state.kin.joints.forEach((j) => { j.nodes = j.nodes.filter((p) => p !== state.selected); });
  const joint = { id: "u" + n, name: leaf(state.selected), parent: "", path: state.selected, type: "slide", nodes: [state.selected], axis: "x", stroke: 50, pivot: [0, 0, 0], sure: false, touched: true, why: "Thêm tay" };
  // It rides on whatever already moves the assembly it sits in.
  const host = state.kin.joints.map((j) => ({ j, at: Math.max(-1, ...j.nodes.filter((p) => state.selected.startsWith(p + "/")).map((p) => p.length)) })).sort((a, b) => b.at - a.at)[0];
  if (host && host.at >= 0) joint.parent = host.j.id;
  state.kin.joints.push(joint);
  state.kin.off = false;
  changed();
});
$("ms-kin-off").addEventListener("click", () => {
  if (!confirm("Xoá cây khớp và quay về cách gắn từng công đoạn?")) return;
  state.kin = { joints: [], actions: {}, edited: {}, off: true };
  changed();
});
$("ms-kin-redo").addEventListener("click", () => { state.kin.actions = {}; state.kin.edited = {}; changed(); });

page.onRender(render);
page.onReset(() => { $("ms-hits").textContent = ""; });
// Selecting a part enables "add joint".
new MutationObserver(() => { $("ms-kin-add").disabled = !state.nodes.has(state.selected); }).observe($("ms-selected"), { childList: true });
render();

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
const unitOf = (j) => (j.type === "rotate" ? "độ" : "mm");
const round = (v) => Math.round(v * 100) / 100 || 0;
const HINT = { face: "Bấm vào một mặt tròn (lỗ, trục, mặt cơ cấu xoay) hoặc mặt phẳng.", point: "Bấm vào điểm làm tâm quay (bám đỉnh hoặc tâm mặt).", two: "Bấm điểm đầu (bám đỉnh gần con trỏ, nếu không thì lấy tâm mặt).", base: "Bấm vào một chi tiết của cụm làm gốc cố định." };
let cancel = () => {};
addEventListener("keydown", (e) => { if (e.key === "Escape") cancel(); });

function startPick(kind, joint, done) {
  cancel();
  cancel = () => { cancel = () => {}; page.setPicking(null); page.say("Đã thôi chọn."); page.changed(); };
  page.showAxis(null);
  page.say(HINT[kind] + " Nhấn Esc để thôi.", false, true);
  const finish = () => { cancel = () => {}; page.setPicking(null); page.say("Đã nhận."); };
  let first = null;
  page.setPicking((hit) => {
    const spot = hit.vertex || (hit.face ? hit.face.center : hit.point);
    if (kind === "two" && !first) { first = spot; page.say("Bấm điểm cuối.", false, true); return; }
    if (kind === "face" && !hit.face) return;
    finish();
    done(hit, spot, first);
    page.showAxis(joint);
  });
}

function setDirection(joint, vector) {
  const size = Math.hypot(...vector);
  if (size < 1e-6) return false;
  const v = vector.map((x) => x / size);
  joint.axis = page.mainAxis(v);
  // Directions that line up with a view axis keep the plain name, always positive.
  if (Math.abs(v["xyz".indexOf(joint.axis)]) > 0.999) delete joint.dir; else joint.dir = v;
  return true;
}
function flip(joint) {
  const [min, max] = K.limits(joint);
  joint.stroke = -joint.stroke;
  joint.min = -max;
  joint.max = -min;
  Object.values(state.kin.actions).flat().forEach((a) => { if (a.joint === joint.id && a.value !== undefined) a.value = -a.value; });
  touch(joint);
}

function pickTools(joint) {
  const row = el("div", "ms-jrow");
  row.append(el("span", "ms-hint", "Truy bắt trên mô hình:"));
  const turn = joint.type === "rotate";
  row.append(button(turn ? "⌖ Tâm và trục theo mặt" : "⌖ Hướng vuông góc mặt", () => startPick("face", joint, (hit) => {
    setDirection(joint, hit.face.axis);
    if (turn) joint.pivot = hit.face.center.map(round);
    touch(joint);
    page.say(hit.face.type === "cylinder" ? "Đã lấy trục của mặt tròn." : "Đã lấy " + (turn ? "tâm và pháp tuyến" : "pháp tuyến") + " của mặt phẳng.");
  })));
  if (turn) row.append(button("⌖ Chỉ lấy tâm (điểm)", () => startPick("point", joint, (hit, spot) => { joint.pivot = spot.map(round); touch(joint); })));
  row.append(button(turn ? "⌖ Trục qua 2 điểm" : "⌖ Hành trình từ 2 điểm", () => startPick("two", joint, (hit, spot, first) => {
    const move = spot.map((v, i) => v - first[i]);
    if (!setDirection(joint, move)) { page.say("Hai điểm trùng nhau, hãy chọn lại.", true); return; }
    if (turn) joint.pivot = first.map(round);
    else {
      // Named axes point the positive way, so the sign carries the direction.
      const along = joint.dir ? 1 : Math.sign(move["xyz".indexOf(joint.axis)]);
      joint.stroke = round(Math.hypot(...move) * along);
      joint.min = Math.min(0, joint.stroke);
      joint.max = Math.max(0, joint.stroke);
    }
    touch(joint);
  })));
  return row;
}

// Travel limits in the frame of the fixed group; B is the end farthest from the CAD position.
function rangeRow(joint) {
  const row = el("div", "ms-jrow"), [min, max] = K.limits(joint);
  const set = (lo, hi) => {
    joint.min = Math.min(lo, hi);
    joint.max = Math.max(lo, hi);
    joint.stroke = Math.abs(joint.max) >= Math.abs(joint.min) ? joint.max : joint.min;
    touch(joint);
  };
  row.append(el("span", "ms-hint", "Phạm vi từ"), number(min, (v) => set(v, max), "Giới hạn dưới"), el("span", "ms-hint", "đến"), number(max, (v) => set(min, v), "Giới hạn trên"),
    el("span", "ms-hint", unitOf(joint)), button("⇄ Đảo chiều", () => flip(joint)));
  const jog = el("div", "ms-jrow"), slider = el("input"), shown = el("span", "ms-hint");
  const now = K.valuesAt(state.kin.joints, state.records, state.kin.actions, state.t)[joint.id];
  slider.type = "range";
  slider.min = min;
  slider.max = max;
  slider.step = "any";
  slider.value = now;
  slider.setAttribute("aria-label", "Kéo thử " + joint.name);
  shown.textContent = round(now) + " " + unitOf(joint);
  slider.onpointerdown = () => page.showAxis(joint);
  slider.oninput = () => { page.jog(joint.id, Number(slider.value)); shown.textContent = round(Number(slider.value)) + " " + unitOf(joint); };
  jog.append(el("span", "ms-hint", "Kéo thử"), slider, shown);
  return [row, jog];
}

function chips(joint) {
  const members = el("div", "ms-jrow");
  members.append(el("strong", "", "Cụm hoạt động:"));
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
  return members;
}

// The joint that carries a part: the one owning it or its nearest assembly above.
function ownerOf(path) {
  for (let p = path; p; p = p.split("/").slice(0, -1).join("/")) {
    const joint = state.kin.joints.find((j) => j.nodes.includes(p));
    if (joint) return joint;
  }
  return null;
}

function jointCard(joint) {
  const joints = state.kin.joints, depth = K.chain(joints, joint.id).length - 1;
  const card = el("div", "ms-joint" + (joint.type === "none" ? " unknown" : ""));
  card.style.marginLeft = Math.min(depth, 4) * 22 + "px";

  const head = el("div", "ms-jrow");
  const name = el("input");
  name.type = "text";
  name.value = joint.name;
  name.setAttribute("aria-label", "Tên cơ cấu");
  name.onchange = () => { joint.name = name.value.trim() || joint.name; changed(); };
  head.append(el("span", "", depth ? "↳" : "▣"), name, el("small", joint.type === "none" || !joint.sure ? "ms-warn" : "ms-ok", joint.type === "none" ? "chọn loại chuyển động" : joint.sure ? "✓" : "≈ cần kiểm tra"),
    button("Xem trục", () => page.showAxis(joint)),
    button("✕", () => {
      // Children move up to the parent of the removed joint.
      state.kin.joints = joints.filter((j) => j !== joint);
      state.kin.joints.forEach((j) => { if (j.parent === joint.id) j.parent = joint.parent; });
      Object.keys(state.kin.actions).forEach((key) => { state.kin.actions[key] = state.kin.actions[key].filter((a) => a.joint !== joint.id); });
      if (!state.kin.joints.length) state.kin.off = true;
      page.showAxis(null);
      changed();
    }));

  const base = el("div", "ms-jrow");
  const parents = [["", "Khung máy (đứng yên)"], ...joints.filter((j) => j !== joint && K.canCarry(joints, joint.id, j.id)).map((j) => [j.id, j.name])];
  base.append(el("strong", "", "Gốc cố định:"), select(parents, joint.parent, (v) => { joint.parent = v; changed(); }, "Gốc cố định"),
    button("⌖ Chọn trên mô hình", () => startPick("base", joint, (hit) => {
      const owner = ownerOf(hit.path);
      if (owner && !K.canCarry(joints, joint.id, owner.id)) { page.say("Chi tiết này thuộc chính cơ cấu đang sửa (hoặc cụm con của nó), không làm gốc được.", true); page.changed(); return; }
      joint.parent = owner?.id || "";
      changed();
      page.say("Gốc cố định: " + (owner ? owner.name : "khung máy"));
    })));

  const motion = el("div", "ms-jrow");
  motion.append(el("strong", "", "Chuyển động:"),
    select(TYPES, joint.type, (v) => {
      if (v === "rotate" && joint.type !== "rotate") { joint.stroke = 90; delete joint.min; delete joint.max; }
      if (v === "slide" && joint.type === "rotate") { joint.stroke = 50; delete joint.min; delete joint.max; }
      joint.type = v;
      if (v === "rotate" && !joint.pivot.some(Boolean)) joint.pivot = centerOf(joint);
      touch(joint);
    }, "Loại chuyển động"));
  card.append(head, chips(joint), base, motion);
  if (joint.type !== "none") {
    const axes = [["x", "Trục X"], ["y", "Trục Y"], ["z", "Trục Z"]];
    if (joint.dir) axes.push(["picked", "Hướng đã chọn (" + joint.dir.map((v) => v.toFixed(2)).join(", ") + ")"]);
    motion.append(select(axes, joint.dir ? "picked" : joint.axis, (v) => { if (v !== "picked") { delete joint.dir; joint.axis = v; touch(joint); } }, "Trục"));
    card.append(pickTools(joint));
    if (joint.type === "rotate") {
      const pivot = el("div", "ms-jrow");
      pivot.append(el("span", "ms-hint", "Tâm quay X / Y / Z (mm)"), ...joint.pivot.map((v, i) => number(v, (next) => { joint.pivot[i] = next; touch(joint); }, "Tâm quay " + "XYZ"[i])));
      card.append(pivot);
    }
    card.append(...rangeRow(joint));
  }
  card.append(el("small", "ms-hint", joint.why || ""));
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
  box.append(el("p", "ms-ok", "Cycle time: " + round(page.M.cycleTime(state.records)) + " s · " + state.records.length + " công đoạn."));
  const options = joints.map((j) => [j.id, j.name]);
  state.records.forEach((r) => {
    const row = el("div", "ms-act");
    row.dataset.key = r.key;
    const title = el("div", "ms-op-title");
    title.append(el("strong", "", r.operation), el("small", "", r.mechanism + " · " + r.start + " → " + Number(r.end.toFixed(3)) + " s (" + round(r.duration) + " s)"));
    const side = el("div");
    const list = state.kin.actions[r.key] || [];
    const before = K.valuesAt(joints, state.records, state.kin.actions, r.start);
    list.forEach((action, i) => {
      const joint = joints.find((j) => j.id === action.joint);
      if (!joint) return;
      const line = el("div", "ms-jrow");
      const update = (next) => setActions(r.key, list.map((a, n) => (n === i ? next : a)));
      const [min, max] = K.limits(joint), target = K.targetOf(joint, action), travel = Math.abs(target - before[joint.id]);
      line.append(select(options, action.joint, (v) => update({ joint: v, to: "B" }), "Cơ cấu"),
        el("span", "ms-hint", joint.type === "rotate" ? "Góc đến" : "Vị trí đến"),
        number(round(target), (v) => {
          const kept = Math.min(max, Math.max(min, v));
          update({ joint: joint.id, value: kept });
          if (kept !== v) page.say(v + " " + unitOf(joint) + " vượt phạm vi " + min + " … " + max + " của “" + joint.name + "”, đã lấy " + kept + ". Muốn đi xa hơn hãy sửa phạm vi.", true);
        }, joint.type === "rotate" ? "Góc" : "Hành trình"),
        el("span", "ms-hint", unitOf(joint) + " [" + min + " … " + max + "]" + (r.duration > 0 && travel > 0.01 ? " · " + round(travel / r.duration) + " " + unitOf(joint) + "/s" : "")),
        button("✕", () => setActions(r.key, list.filter((_, n) => n !== i))));
      side.append(line);
    });
    if (!list.length) side.append(el("small", state.kin.edited[r.key] ? "ms-hint" : "ms-warn", state.kin.edited[r.key] ? "Không cơ cấu nào chuyển động" : state.notes[r.key] || "Không cơ cấu nào chuyển động"));
    side.append(button("+ cơ cấu", () => setActions(r.key, [...list, { joint: (joints.find((j) => !list.some((a) => a.joint === j.id)) || joints[0]).id, to: "B" }])));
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

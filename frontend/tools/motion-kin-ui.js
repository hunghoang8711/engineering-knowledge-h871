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
function flip(joint) {
  const [min, max] = K.limits(joint);
  joint.stroke = -joint.stroke;
  joint.min = -max;
  joint.max = -min;
  Object.values(state.kin.actions).flat().forEach((a) => { if (a.joint === joint.id && a.value !== undefined) a.value = -a.value; });
  touch(joint);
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

  const head = el("div", "ms-jrow");
  const name = el("input");
  name.type = "text";
  name.value = joint.name;
  name.setAttribute("aria-label", "Tên cơ cấu");
  name.onchange = () => { joint.name = name.value.trim() || joint.name; changed(); };
  head.append(el("span", "", depth ? "↳" : "▣"), name, el("small", joint.type === "none" || !joint.sure ? "ms-warn" : "ms-ok", joint.type === "none" ? "chọn loại chuyển động" : joint.sure ? "✓" : "≈ cần kiểm tra"),
    button("✎ Chỉnh trên 3D", () => window.H871MotionSetup?.open(joint.nodes[0])),
    button("Xem liên kết", () => { page.showAxis(joint); window.H871MotionSetup?.showLink(joint); }),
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
  base.append(el("strong", "", "Gốc cố định:"), select(parents, joint.parent, (v) => { joint.parent = v; joint.base = joints.find((j) => j.id === v)?.nodes[0] || ""; changed(); }, "Gốc cố định"));
  if (joint.base) base.append(el("span", "ms-hint", "(" + leaf(joint.base) + ")"));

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
    box.append(el("p", "ms-hint", state.modelName === "demo" ? "Mở file 3D của bạn để dựng cây khớp." : "Chưa có cơ cấu. Chuột phải vào cụm di chuyển trong cây, chọn “Đặt làm cụm di chuyển”, rồi bấm vào gốc cố định."));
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
  const grid = el("div", "ms-joint-grid");
  const walk = (parent) => joints.filter((j) => j.parent === parent).forEach((j) => { grid.append(jointCard(j)); walk(j.id); });
  walk("");
  box.append(grid);
}

function setActions(key, list) {
  state.kin.actions[key] = list;
  state.kin.edited[key] = true;
  changed();
}
/* ---------- the product: who holds it, when it is let go, where it slides ---------- */
const DOES = [["grab", "gắn theo cơ cấu / tool"], ["ride", "đi theo (từ đầu công đoạn)"], ["release", "được nhả ra"], ["rest", "đặt cố định lên mặt"], ["move", "trượt đến mặt"], ["fall", "rơi tự do đến"]];
function setSteps(key, steps) {
  const product = state.kin.product;
  product.events[key] = steps;
  product.edited[key] = true;
  changed();
}
const jointOf = (path) => state.kin.joints.map((j) => ({ id: j.id, depth: Math.max(-1, ...j.nodes.filter((n) => path === n || path.startsWith(n + "/")).map((n) => n.length)) }))
  .filter((x) => x.depth >= 0).sort((a, b) => b.depth - a.depth)[0]?.id || "";
function pickPlace(key, index) {
  if (window.H871MotionSetup?.active()) { page.say("Hãy Accept hoặc Huỷ bảng thiết lập cơ cấu trước.", true); return; }
  page.say("Bấm vào đúng điểm trên mặt mà sản phẩm sẽ tới. Mặt đó thuộc cơ cấu nào thì sản phẩm cố định theo cơ cấu đó. Nhấn Esc để thôi.", false, true);
  const stop = () => { removeEventListener("keydown", escape); page.setPicking(null); };
  const escape = (e) => { if (e.key === "Escape") { stop(); page.say("Đã thôi chọn."); page.changed(); } };
  addEventListener("keydown", escape);
  page.setPicking((spot) => {
    if (state.kin.product.nodes.some((n) => spot.path === n || spot.path.startsWith(n + "/"))) { page.say("Đó là sản phẩm. Hãy bấm vào mặt đỡ sản phẩm.", true, true); return; }
    stop();
    // A flat face gives the tilt; anything else (a trough, an edge) supports the product from below.
    let normal = [0, 1, 0];
    if (spot.face?.type === "plane") {
      const eye = page.camera.position.toArray().map((v, i) => v / state.unit - spot.point[i]);
      const side = spot.face.axis.reduce((s, n, i) => s + n * eye[i], 0) < 0 ? -1 : 1;
      normal = spot.face.axis.map((n) => n * side);
    }
    const steps = K.stepList(state.kin.product.events[key]).map((s, i) => (i === index ? { do: s.do, ...(s.seconds ? { seconds: s.seconds } : {}), carrier: jointOf(spot.path), to: spot.point.map(round), normal } : s));
    setSteps(key, steps);
    const joint = state.kin.joints.find((j) => j.id === jointOf(spot.path));
    page.say("Đã chọn điểm đến. Sản phẩm cố định theo " + (joint ? "“" + joint.name + "”." : "khung máy (đứng yên)."));
  });
}
// Time a loose step would take under gravity alone, next to the time the chart gives it.
function physics(step, found) {
  if (!found || (step.do !== "move" && step.do !== "fall")) return null;
  const mu = state.kin.product.mu, length = "đi " + round(found.travel) + " mm, hạ " + round(found.drop) + " mm";
  const t = step.do === "fall" ? K.fallTime(found.drop) : K.slideTime(found.travel, found.drop, mu);
  if (t) return el("small", "ms-hint", length + " · theo trọng lực ≈ " + Number(t.toFixed(2)) + " s");
  return el("small", "ms-warn", length + " · " + (step.do === "fall" ? "điểm đến không thấp hơn: không rơi được" : "dốc không đủ thắng ma sát: cần có lực đẩy"));
}
function productSteps(r, report) {
  const steps = K.stepList(state.kin.product.events[r.key]), box = el("div", "ms-product");
  const carriers = state.kin.joints.filter((j) => !j.jaw).map((j) => [j.id, j.name]);
  steps.forEach((step, i) => {
    const line = el("div", "ms-jrow"), travels = K.TRAVELS.includes(step.do);
    const update = (next) => setSteps(r.key, steps.map((s, n) => (n === i ? next : s)));
    line.append(el("span", "ms-tag product", "SP " + (i + 1)), select(DOES, step.do, (does) => {
      const carrier = step.carrier || (does === "grab" || does === "ride" ? carriers[0]?.[0] : "") || "";
      update(K.TRAVELS.includes(does) ? { ...step, do: does, carrier } : does === "release" ? { do: does } : { do: does, carrier });
    }, "Bước của sản phẩm"));
    if (step.do === "grab" || step.do === "ride") line.append(select(carriers, step.carrier, (v) => update({ ...step, carrier: v }), "Cơ cấu giữ sản phẩm"));
    if (travels) {
      line.append(button("📍 Chọn điểm đến", () => pickPlace(r.key, i)),
        el("small", "ms-hint", "cố định theo"), select([["", "Khung máy"], ...carriers], step.carrier || "", (v) => update({ ...step, carrier: v }), "Sản phẩm cố định theo"),
        number(step.seconds || "", (v) => update({ ...step, seconds: v > 0 ? v : 0 }), "Thời gian của bước (s), để 0 là tự chia"), el("small", "ms-hint", "s"),
        el("small", step.to && !step.guess ? "ms-ok" : "ms-warn", !step.to ? "chưa có điểm đến" : step.guess ? "≈ vị trí ước lượng" : "✓ đã chọn"));
    }
    line.append(button("✕", () => setSteps(r.key, steps.filter((_, n) => n !== i))));
    const note = physics(step, report.travels.find((x) => x.key === r.key && x.index === i));
    if (note) line.append(note);
    box.append(line);
  });
  const add = (step) => setSteps(r.key, [...steps, step]);
  const slope = report.steep.find((x) => x.key === r.key);
  if (slope && !steps.some((s) => s.do === "move" || s.do === "fall")) {
    const warn = el("div", "ms-jrow");
    warn.append(el("small", "ms-warn", "Mặt đang đỡ SP nghiêng " + Math.round(slope.tilt) + "°, quá góc ma sát " + Math.round(K.frictionAngle(state.kin.product.mu)) + "°: SP sẽ tự trượt."),
      button("+ trượt", () => add({ do: "move", carrier: "" })), button("+ rơi", () => add({ do: "fall", carrier: "" })));
    box.append(warn);
  }
  const next = !steps.length ? { do: "grab", carrier: carriers[0]?.[0] || "" } : steps[steps.length - 1].do === "grab" ? { do: "release" } : { do: "rest", carrier: "" };
  box.append(button("+ bước sản phẩm", () => add(next)));
  return box;
}
function productHead() {
  const product = state.kin.product, head = el("div", "ms-jrow");
  head.append(el("span", "ms-tag product", "Sản phẩm"));
  product.nodes.forEach((path) => {
    const chip = el("span", "ms-chip");
    const show = el("button", "", leaf(path));
    show.type = "button";
    show.onclick = () => page.select(path);
    const drop = el("button", "", "✕");
    drop.type = "button";
    drop.setAttribute("aria-label", "Bỏ sản phẩm " + leaf(path));
    drop.onclick = () => { product.nodes = product.nodes.filter((n) => n !== path); product.chosen = true; changed(); };
    chip.append(show, drop);
    head.append(chip);
  });
  if (product.nodes.length) {
    head.append(el("small", "ms-hint", "Hệ số ma sát"), number(product.mu, (v) => { product.mu = Math.min(1.5, Math.max(0, v)); changed(); }, "Hệ số ma sát giữa sản phẩm và mặt đỡ"));
  }
  if (!product.nodes.length) head.append(el("small", "ms-warn", "Chưa biết chi tiết nào là sản phẩm: chuột phải vào nó trong cây, chọn “Đặt làm sản phẩm”."));
  return head;
}
page.onMenu((path, item) => {
  if (!page.kinOn()) return;
  item("📦 Đặt làm sản phẩm", () => {
    state.kin.product.nodes = [path];
    state.kin.product.chosen = true;
    changed();
    page.say("Sản phẩm: " + leaf(path));
  });
});

function renderActions() {
  const box = $("ms-acts"), joints = state.kin.joints;
  box.textContent = "";
  if (!state.records.length) { box.append(el("p", "ms-hint", "Chưa có Time Chart. Chọn biểu đồ đã lưu hoặc dán từ Excel.")); return; }
  box.append(el("p", "ms-ok", "Cycle time: " + round(page.M.cycleTime(state.records)) + " s · " + state.records.length + " công đoạn."));
  box.append(productHead());
  const options = joints.map((j) => [j.id, j.name]);
  const report = state.kin.product.nodes.length ? page.productReport() : null;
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
    const read = state.kin.ai?.joints === K.jointSignature(joints) ? state.kin.ai.ops[r.key] : null;
    if (read) {
      const line = el("div", "ms-jrow");
      line.append(el("small", read.confidence === "low" ? "ms-warn" : "ms-hint", "🤖 " + read.note + (read.confidence === "low" ? " (AI chưa chắc, đang dùng luật)" : "")));
      // Offer the AI's version wherever it is not the one in use.
      const same = (a, b) => JSON.stringify(a.map((x) => [x.joint, x.to, x.value ?? null]).sort()) === JSON.stringify(b.map((x) => [x.joint, x.to, x.value ?? null]).sort());
      if (read.actions.length && !same(read.actions, list)) line.append(button("Dùng đề xuất AI", () => setActions(r.key, read.actions)));
      side.append(line);
    }
    if (report) side.append(productSteps(r, report));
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
$("ms-kin-add").addEventListener("click", () => { if (state.nodes.has(state.selected)) window.H871MotionSetup?.choose(state.selected); });
$("ms-kin-off").addEventListener("click", () => {
  if (!confirm("Xoá cây khớp và quay về cách gắn từng công đoạn?")) return;
  state.kin = { joints: [], actions: {}, edited: {}, off: true, product: { nodes: [], events: {}, edited: {}, chosen: false, mu: state.kin.product.mu } };
  changed();
});
$("ms-kin-redo").addEventListener("click", () => { state.kin.actions = {}; state.kin.edited = {}; state.kin.product.events = {}; state.kin.product.edited = {}; changed(); });

page.onRender(render);
page.onReset(() => { $("ms-hits").textContent = ""; });
// Selecting a part enables "add joint".
new MutationObserver(() => { $("ms-kin-add").disabled = !state.nodes.has(state.selected); }).observe($("ms-selected"), { childList: true });
render();

/* Motion Simulator assistant: chat, proposals the user confirms, saved experience and setups. */
import * as THREE from "three";
import { findInterference } from "./motion-check.js?v=20270101-steps1";

const page = window.H871MotionPage;
const { state, M } = page;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const button = (text, onclick) => { const b = el("button", "back-button", text); b.type = "button"; b.onclick = onclick; return b; };
const leaf = (path) => path.split("/").pop().replace(/#\d+$/, "");

const cfg = window.H871_SUPABASE_CONFIG;
const client = cfg?.url && window.supabase?.createClient ? window.supabase.createClient(cfg.url, cfg.anonKey) : null;
let userId = "", concept = { text: "", pdf: "", name: "" }, history = [], findings = [], undo = null, busy = false;

function bubble(role, text) {
  const b = el("div", "ms-msg " + role, text);
  $("ms-log").append(b);
  b.scrollIntoView({ block: "nearest" });
  return b;
}

/* ---------- what the AI gets to see ---------- */
function collectParts() {
  const all = [];
  for (const [path, node] of state.nodes) {
    const box = new THREE.Box3().setFromObject(node);
    if (box.isEmpty()) continue;
    const size = box.getSize(new THREE.Vector3()).divideScalar(state.unit);
    all.push({ path, node, depth: path.split("/").length, size, center: box.getCenter(new THREE.Vector3()).divideScalar(state.unit), volume: size.x + size.y + size.z });
  }
  // Keep every linked part, then the shallowest and largest ones.
  const linked = new Set(Object.values(state.links).map((l) => l.node));
  const picked = all.sort((a, b) => linked.has(b.path) - linked.has(a.path) || a.depth - b.depth || b.volume - a.volume).slice(0, 300);
  const id = new Map(picked.map((p, i) => [p.path, i]));
  const parts = picked.map((p, i) => ({
    id: i, name: leaf(p.path), parent: id.get(p.path.split("/").slice(0, -1).join("/")) ?? null,
    size: p.size.toArray(), center: p.center.toArray()
  }));
  return { picked, id, parts };
}

// Catalogue data read from the model, sent along so the AI need not guess strokes.
const partHints = () => page.recognise().slice(0, 20).map((p) => ("Linh kiện nhận từ mã/tên — cụm \"" + leaf(p.path) + "\": " + window.H871Parts.describe(p)).slice(0, 300));

const COLORS = [["đỏ", 0xef4444], ["xanh lá", 0x22c55e], ["xanh dương", 0x3b82f6], ["vàng", 0xfacc15], ["tím", 0xa855f7], ["cam", 0xf97316], ["lục lam", 0x06b6d4], ["hồng", 0xec4899], ["nâu", 0x92400e], ["xanh ô liu", 0x65a30d], ["xanh navy", 0x1e3a8a], ["đỏ đậm", 0x7f1d1d]];

// Three views with the largest separate parts painted in different colours.
function snapshots(picked, id) {
  state.playing = false;
  page.applyPose(0);
  const chosen = [];
  const inside = (a, b) => a === b || a.startsWith(b + "/");
  for (const p of [...picked].sort((a, b) => b.depth - a.depth || b.volume - a.volume)) {
    // A mesh that carries children (a rod with its plate) keeps its own colour.
    if (!p.node.isMesh && chosen.some((c) => inside(c.path, p.path) || inside(p.path, c.path))) continue;
    chosen.push(p);
  }
  chosen.sort((a, b) => b.volume - a.volume).splice(COLORS.length);
  const model = state.model.clone(true), paint = [];
  const find = (path) => {
    const chain = [];
    for (let o = state.nodes.get(path); o !== state.model; o = o.parent) chain.unshift(o.parent.children.indexOf(o));
    return chain.reduce((o, i) => o.children[i], model);
  };
  const grey = new THREE.MeshStandardMaterial({ color: 0x9ca3af });
  model.traverse((o) => { o.layers.set(0); if (o.isMesh) o.material = grey; });
  // Shallow first, so a child colour overrides its parent.
  chosen.map((p, i) => [p, i]).sort((a, b) => a[0].depth - b[0].depth).forEach(([p, i]) => {
    const mat = new THREE.MeshStandardMaterial({ color: COLORS[i][1] });
    paint.push(mat);
    find(p.path).traverse((o) => { if (o.isMesh) o.material = mat; });
  });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xffffff);
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(1, 2, 1.5);
  scene.add(model, new THREE.HemisphereLight(0xffffff, 0x475569, 1.8), sun);
  const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()).length() || 1, c = box.getCenter(new THREE.Vector3());
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(768, 576);
  const images = [[0.6, 0.45, 0.75], [0, 1.1, 0.001], [0, 0, 1.1]].map((dir) => {
    const cam = new THREE.PerspectiveCamera(40, 4 / 3, size / 1000, size * 20);
    cam.position.copy(c).add(new THREE.Vector3(...dir).multiplyScalar(size));
    cam.lookAt(c);
    renderer.render(scene, cam);
    return renderer.domElement.toDataURL("image/jpeg", 0.8).split(",")[1];
  });
  renderer.dispose();
  renderer.forceContextLoss();
  [grey, ...paint].forEach((m) => m.dispose());
  page.applyPose(state.t);
  const legend = "Ảnh 1 nhìn chéo, ảnh 2 nhìn từ +Y, ảnh 3 nhìn từ +Z. Màu → id cụm: " + chosen.map((p, i) => COLORS[i][0] + "=" + id.get(p.path)).join(", ") + ". Màu xám: phần còn lại.";
  return { images, legend };
}

/* ---------- ask ---------- */
const AUTO = "Chạy thử tự động: đề xuất cụm, kiểu chuyển động, trục và hành trình cho TẤT CẢ công đoạn có chuyển động cơ khí, kể cả khi phải ước lượng. Công đoạn đi và về dùng cùng cụm, cùng trục, value ngược dấu.";

// mode: "" proposals to tick, "auto" trial run, "fix" apply the correction straight away.
async function ask(message, mode = "", mechanism = "") {
  if (busy) return bubble("ai", "AI đang xử lý yêu cầu trước, đợi một chút.");
  if (!client || !userId) return bubble("ai", "Hãy đăng nhập H871 (quyền editor hoặc admin) để dùng trợ lý AI.");
  if (!$("ms-consent").checked) return bubble("ai", "Hãy tích ô đồng ý gửi dữ liệu lên Gemini trước.");
  if (!state.records.length || !state.model) return bubble("ai", "Cần có file 3D và Time Chart trước.");
  if (state.records.length > 150) return bubble("ai", "Time Chart có hơn 150 công đoạn. Hãy dùng phần nhỏ hơn.");
  busy = true;
  setBusy(true);
  if (message) bubble("user", mode === "auto" ? "Chạy thử tự động" : (mechanism ? "[" + mechanism + "] " : "") + message);
  const sent = mechanism ? "Sửa cơ cấu " + JSON.stringify(mechanism) + ", chỉ thay đổi công đoạn của cơ cấu này. " + message : message;
  const wait = bubble("ai h871-busy", "Đang xử lý… có thể mất vài chục giây."), from = Date.now();
  // A running count shows the request is still alive.
  const tick = setInterval(() => { wait.textContent = "AI đang xử lý… " + Math.round((Date.now() - from) / 1000) + " giây"; }, 1000);
  try {
    const { picked, id, parts } = collectParts();
    const shots = $("ms-images").checked ? snapshots(picked, id) : { images: [], legend: "" };
    const current = state.records.map((r, op) => ({ op, link: state.links[r.key] })).filter((x) => x.link && id.has(x.link.node))
      .map((x) => ({ op: x.op, part: id.get(x.link.node), type: x.link.type, axis: x.link.axis, value: x.link.value }));
    const records = state.records, model = state.modelName, orient = page.layoutKey();
    const { data, error } = await client.functions.invoke("ai-motion", {
      body: {
        modelName: model, message: sent, parts, current, history, conceptText: concept.text, pdfBase64: concept.pdf, ...shots,
        findings: [...partHints(), ...M.checks(records, state.links, state.nodes).map((c) => c.text), ...findings],
        operations: records.map((r, i) => ({ id: i, mechanism: r.mechanism, operation: r.operation, start: r.start, duration: r.duration }))
      }
    });
    if (error) {
      let detail = "";
      try { detail = (await error.context.json()).message || ""; } catch { /* no JSON body */ }
      throw new Error(detail || "Không gọi được hàm ai-motion (có thể chưa được deploy).");
    }
    wait.remove();
    if (records !== state.records || model !== state.modelName || orient !== page.layoutKey()) return bubble("ai", "Dữ liệu đã đổi trong lúc chờ, hãy hỏi lại.");
    history.push({ role: "user", text: sent || "Đề xuất liên kết" }, { role: "ai", text: [data.reply, ...data.questions].join("\n") });
    history = history.slice(-8);
    if (mode === "auto") runAuto(data, picked, records);
    else if (mode === "fix") runFix(data, picked, records, mechanism);
    else showAnswer(data, picked, records);
  } catch (err) {
    wait.classList.remove("h871-busy");
    wait.textContent = err.message;
  } finally {
    clearInterval(tick);
    busy = false;
    setBusy(false);
  }
}

function undoButton(box) {
  box.append(button("Hoàn tác", () => {
    if (!undo) return;
    [state.links, state.carriedBy] = JSON.parse(undo);
    undo = null;
    page.setPlaying(false);
    page.changed();
  }));
}

// Applies every proposal to operations that have no part yet, mirrors the returns and plays.
function runAuto(data, picked, records) {
  const locked = new Set(records.filter((r) => state.links[r.key]?.node || state.links[r.key]?.type === "none").map((r) => r.key));
  undo = JSON.stringify([state.links, state.carriedBy]);
  let applied = 0;
  data.changes.forEach((c) => {
    const r = records[c.op], path = picked[c.part].path;
    if (locked.has(r.key)) return;
    const unsure = c.confidence === "low" || c.basis === "guess";
    let value = c.value;
    // A movement with no number would look broken: take the part's own size, or a quarter turn.
    const empty = c.type !== "none" && !value;
    if (empty) value = c.type === "rotate" ? 90 : Math.round(picked[c.part].size.getComponent("xyz".indexOf(c.axis))) || 50;
    state.links[r.key] = { node: path, type: c.type, axis: c.axis, value, ...((unsure || empty) && c.type !== "none" ? { estimated: true } : {}) };
    if (c.carriedBy !== null && !state.carriedBy[path]) state.carriedBy[path] = picked[c.carriedBy].path;
    applied++;
  });
  const { links, filled } = M.completePairs(records, state.links, locked);
  state.links = links;
  const coded = page.applyPartCodes();
  state.t = 0;
  page.changed();
  page.setPlaying(true);
  const open = records.filter((r) => !state.links[r.key]?.node).length;
  const guessed = records.filter((r) => state.links[r.key]?.estimated).length;
  const box = bubble("ai", (data.reply ? data.reply + "\n\n" : "") + "Đang chạy bản nháp: AI gắn " + applied + " công đoạn, ghép đi/về " + filled.length +
    ", còn " + open + " chưa gắn, " + guessed + " giá trị ước lượng (≈). Đây chưa phải thông số thiết kế." +
    (coded ? " Lấy hành trình theo mã linh kiện cho " + coded + " công đoạn." : "") +
    (locked.size ? " Giữ nguyên " + locked.size + " công đoạn bạn đã gắn." : ""));
  if (data.questions.length) {
    const list = el("ol");
    data.questions.forEach((q) => list.append(el("li", "", q)));
    box.append(el("strong", "", "Trả lời để chính xác hơn:"), list);
  }
  undoButton(box);
}

const BASIS = { document: "theo tài liệu", lesson: "theo kinh nghiệm", name: "theo tên cụm", guess: "suy đoán" };
// The assistant still works on the old per-operation links, so it rests while the joint tree is used.
const AI_BUTTONS = ["ms-send", "ms-propose", "ms-auto", "ms-fix"];
const lockButtons = () => { AI_BUTTONS.forEach((id) => { $(id).disabled = busy || page.kinOn(); }); $("ms-ai-note").hidden = !page.kinOn(); };
const setBusy = (on) => { busy = on; lockButtons(); };
page.onRender(lockButtons);
lockButtons();

// Applies the AI's correction at once; the user can undo it.
function runFix(data, picked, records, mechanism) {
  undo = JSON.stringify([state.links, state.carriedBy]);
  const changed = new Set(), done = [];
  let kept = 0;
  data.changes.forEach((c) => {
    const r = records[c.op], path = picked[c.part].path;
    // A card's comment only touches that mechanism; a general one leaves confirmed operations alone.
    if (mechanism && r.mechanism !== mechanism) return;
    if (!mechanism && state.links[r.key]?.confirmed) { kept++; return; }
    state.links[r.key] = { node: path, type: c.type, axis: c.axis, value: c.value, ...(c.basis === "guess" && c.type !== "none" ? { estimated: true } : {}) };
    if (c.carriedBy !== null) state.carriedBy[path] = picked[c.carriedBy].path;
    changed.add(r.key);
    done.push(r.operation + " → " + leaf(path) + (c.type === "none" ? ": đứng yên" : ": " + (c.type === "move" ? "tịnh tiến " : "quay ") + c.axis.toUpperCase() + " " + c.value + (c.type === "move" ? " mm" : "°")));
  });
  const mirrored = M.mirrorPartners(records, state.links, changed, !mechanism);
  state.links = mirrored.links;
  if (changed.size) {
    page.changed();
    if (mechanism) { page.setSolo(mechanism); page.renderMechanisms(); }
    page.setPlaying(true);
  }
  const box = bubble("ai", (data.reply ? data.reply + "\n\n" : "") + (changed.size
    ? "Đã sửa " + changed.size + " công đoạn" + (mirrored.filled.length ? " và " + mirrored.filled.length + " công đoạn đi/về tương ứng" : "") + ":\n• " + done.join("\n• ")
    : "Không có thay đổi nào được áp dụng.") + (kept ? "\nGiữ nguyên " + kept + " công đoạn đã xác nhận (nhắn ở thẻ cơ cấu nếu muốn sửa)." : ""));
  if (data.questions.length) {
    const list = el("ol");
    data.questions.forEach((q) => list.append(el("li", "", q)));
    box.append(el("strong", "", "Cần bạn trả lời:"), list);
  }
  if (changed.size) undoButton(box);
  lessonButtons(box, data, picked, records);
}

function showAnswer(data, picked, records) {
  const orient = page.layoutKey();
  const box = bubble("ai", data.reply || "Đã xem xong.");
  if (data.questions.length) {
    const list = el("ol");
    data.questions.forEach((q) => list.append(el("li", "", q)));
    box.append(el("strong", "", "Cần bạn trả lời:"), list);
  }
  if (data.changes.length) {
    const rows = data.changes.map((c) => {
      const r = records[c.op], path = picked[c.part].path, label = el("label", "ms-change " + c.confidence);
      const check = el("input");
      check.type = "checkbox";
      check.checked = c.confidence !== "low";
      const what = c.type === "none" ? "đứng yên" : (c.type === "move" ? "tịnh tiến " : "quay ") + c.axis.toUpperCase() + " " + c.value + (c.type === "move" ? " mm" : "°");
      const carry = c.carriedBy === null ? "" : " · đi theo " + leaf(picked[c.carriedBy].path);
      label.append(check, el("span", "", r.mechanism + " · " + r.operation + " → " + leaf(path) + ": " + what + carry + " [" + BASIS[c.basis] + "] " + c.reason));
      box.append(label);
      return { check, c, r, path };
    });
    box.append(button("Áp dụng mục đã chọn", () => {
      if (orient !== page.layoutKey()) return bubble("ai", "Mô hình đã được xoay hoặc đổi cụm, hãy hỏi lại.");
      if (records !== state.records) return bubble("ai", "Time Chart đã đổi, đề xuất này không còn dùng được.");
      undo = JSON.stringify([state.links, state.carriedBy]);
      rows.filter((x) => x.check.checked).forEach(({ c, r, path }) => {
        state.links[r.key] = { node: path, type: c.type, axis: c.axis, value: c.value };
        if (c.carriedBy !== null) state.carriedBy[path] = picked[c.carriedBy].path;
      });
      page.changed();
      undoButton(bubble("ai", "Đã áp dụng. Bấm Play để xem, hoặc Hoàn tác nếu chưa đúng."));
    }));
  }
  lessonButtons(box, data, picked, records);
}

function lessonButtons(box, data, picked, records) {
  data.lessons.forEach((l) => {
    const line = el("div", "ms-change");
    line.append(el("span", "", "Ghi nhớ: " + l.note));
    line.append(button("Lưu kinh nghiệm này", async (e) => {
      const r = l.op === null ? null : records[l.op];
      const ok = await addLessons([{ note: l.note, part_name: l.part === null ? "" : leaf(picked[l.part].path), mechanism: r?.mechanism || "", operation: r?.operation || "" }]);
      if (ok) e.target.replaceWith(el("em", "", "đã lưu"));
    }));
    box.append(line);
  });
}

$("ms-send").addEventListener("click", () => {
  const text = $("ms-input").value.trim();
  if (!text) return;
  $("ms-input").value = "";
  ask(text);
});
$("ms-propose").addEventListener("click", () => ask(""));
$("ms-auto").addEventListener("click", () => ask(AUTO, "auto"));
$("ms-fix").addEventListener("click", () => {
  const text = $("ms-input").value.trim();
  if (!text) return bubble("ai", "Hãy nhập nhận xét cần sửa vào ô phía trên.");
  if (busy) return ask(text);
  $("ms-input").value = "";
  ask(text, "fix");
});
page.aiFix = (text, mechanism) => {
  $("ms-log").scrollIntoView({ block: "nearest" });
  ask(text, "fix", mechanism);
};
$("ms-concept").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  concept = { text: "", pdf: "", name: "" };
  if (!file) return;
  if (file.name.toLowerCase().endsWith(".pdf")) {
    if (file.size > 4 * 1024 * 1024) { bubble("ai", "PDF quá 4 MB, hãy tách các trang liên quan."); e.target.value = ""; return; }
    concept.pdf = await new Promise((done) => { const r = new FileReader(); r.onload = () => done(String(r.result).split(",")[1]); r.readAsDataURL(file); });
  } else concept.text = (await file.text()).slice(0, 12000);
  concept.name = file.name;
  bubble("ai", "Đã nhận concept " + file.name + ". File chỉ được gửi đi khi bạn hỏi AI.");
});

/* ---------- experience ---------- */
async function addLessons(list) {
  if (state.modelName === "demo") { bubble("ai", "Cụm mẫu không lưu vào kinh nghiệm."); return false; }
  if (!client || !userId) { bubble("ai", "Hãy đăng nhập để lưu kinh nghiệm."); return false; }
  const { error } = await client.from("motion_lessons").insert(list.map((l) => ({ model_name: state.modelName, link: {}, ...l, created_by: userId })));
  if (error) { bubble("ai", "Chưa lưu được kinh nghiệm: " + error.message); return false; }
  loadLessons();
  return true;
}

// With a joint tree, what is worth remembering is the rows the user corrected by hand.
async function learnCorrections() {
  const name = (id) => state.kin.joints.find((j) => j.id === id)?.name || "";
  const list = state.records.filter((r) => state.kin.edited[r.key] || state.kin.product.edited[r.key]).map((r) => {
    const actions = (state.kin.actions[r.key] || []).map((a) => ({ joint: name(a.joint), ...(a.value !== undefined ? { value: a.value } : { to: a.to }) }));
    const product = window.H871Kin.stepList(state.kin.product.events[r.key]).map((s) => ({ do: s.do, ...(s.carrier ? { joint: name(s.carrier) } : {}) }));
    return { part_name: "", mechanism: r.mechanism.slice(0, 200), operation: r.operation.slice(0, 200), link: { actions, product }, note: "" };
  }).filter((l) => JSON.stringify(l.link).length < 1500);
  if (!list.length) return bubble("ai", "Chưa có dòng nào bạn sửa trong Bảng hành trình.");
  if (!client || !userId) return bubble("ai", "Hãy đăng nhập để lưu kinh nghiệm.");
  if (!confirm("Lưu " + list.length + " công đoạn bạn đã sửa làm kinh nghiệm đúng? AI sẽ làm theo ở những lần sau.")) return;
  // Newer knowledge of the same operation replaces what this user saved before.
  for (const l of list) {
    await client.from("motion_lessons").delete().eq("created_by", userId).eq("model_name", state.modelName).eq("mechanism", l.mechanism).eq("operation", l.operation).eq("part_name", "");
  }
  if (await addLessons(list)) bubble("ai", "Đã lưu " + list.length + " công đoạn vào kinh nghiệm. Bấm “AI đọc lại Time Chart” để áp dụng ngay.");
}
$("ms-learn").addEventListener("click", async () => {
  if (page.kinOn()) return learnCorrections();
  const list = state.records.map((r) => ({ r, l: state.links[r.key] })).filter((x) => x.l?.node)
    .map(({ r, l }) => ({ part_name: leaf(l.node), mechanism: r.mechanism, operation: r.operation, link: { type: l.type, axis: l.axis, value: l.value }, note: "" }));
  if (!list.length) return bubble("ai", "Chưa có liên kết nào để lưu.");
  const guessed = state.records.filter((r) => state.links[r.key]?.estimated).length;
  if (!confirm((guessed ? "Có " + guessed + " giá trị ước lượng chưa sửa. " : "") + "Lưu " + list.length + " liên kết đang dùng làm kinh nghiệm đúng? Chỉ lưu khi bạn đã xem và xác nhận chuyển động đúng.")) return;
  if (await addLessons(list)) bubble("ai", "Đã lưu " + list.length + " liên kết vào kinh nghiệm.");
});

async function loadLessons() {
  const box = $("ms-lessons");
  if (!client || !userId) { box.textContent = "Đăng nhập để xem."; return; }
  const { data, error } = await client.from("motion_lessons").select("id,model_name,part_name,mechanism,operation,link,note").order("created_at", { ascending: false }).limit(100);
  box.textContent = "";
  if (error) { box.textContent = "Chưa đọc được (database chưa có bảng motion_lessons)."; return; }
  if (!data.length) box.textContent = "Chưa có kinh nghiệm nào.";
  data.forEach((l) => {
    const line = el("div", "ms-change");
    const what = l.note || [l.mechanism, l.operation].join(" · ") + " → " + l.part_name + " " + (l.link.type || "") + " " + (l.link.axis || "").toUpperCase() + " " + (l.link.value ?? "");
    line.append(el("span", "", what + (l.model_name ? " (" + l.model_name + ")" : "")), button("✕", async () => {
      if (!confirm("Xoá mục kinh nghiệm này?")) return;
      const res = await client.from("motion_lessons").delete().eq("id", l.id).select("id");
      if (res.error || !res.data.length) bubble("ai", "Không xoá được (chỉ người tạo hoặc admin).");
      loadLessons();
    }));
    box.append(line);
  });
}

/* ---------- interference ---------- */
$("ms-collide").addEventListener("click", async () => {
  const out = $("ms-hits"), btn = $("ms-collide");
  btn.disabled = true;
  state.playing = false;
  $("bs-play").textContent = "Play (chạy)";
  out.textContent = "Đang rà…";
  out.classList.add("h871-busy");
  const snapshot = JSON.stringify([state.modelName, state.links, state.carriedBy, state.pivots, state.unit, state.orient, state.moves, state.kin]);
  try {
    const { hits, skipped } = await findInterference(page, { onProgress: (p) => { out.textContent = "Đang rà… " + Math.round(p * 100) + "%"; } });
    out.textContent = "";
    out.classList.remove("h871-busy");
    if (snapshot !== JSON.stringify([state.modelName, state.links, state.carriedBy, state.pivots, state.unit, state.orient, state.moves, state.kin])) { out.textContent = "Cấu hình đã đổi, hãy rà lại."; return; }
    findings = hits.map((h) => "Nghi va chạm: " + leaf(h.a) + " với " + leaf(h.b) + " tại " + h.t.toFixed(2) + " s");
    if (!hits.length) out.append(el("p", "ms-ok", "Không thấy bề mặt nào bắt đầu giao nhau ở các mốc đã lấy mẫu."));
    hits.forEach((h, i) => {
      const b = button(findings[i], () => { state.t = h.t; page.applyPose(h.t); page.showTime(); page.select(h.a); });
      b.classList.add("ms-hit");
      out.append(b);
    });
    out.append(el("p", "ms-hint", "Kết quả gần đúng: lấy mẫu theo thời gian, bỏ qua cặp đã chạm ở vị trí đầu và trường hợp nằm lọt hẳn bên trong. Vẫn phải kiểm tra trên CAD." + (skipped ? " Đã bỏ qua " + skipped + " chi tiết vì mô hình quá lớn." : "")));
  } catch (err) {
    out.textContent = "Không rà được: " + err.message;
  } finally {
    out.classList.remove("h871-busy");
    btn.disabled = false;
  }
});

// A different model or chart starts a new conversation context.
page.onReset(() => { history = []; findings = []; undo = null; $("ms-hits").textContent = ""; });

(async () => {
  if (client) userId = (await client.auth.getSession()).data?.session?.user?.id || "";
  loadLessons();
})();

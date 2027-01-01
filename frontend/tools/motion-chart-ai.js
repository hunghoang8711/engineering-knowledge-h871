/* Motion Simulator: the AI reads the Time Chart again whenever it changes. Its reading drives the joints
   and the product unless the user edited that operation; the rules stay as the fallback. */
const page = window.H871MotionPage;
const K = window.H871Kin;
const { state } = page;
const $ = (id) => document.getElementById(id);
const REMEMBER = "h871-motion-read-chart";

const cfg = window.H871_SUPABASE_CONFIG;
const client = cfg?.url && window.supabase?.createClient ? window.supabase.createClient(cfg.url, cfg.anonKey) : null;
let busy = false, failed = "", timer = 0;

const moving = () => state.kin.joints.filter((j) => j.type !== "none");
const ready = () => page.kinOn() && state.records.length > 0 && state.records.length <= 150 && moving().length > 0 && state.modelName !== "demo";
const signature = () => K.chartSignature(state.records, state.kin.joints);
const say = (text, warn) => { const s = $("ms-read-status"); s.textContent = text; s.className = warn ? "ms-warn" : busy ? "ms-hint h871-busy" : "ms-ok"; };

function status() {
  if (busy) return;
  const ai = state.kin.ai;
  if (!ready()) { say(""); return; }
  if (failed === signature()) return; // keep the reason on screen
  if (!ai || ai.sig !== signature()) { say($("ms-read-auto").checked ? "Time Chart đã đổi, sắp đọc lại…" : "AI chưa đọc Time Chart này.", true); return; }
  const rules = page.rules(), key = (list) => JSON.stringify((list || []).map((a) => [a.joint, a.to, a.value ?? null]).sort());
  const unsure = Object.values(ai.ops).filter((o) => o.confidence === "low").length;
  const differ = state.records.filter((r) => ai.ops[r.key]?.actions.length && key(ai.ops[r.key].actions) !== key(rules[r.key])).length;
  say("AI đã đọc " + Object.keys(ai.ops).length + " công đoạn (" + ai.model + "): " + differ + " công đoạn khác với luật, " + unsure + " công đoạn AI chưa chắc.");
}

async function read() {
  if (busy || !ready()) return;
  const sig = signature(), records = state.records, joints = state.kin.joints;
  if (!client) { say("Chưa cấu hình Supabase.", true); return; }
  const { data: session } = await client.auth.getSession();
  if (!session?.session) { failed = sig; say("Hãy đăng nhập (quyền editor hoặc admin) để AI đọc Time Chart. Đang dùng luật.", true); return; }
  busy = true;
  $("ms-read-now").disabled = true;
  say("AI đang đọc Time Chart…");
  try {
    const { data, error } = await client.functions.invoke("ai-motion", {
      body: {
        mode: "chart", modelName: state.modelName, hasProduct: state.kin.product.nodes.length > 0,
        operations: records.map((r, id) => ({ id, mechanism: r.mechanism, operation: r.operation, start: r.start, duration: r.duration })),
        joints: moving().map((j) => {
          const [min, max] = K.limits(j);
          return { id: j.id, name: j.name, unit: K.chain(joints, j.id)[0].path.split("/").slice(1, 2).join(""), type: j.type, jaw: !!j.jaw, min, max };
        })
      }
    });
    if (error) {
      let body = {};
      try { body = await error.context.json(); } catch { /* no JSON body */ }
      // The function deployed before this feature asks for parts, which a chart reading does not send.
      throw new Error(body.error === "INVALID_REQUEST" ? "Hàm ai-motion trên Supabase là bản cũ, cần deploy lại." : body.message || "Không gọi được hàm ai-motion (có thể chưa được deploy).");
    }
    // Something changed while the AI was answering: this reading is for another chart.
    if (sig !== signature()) return;
    const ops = {};
    (data?.readings || []).forEach((x) => { if (records[x.op]) ops[records[x.op].key] = { actions: x.actions || [], product: x.product || [], note: x.note, confidence: x.confidence }; });
    state.kin.ai = { sig, joints: K.jointSignature(joints), model: data.model, ops };
    failed = "";
    busy = false;
    page.changed();
  } catch (e) {
    failed = sig; // no automatic retry for the same chart, to save the free quota
    busy = false;
    say(e.message + " Đang dùng luật có sẵn.", true);
  } finally {
    busy = false;
    $("ms-read-now").disabled = false;
    if (failed !== signature()) check();
  }
}

// Called after every redraw: read once when the chart or the tree is not the one last read.
function check() {
  status();
  clearTimeout(timer);
  if (!$("ms-read-auto").checked || busy || !ready()) return;
  const sig = signature();
  if (state.kin.ai?.sig === sig || failed === sig) return;
  timer = setTimeout(read, 1500);
}

try { $("ms-read-auto").checked = localStorage.getItem(REMEMBER) === "1"; } catch { /* storage blocked */ }
$("ms-read-auto").addEventListener("change", (e) => {
  try { localStorage.setItem(REMEMBER, e.target.checked ? "1" : "0"); } catch { /* storage blocked */ }
  failed = "";
  check();
});
$("ms-read-now").addEventListener("click", () => {
  if (!ready()) { say("Cần có file 3D đã dựng cơ cấu và Time Chart.", true); return; }
  if (!$("ms-read-auto").checked) { say("Hãy tích ô đồng ý gửi dữ liệu trước.", true); return; }
  failed = "";
  read();
});
page.onRender(check);
check();

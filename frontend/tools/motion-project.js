/* Motion Simulator setups saved in H871 projects (motion_configs, migrations 0019 and 0020).
 * Project page: window.H871MotionProjects.section(). Simulator page: the project bar.
 * The 3D file is never uploaded. Database policies are the security boundary. */
(() => {
  const TABLE = "motion_configs";
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (text, cls, fn) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; };
  const link = (text, href, cls) => { const a = el("a", cls, text); a.href = href; return a; };
  const when = (t) => new Date(t).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
  const explain = (error) => (["42P01", "PGRST205"].includes(error?.code)
    ? "Chưa có bảng lưu trong Supabase: cần chạy migration 0019 rồi 0020."
    : ["42703", "PGRST204"].includes(error?.code) ? "Cần chạy file supabase/migrations/0020_motion_configs_project.sql trong Supabase."
    : error?.message || String(error));
  const page = (query) => "./motion-simulator.html?" + query;

  // ---- project page: the list of setups
  function section(client, project, canWrite) {
    const box = el("div", "detail-section"), head = el("div", "detail-section-heading"), list = el("div", "sheet-list"), message = el("p", "form-feedback");
    head.append(el("h3", "", "Motion simulations (mô phỏng chuyển động)"));
    if (canWrite) head.append(link("＋ Tạo mô phỏng mới", page("project=" + encodeURIComponent(project.id)), "sheet-btn primary"));
    box.append(head, message, list);
    const fail = (error) => { message.textContent = explain(error); message.classList.add("error"); };
    async function load() {
      list.replaceChildren(el("p", "h871-busy", "Đang tải…"));
      const { data, error } = await client.from(TABLE).select("id,title,model_name,updated_at").eq("project_id", project.id).order("updated_at", { ascending: false });
      if (error) { list.replaceChildren(); return fail(error); }
      list.replaceChildren(...data.map((s) => {
        const item = el("div", "sheet-row"), main = el("div", "sheet-main");
        main.append(link(s.title, page("motion=" + encodeURIComponent(s.id)), "sheet-title"), el("span", "muted-copy", "File 3D: " + s.model_name + " · " + when(s.updated_at)));
        item.append(main);
        if (canWrite) item.append(button("Xoá", "sheet-btn danger", async () => {
          if (!confirm("Xoá mô phỏng \"" + s.title + "\"? Không khôi phục được.")) return;
          const res = await client.from(TABLE).delete().eq("id", s.id).select("id");
          if (res.error) fail(res.error);
          else if (!res.data?.length) fail({ message: "Chỉ người tạo hoặc admin xoá được mục này." });
          else load();
        }));
        return item;
      }));
      if (!data.length) list.append(el("p", "muted-copy", "Dự án chưa có mô phỏng nào."));
    }
    load();
    return box;
  }
  window.H871MotionProjects = { section };

  // ---- simulator page: choose a project, open, save
  async function bar(root) {
    const sim = window.H871MotionPage, config = window.H871_SUPABASE_CONFIG || {};
    const note = el("span", "sheet-note");
    const say = (text, error, working) => { note.textContent = text; note.classList.toggle("error", !!error); note.classList.toggle("h871-busy", !!working); };
    const hint = (text) => root.replaceChildren(el("span", "muted-copy", text), link("Đăng nhập", "./projects.html", "sheet-btn"));
    if (!sim || !config.url || !window.supabase?.createClient) return hint("Chưa kết nối được H871 nên chưa lưu được vào dự án.");
    const client = window.supabase.createClient(config.url, config.anonKey);
    const user = (await client.auth.getSession()).data?.session?.user;
    if (!user) return hint("Đăng nhập để lưu mô phỏng vào dự án.");

    const select = (label) => { const s = el("select"); s.setAttribute("aria-label", label); return s; };
    const projects = select("Dự án"), setups = select("Mô phỏng đã lưu");
    let current = null, busy = false; // current: the saved setup on screen
    const save = button("Lưu", "sheet-btn primary", () => write(false));
    const saveNew = button("Lưu thành bản mới…", "sheet-btn", () => write(true));
    const back = link("Trang dự án", "./projects.html", "sheet-btn");
    root.replaceChildren(el("strong", "", "Dự án"), projects, setups, save, saveNew, back, note);

    const draw = () => {
      save.hidden = !current || current.model !== sim.state.modelName;
      saveNew.textContent = current ? "Lưu thành bản mới…" : "Lưu vào dự án…";
      back.hidden = !projects.value;
      back.href = "./project-detail.html?id=" + encodeURIComponent(projects.value);
    };
    // The project's own Time Charts come first in the chart list.
    const groupCharts = () => {
      const pick = document.getElementById("ms-chart"), all = [...pick.querySelectorAll("option")].filter((o) => o.value);
      if (!all.length) return;
      pick.querySelectorAll("optgroup").forEach((g) => g.remove());
      const mine = all.filter((o) => projects.value && o.dataset.project === projects.value), rest = all.filter((o) => !mine.includes(o));
      [["Của dự án này", mine], [mine.length ? "Dự án khác" : "Tất cả", rest]].forEach(([label, options]) => {
        if (!options.length) return;
        const group = el("optgroup");
        group.label = label;
        group.append(...options);
        pick.append(group);
      });
      pick.value = "";
    };
    async function listSetups() {
      let query = client.from(TABLE).select("id,title,model_name").order("updated_at", { ascending: false }).limit(100);
      query = projects.value ? query.eq("project_id", projects.value) : query.is("project_id", null);
      const { data, error } = await query;
      setups.replaceChildren(new Option(projects.value ? "— mở mô phỏng của dự án —" : "— mở mô phỏng chưa gắn dự án —", ""));
      if (error) return say(explain(error), true);
      data.forEach((s) => setups.append(new Option(s.title + " · " + s.model_name, s.id)));
      if (current && data.some((s) => s.id === current.id)) setups.value = current.id;
    }
    async function open(id) {
      say("Đang mở mô phỏng…", false, true);
      const { data, error } = await client.from(TABLE).select("id,title,model_name,data,updated_at,project_id").eq("id", id).maybeSingle();
      if (error || !data) return say(error ? explain(error) : "Không tìm thấy mô phỏng này.", true);
      current = { id: data.id, title: data.title, model: data.model_name, updated_at: data.updated_at };
      projects.value = data.project_id || "";
      groupCharts();
      await listSetups();
      try {
        const applied = sim.openSaved(data.data, (model) => {
          // Another file was chosen: the user decides whether the setup belongs to it.
          if (model !== current?.model) {
            if (confirm("Mô phỏng \"" + data.title + "\" được lưu cho file " + data.model_name + ", bạn đang mở " + model + ". Áp dụng cho file này?")) current.model = model;
            else { current = null; setups.value = ""; draw(); return false; }
          }
          say("Đã mở mô phỏng " + data.title + ".");
          draw();
          return true;
        });
        say(applied ? "Đã mở mô phỏng " + data.title + "." : "Để xem mô phỏng " + data.title + ", hãy chọn file 3D " + data.model_name + " ở mục 1 (file không được lưu trên H871).");
      } catch (err) { say(err.message, true); }
      draw();
    }
    async function write(asNew) {
      if (busy) return;
      const model = sim.state.modelName;
      if (model === "demo" || !sim.state.records.length) return say("Hãy mở file 3D và Time Chart của bạn trước khi lưu.", true);
      const row = { model_name: model, data: sim.config(), project_id: projects.value || null };
      busy = true;
      say("Đang lưu…", false, true);
      try {
        if (!asNew && current) {
          // updated_at guards against overwriting a change saved by someone else since it was opened.
          const { data, error } = await client.from(TABLE).update(row).eq("id", current.id).eq("updated_at", current.updated_at).select("updated_at").maybeSingle();
          if (error) return say("Chưa lưu được: " + explain(error), true);
          if (!data) return say("Chưa lưu được: mục này đã bị người khác sửa, hoặc bạn chỉ có quyền xem. Mở lại hoặc lưu thành bản mới.", true);
          current.updated_at = data.updated_at;
        } else {
          const title = prompt("Tên mô phỏng", model.replace(/\.[^.]+$/, ""))?.trim();
          if (!title) return say("");
          const { data, error } = await client.from(TABLE).insert({ ...row, title: title.slice(0, 160), created_by: user.id }).select("id,title,updated_at").single();
          if (error) return say("Chưa lưu được: " + explain(error), true);
          current = { ...data, model };
        }
        history.replaceState(null, "", location.pathname + "?motion=" + encodeURIComponent(current.id));
        say("Đã lưu \"" + current.title + "\"" + (projects.value ? " vào dự án " + projects.selectedOptions[0].text : "") + ". File 3D không được tải lên.");
        await listSetups();
      } finally {
        busy = false;
        draw();
      }
    }

    projects.addEventListener("change", () => { current = null; groupCharts(); listSetups(); say(""); draw(); });
    setups.addEventListener("change", () => { if (setups.value) open(setups.value); });
    window.addEventListener("h871-charts", groupCharts);
    window.addEventListener("h871-model", draw);

    const { data, error } = await client.from("projects").select("id,code,name").order("updated_at", { ascending: false });
    projects.replaceChildren(new Option("— không gắn dự án —", ""));
    if (error) say("Không tải được danh sách dự án.", true);
    else data.forEach((p) => projects.append(new Option((p.code ? p.code + " · " : "") + p.name, p.id)));
    const params = new URLSearchParams(location.search);
    projects.value = params.get("project") || "";
    if (projects.selectedIndex < 0) projects.value = "";
    groupCharts();
    draw();
    if (params.get("motion")) await open(params.get("motion"));
    else {
      await listSetups();
      if (projects.value) say("Mở file 3D và chọn Time Chart, rồi bấm “Lưu vào dự án”.");
    }
  }
  const root = document.getElementById("ms-project-bar");
  // Loaded before the page modules, which have run by the time of "load".
  if (root) window.addEventListener("load", () => bar(root));
})();

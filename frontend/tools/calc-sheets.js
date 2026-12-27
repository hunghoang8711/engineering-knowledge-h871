/* Saved calculation sheets: many per project, stored in public.project_calc_sheets (migration 0016).
 * A calculator page publishes window.h871Sheet = { kind, tool(), serialize(), load(query) };
 * the project page uses window.H871Sheets.projectSection(). Database policies are the security boundary. */
(() => {
  const PAGES = { ballscrew: "motor-calculator.html", conveyor: "conveyor-calculator.html", beltdrive: "belt-drive-calculator.html", pneumatic: "pneumatic-calculator.html", mechanism: "mechanism-simulator.html" };
  const LABELS = { ballscrew: "Ball screw (vít me bi)", conveyor: "Belt conveyor (băng tải)", beltdrive: "Pulley–belt (đai răng)", pneumatic: "Pneumatic (khí nén)", mechanism: "Mechanism simulator (mô phỏng cơ cấu)" };
  const TABLE = "project_calc_sheets";
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (text, cls, fn) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; };
  const link = (text, href, cls) => { const a = el("a", cls, text); a.href = href; return a; };
  const explain = (error) => (["42P01", "PGRST205"].includes(error?.code)
    ? "Chưa có bảng lưu trong Supabase: cần chạy file supabase/migrations/0016_project_calc_sheets.sql."
    : error?.message || String(error));
  const href = (s) => "./" + PAGES[s.kind] + "?sheet=" + encodeURIComponent(s.id);
  const when = (t) => new Date(t).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });

  // ---- project page: the list of sheets
  function projectSection(client, project, canWrite) {
    const section = el("div", "detail-section"), head = el("div", "detail-section-heading"), list = el("div", "sheet-list"), message = el("p", "form-feedback");
    head.append(el("h3", "", "Engineering calculation sheets (bảng tính kỹ thuật)"));
    section.append(head);
    if (canWrite) {
      const add = el("div", "sheet-new"); add.append(el("span", "muted-copy", "Tạo bảng tính mới:"));
      Object.keys(PAGES).forEach((kind) => add.append(link("＋ " + LABELS[kind], "./" + PAGES[kind] + "?project=" + encodeURIComponent(project.id), "sheet-btn")));
      section.append(add);
    }
    section.append(message, list);
    const fail = (error) => { message.textContent = explain(error); message.classList.add("error"); };
    async function load() {
      list.replaceChildren(el("p", "muted-copy", "Đang tải…"));
      const { data, error } = await client.from(TABLE).select("id,kind,tool,title,summary,data,updated_at").eq("project_id", project.id).order("updated_at", { ascending: false });
      if (error) { list.replaceChildren(); return fail(error); }
      list.replaceChildren(...data.map(row));
      if (!data.length) list.append(el("p", "muted-copy", "Dự án chưa có bảng tính nào."));
    }
    function row(s) {
      const item = el("div", "sheet-row"), main = el("div", "sheet-main"), sum = s.summary || {};
      main.append(link(s.title, href(s), "sheet-title"), el("span", "muted-copy", LABELS[s.kind] + (s.tool ? " · " + s.tool : "") + " · " + when(s.updated_at)));
      if (sum.key) main.append(el("span", "sheet-key", sum.key));
      item.append(main);
      if (sum.verdict) item.append(el("span", "sheet-verdict" + (sum.ok ? "" : " ng"), sum.verdict));
      if (canWrite) {
        const actions = el("div", "sheet-actions");
        actions.append(button("Nhân bản", "sheet-btn", async (e) => {
          e.currentTarget.disabled = true;
          const { data: auth } = await client.auth.getSession();
          const { error } = await client.from(TABLE).insert({ project_id: project.id, kind: s.kind, tool: s.tool, title: (s.title + " (bản sao)").slice(0, 160), data: s.data, summary: s.summary, created_by: auth.session?.user?.id });
          if (error) fail(error); else load();
        }), button("Xoá", "sheet-btn danger", async () => {
          if (!confirm("Xoá bảng tính \"" + s.title + "\"? Không khôi phục được.")) return;
          const { error } = await client.from(TABLE).delete().eq("id", s.id);
          if (error) fail(error); else load();
        }));
        item.append(actions);
      }
      return item;
    }
    load();
    return section;
  }
  window.H871Sheets = { projectSection };

  // ---- calculator pages: the save bar
  const hook = window.h871Sheet, header = document.querySelector(".main-content > .topbar");
  if (!hook || !header) return;
  const bar = el("div", "sheet-bar"); header.after(bar);
  const config = window.H871_SUPABASE_CONFIG || {};
  if (!config.url || !window.supabase?.createClient) { bar.append(el("span", "muted-copy", "Không tải được Supabase nên chưa lưu được vào dự án. Phần tính toán vẫn dùng bình thường.")); return; }
  const client = window.supabase.createClient(config.url, config.anonKey);
  const params = new URLSearchParams(location.search);
  let user = null, canWrite = false, sheet = null, saved = "", note = "", noteError = false;

  const toolName = () => hook.tool?.() || "";
  const sameTool = () => !!sheet && sheet.tool === toolName();
  const dirty = () => sameTool() && hook.serialize() !== saved;
  const summary = () => {
    const verdict = document.getElementById("bs-verdict");
    const tiles = [...(document.getElementById("bs-tiles")?.children || [])].slice(0, 3).map((t) => {
      // label (without the Vietnamese note and help button), value, unit
      const [name, value, unit] = ["span", "strong", "small"].map((tag) => t.querySelector(tag));
      const label = (name?.firstChild?.textContent || "").replace(/\s*\(.*\)/, "").trim();
      return label + ": " + (value?.textContent || "") + (unit ? " " + unit.textContent : "");
    });
    return { verdict: (verdict?.querySelector("strong")?.textContent || "").slice(0, 120), ok: !verdict?.classList.contains("ng"), key: tiles.join(" · ").slice(0, 300) };
  };
  const say = (text, error) => { note = text; noteError = !!error; draw(); };
  const setSheetUrl = () => history.replaceState(null, "", location.pathname + "?sheet=" + encodeURIComponent(sheet.id));

  let drawn = "";
  function draw() {
    const state = JSON.stringify([user?.id, canWrite, sheet?.id, sheet?.title, sameTool(), dirty(), note, noteError]);
    if (state === drawn) return;
    drawn = state;
    bar.replaceChildren();
    if (!user) bar.append(el("span", "muted-copy", "Đăng nhập để lưu bảng tính vào dự án."), link("Đăng nhập", "./projects.html", "sheet-btn"));
    else {
      if (sheet) bar.append(link(sheet.projectName, "./project-detail.html?id=" + encodeURIComponent(sheet.project_id), "sheet-project"), el("strong", "", "› " + sheet.title),
        el("span", "sheet-state" + (dirty() ? " changed" : ""), !sameTool() ? "đang xem mục khác" : dirty() ? "chưa lưu thay đổi" : "đã lưu"));
      if (!canWrite) bar.append(el("span", "muted-copy", "Tài khoản chỉ xem: không lưu được."));
      else if (sameTool()) bar.append(button("Lưu", "sheet-btn primary", save), button("Lưu thành bản mới…", "sheet-btn", openDialog));
      else bar.append(button("Lưu vào dự án…", "sheet-btn primary", openDialog));
    }
    if (note) bar.append(el("span", "sheet-note" + (noteError ? " error" : ""), note));
  }

  async function save() {
    if (window.h871SheetBlocked?.()) return say("Giá trị đang nhập chưa hợp lệ: sửa trước khi lưu.", true);
    const query = hook.serialize();
    // updated_at guards against overwriting a change saved by someone else since this sheet was opened.
    const { data, error } = await client.from(TABLE).update({ data: { v: 1, q: query }, summary: summary() }).eq("id", sheet.id).eq("updated_at", sheet.updated_at).select("updated_at").maybeSingle();
    if (error) return say("Không lưu được: " + explain(error), true);
    if (!data) return say("Bảng tính đã bị sửa hoặc xoá ở nơi khác. Tải lại trang để xem bản mới, hoặc dùng \"Lưu thành bản mới\".", true);
    sheet.updated_at = data.updated_at; saved = query; say("Đã lưu lúc " + when(data.updated_at));
  }

  async function openDialog() {
    if (window.h871SheetBlocked?.()) return say("Giá trị đang nhập chưa hợp lệ: sửa trước khi lưu.", true);
    const { data: projects, error } = await client.from("projects").select("id,code,name").order("updated_at", { ascending: false });
    if (error) return say("Không tải được danh sách dự án: " + explain(error), true);
    const dialog = el("dialog", "sheet-dialog"), form = el("form");
    const field = (label, input) => { const l = el("label"); l.append(el("span", "", label), input); form.append(l); return l; };
    const pick = el("select"); pick.name = "project";
    projects.forEach((p) => pick.add(new Option((p.code ? p.code + " · " : "") + p.name, p.id)));
    pick.add(new Option("＋ Tạo dự án mới…", "new"));
    pick.value = sheet?.project_id || params.get("project") || pick.options[0].value;
    if (!pick.value) pick.value = pick.options[0].value;
    const newName = el("input"); newName.name = "newName"; newName.maxLength = 200;
    const newCode = el("input"); newCode.name = "newCode"; newCode.maxLength = 80;
    const title = el("input"); title.name = "title"; title.maxLength = 160; title.required = true;
    title.value = sheet ? (sheet.title + " (bản mới)").slice(0, 160) : LABELS[hook.kind] + (toolName() ? " · " + toolName() : "");
    form.append(el("h3", "", "Lưu bảng tính vào dự án"));
    field("Dự án", pick);
    const extra = [field("Tên dự án mới *", newName), field("Mã dự án (không bắt buộc)", newCode)];
    const toggle = () => { const isNew = pick.value === "new"; extra.forEach((l) => (l.hidden = !isNew)); newName.required = isNew; };
    pick.addEventListener("change", toggle); toggle();
    field("Tên bảng tính *", title);
    const message = el("p", "form-feedback error"), actions = el("div", "sheet-actions"), submit = el("button", "sheet-btn primary", "Lưu"); submit.type = "submit";
    actions.append(submit, button("Huỷ", "sheet-btn", () => dialog.close()));
    form.append(message, actions); dialog.append(form); document.body.append(dialog);
    dialog.addEventListener("close", () => dialog.remove());
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!title.value.trim()) return (message.textContent = "Nhập tên bảng tính.");
      submit.disabled = true; message.textContent = "";
      const stop = (text) => { message.textContent = text; submit.disabled = false; };
      let project = projects.find((p) => p.id === pick.value);
      if (pick.value === "new") {
        if (!newName.value.trim()) return stop("Nhập tên dự án mới.");
        const made = await client.from("projects").insert({ name: newName.value.trim(), code: newCode.value.trim() || null, status: "active", created_by: user.id }).select("id,code,name").single();
        if (made.error) return stop(made.error.code === "23505" ? "Mã dự án đã được dùng." : "Không tạo được dự án: " + made.error.message);
        // Keep the new project selected so that a retry does not create it twice.
        project = made.data; projects.push(project); pick.add(new Option(project.name, project.id), 0); pick.value = project.id; toggle();
      }
      const query = hook.serialize();
      const { data, error: failed } = await client.from(TABLE).insert({ project_id: project.id, kind: hook.kind, tool: toolName(), title: title.value.trim(), data: { v: 1, q: query }, summary: summary(), created_by: user.id }).select("id,project_id,tool,title,updated_at").single();
      if (failed) return stop("Không lưu được: " + explain(failed));
      sheet = { ...data, projectName: project.name }; saved = query; setSheetUrl(); dialog.close(); say("Đã lưu vào dự án.");
    });
    dialog.showModal();
  }

  async function openSheet(id) {
    const { data, error } = await client.from(TABLE).select("id,project_id,kind,tool,title,data,summary,updated_at,projects(name)").eq("id", id).maybeSingle();
    if (error) return say("Không mở được bảng tính: " + explain(error), true);
    if (!data || data.kind !== hook.kind) return say("Không tìm thấy bảng tính này.", true);
    hook.load(data.data?.q || "");
    sheet = { ...data, projectName: data.projects?.name || "Dự án" }; saved = hook.serialize(); setSheetUrl();
    const now = summary();
    say(data.summary?.verdict && now.verdict !== data.summary.verdict ? "Lưu ý: khi lưu là \"" + data.summary.verdict + "\", tính lại hiện nay là \"" + now.verdict + "\"." : "");
  }

  let timer;
  ["input", "change", "click"].forEach((type) => document.addEventListener(type, () => { clearTimeout(timer); timer = setTimeout(() => { if (sheet) setSheetUrl(); draw(); }, 60); }));
  window.addEventListener("beforeunload", (e) => { if (canWrite && dirty()) e.preventDefault(); });

  (async () => {
    draw();
    const { data } = await client.auth.getSession();
    user = data.session?.user || null;
    if (user) {
      const found = await client.from("user_roles").select("role").eq("user_id", user.id).maybeSingle();
      canWrite = ["admin", "editor"].includes(found.data?.role);
    }
    draw();
    if (user && params.get("sheet")) await openSheet(params.get("sheet"));
  })().catch((e) => say("Lỗi kết nối: " + e.message, true));
})();

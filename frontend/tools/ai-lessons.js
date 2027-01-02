/* "Kinh nghiệm AI": the notes every H871 AI reads before it answers. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const SCOPES = [["all", "Mọi AI"], ["motion", "Motion Simulator"], ["flow", "Time Chart / cycle time"], ["analysis", "Phân tích tài liệu"]];
  const label = (scope) => (SCOPES.find((s) => s[0] === scope) || [scope, scope])[1];
  const cfg = window.H871_SUPABASE_CONFIG;
  const client = cfg?.url && window.supabase?.createClient ? window.supabase.createClient(cfg.url, cfg.anonKey) : null;
  let userId = "";

  SCOPES.forEach(([v, t]) => $("al-scope").add(new Option(t, v)));
  [["", "Tất cả"], ...SCOPES].forEach(([v, t]) => $("al-filter").add(new Option(t, v)));
  const say = (text, bad) => { $("al-message").textContent = text; $("al-message").className = bad ? "ms-warn" : "ms-ok"; };
  const explain = (error) => (["42P01", "PGRST205"].includes(error.code)
    ? "Database chưa có bảng ai_lessons. Cần chạy file supabase/migrations/0022_ai_lessons.sql trong Supabase." : error.message);

  async function load() {
    const list = $("al-list");
    if (!client || !userId) { list.textContent = "Đăng nhập H871 để xem và thêm ghi nhớ."; return; }
    let query = client.from("ai_lessons").select("id,scope,note,created_at").order("created_at", { ascending: false }).limit(200);
    if ($("al-filter").value) query = query.eq("scope", $("al-filter").value);
    const { data, error } = await query;
    list.textContent = "";
    if (error) { list.textContent = explain(error); return; }
    if (!data.length) { list.textContent = "Chưa có ghi nhớ nào."; return; }
    data.forEach((item) => {
      const row = document.createElement("div"), text = document.createElement("div"), meta = document.createElement("small"), remove = document.createElement("button");
      row.className = "al-note";
      text.textContent = item.note;
      meta.textContent = label(item.scope) + " · " + new Date(item.created_at).toLocaleDateString("vi-VN");
      text.append(meta);
      remove.type = "button";
      remove.className = "back-button";
      remove.textContent = "Xoá";
      remove.onclick = async () => {
        if (!confirm("Xoá ghi nhớ này?")) return;
        const res = await client.from("ai_lessons").delete().eq("id", item.id).select("id");
        if (res.error || !res.data.length) say("Không xoá được (chỉ người tạo hoặc admin).", true);
        load();
      };
      row.append(text, remove);
      list.append(row);
    });
  }

  $("al-add").addEventListener("click", async () => {
    const note = $("al-note").value.trim();
    if (!note) return say("Hãy nhập nội dung ghi nhớ.", true);
    if (!client || !userId) return say("Hãy đăng nhập (quyền editor hoặc admin).", true);
    $("al-add").disabled = true;
    const { error } = await client.from("ai_lessons").insert({ scope: $("al-scope").value, note, created_by: userId });
    $("al-add").disabled = false;
    if (error) return say("Chưa lưu được: " + explain(error), true);
    $("al-note").value = "";
    say("Đã lưu. AI sẽ đọc từ lần phân tích tiếp theo.");
    load();
  });
  $("al-filter").addEventListener("change", load);
  (async () => {
    if (client) userId = (await client.auth.getSession()).data?.session?.user?.id || "";
    load();
  })();
})();

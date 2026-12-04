(() => {
  const config = window.H871_SUPABASE_CONFIG || {};
  if (!window.supabase?.createClient || !config.url || !config.anonKey) return;
  const client = window.supabase.createClient(config.url, config.anonKey);
  const panel = document.querySelector("#user-admin-panel");
  const form = document.querySelector("#user-admin-form");
  const message = document.querySelector("#user-admin-message");
  const list = document.querySelector("#user-admin-list");
  if (!panel || !form || !message || !list) return;

  const say = (text, error = false) => {
    message.textContent = text;
    message.classList.toggle("error", error);
  };
  const invoke = async (body) => {
    const { data, error } = await client.functions.invoke("admin-manage-users", { body });
    if (error) throw new Error(data?.message || error.message || "Request failed");
    if (data?.error) throw new Error(data.message || data.error);
    return data;
  };
  const render = (users) => {
    list.replaceChildren();
    if (!users.length) {
      const empty = document.createElement("p");
      empty.textContent = "No username accounts have been created yet.";
      list.append(empty);
      return;
    }
    const table = document.createElement("table");
    table.className = "user-admin-table";
    const head = document.createElement("thead");
    head.innerHTML = "<tr><th>Username</th><th>Role</th><th>Created</th></tr>";
    table.append(head);
    const tbody = document.createElement("tbody");
    for (const user of users) {
      const tr = document.createElement("tr");
      for (const value of [user.username, user.role, new Date(user.created_at).toLocaleDateString()]) {
        const td = document.createElement("td");
        td.textContent = value;
        tr.append(td);
      }
      tbody.append(tr);
    }
    table.append(tbody);
    list.append(table);
  };
  const refresh = async () => {
    const result = await invoke({ action: "list" });
    render(result.users || []);
  };
  const checkAccess = async () => {
    const { data: { session } } = await client.auth.getSession();
    if (!session?.user) { panel.hidden = true; return; }
    const { data, error } = await client.from("user_roles").select("role")
      .eq("user_id", session.user.id).maybeSingle();
    if (error || data?.role !== "admin") { panel.hidden = true; return; }
    panel.hidden = false;
    try { await refresh(); } catch (error) { say(error.message, true); }
  };
  client.auth.onAuthStateChange(() => window.setTimeout(checkAccess, 0));
  window.addEventListener("h871:auth-state", checkAccess);
  checkAccess();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    say("Creating account…");
    try {
      const username = form.querySelector("#new-username").value.trim().toLowerCase();
      const password = form.querySelector("#new-user-password").value;
      const role = form.querySelector("#new-user-role").value;
      const result = await invoke({ action: "create", username, password, role });
      form.reset();
      say("Created " + result.username + " with role " + result.role + ".");
      await refresh();
    } catch (error) {
      say(error.message, true);
    } finally { submit.disabled = false; }
  });
})();

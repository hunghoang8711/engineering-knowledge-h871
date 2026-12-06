(() => {
  const config = window.H871_SUPABASE_CONFIG || {};
  if (!window.supabase?.createClient || !config.url || !config.anonKey) return;
  const client = window.supabase.createClient(config.url, config.anonKey);
  const panel = document.querySelector("#user-admin-panel");
  const form = document.querySelector("#user-admin-form");
  const message = document.querySelector("#user-admin-message");
  const list = document.querySelector("#user-admin-list");
  const auditList = document.querySelector("#user-admin-audit");
  if (!panel || !form || !message || !list) return;

  const say = (text, error = false) => {
    message.textContent = text;
    message.classList.toggle("error", error);
  };
  const invoke = async (body) => {
    const { data, error } = await client.functions.invoke("admin-manage-users", { body });
    if (error) {
      // Supabase FunctionsHttpError keeps the Edge Function Response in error.context.
      // Read its JSON body so the UI shows the actual backend reason instead of
      // the generic "Edge Function returned a non-2xx status code" message.
      let backendMessage = "";
      const response = error.context;
      if (response && typeof response.clone === "function") {
        try {
          const payload = await response.clone().json();
          backendMessage = payload?.message || payload?.error || "";
          if (payload?.error && payload?.message) backendMessage = payload.error + ": " + payload.message;
        } catch (_) {
          try { backendMessage = await response.clone().text(); } catch (_) {}
        }
      }
      const status = response?.status ? " (HTTP " + response.status + ")" : "";
      throw new Error((backendMessage || data?.message || error.message || "Request failed") + status);
    }
    if (data?.error) throw new Error(data.message || data.error);
    return data;
  };
  const actionButton = (label, action) => {
    const button = document.createElement("button");
    button.type = "button"; button.textContent = label; button.className = "user-admin-action";
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const shouldRefresh = await action();
        if (shouldRefresh === false) return;
        await refresh();
        await refreshAudit();
      } catch (error) {
        say(error.message, true);
      } finally {
        button.disabled = false;
      }
    });
    return button;
  };
  const refreshAudit = async () => {
    if (!auditList) return;
    try {
      const result = await invoke({ action: "audit_list" });
      auditList.replaceChildren();
      if (!result.logs?.length) { auditList.textContent = "No account activity recorded yet."; return; }
      const table = document.createElement("table"); table.className = "user-admin-table";
      const head = document.createElement("thead");
      head.innerHTML = "<tr><th>Time</th><th>Actor</th><th>Action</th><th>Target</th><th>Details</th></tr>";
      table.append(head);
      const body = document.createElement("tbody");
      for (const log of result.logs) {
        const tr = document.createElement("tr");
        const values = [new Date(log.created_at).toLocaleString(), log.actor_username, log.action.replaceAll("_"," "), log.target_username, JSON.stringify(log.details || {})];
        for (const value of values) { const td=document.createElement("td"); td.textContent=value; tr.append(td); }
        body.append(tr);
      }
      table.append(body); auditList.append(table);
    } catch (error) { auditList.textContent = error.message; }
  };
  const refresh = async () => {
    const result = await invoke({ action: "list" });
    render(result.users || []);
  };
  const render = (users) => {
    list.replaceChildren();
    if (!users.length) { const empty=document.createElement("p"); empty.textContent="No username accounts have been created yet."; list.append(empty); return; }
    const table=document.createElement("table"); table.className="user-admin-table";
    const head=document.createElement("thead"); head.innerHTML="<tr><th>Username</th><th>Role</th><th>Status</th><th>Created</th><th>Account actions</th></tr>"; table.append(head);
    const tbody=document.createElement("tbody");
    for (const user of users) {
      const tr=document.createElement("tr");
      const name=document.createElement("td"); name.textContent=user.username; tr.append(name);
      const roleCell=document.createElement("td");
      const role=document.createElement("select"); role.className="user-admin-inline-select";
      for (const [value,label] of [["viewer","Viewer"],["editor","Editor"],["admin","Admin"]]) { const option=document.createElement("option"); option.value=value; option.textContent=label; role.append(option); }
      role.value=user.role; role.disabled=user.status==="disabled";
      roleCell.append(role);
      roleCell.append(actionButton("Save role", async () => {
        await invoke({ action: "update_role", username: user.username, role: role.value });
        say("Role updated for " + user.username + ".");
      }));
      tr.append(roleCell);
      const statusCell=document.createElement("td"); const status=document.createElement("span"); status.className="user-admin-status "+(user.status==="disabled"?"is-disabled":"is-active"); status.textContent=user.status==="disabled"?"Disabled":"Active"; statusCell.append(status); tr.append(statusCell);
      const created=document.createElement("td"); created.textContent=new Date(user.created_at).toLocaleDateString(); tr.append(created);
      const actions=document.createElement("td"); actions.className="user-admin-row-actions";
      actions.append(actionButton(user.status === "disabled" ? "Enable" : "Disable", async () => {
        if (user.status === "active" && !confirm("Disable " + user.username + "? Active sessions will lose H871 data access and new sign-ins will be blocked.")) return false;
        await invoke({
          action: "set_status",
          username: user.username,
          status: user.status === "disabled" ? "active" : "disabled"
        });
        say(user.username + " is now " + (user.status === "disabled" ? "active" : "disabled") + ".");
      }));
      const reset=document.createElement("div"); reset.className="user-admin-reset";
      const password=document.createElement("input"); password.type="password"; password.autocomplete="new-password"; password.minLength=10; password.maxLength=128; password.placeholder="New temp password"; password.setAttribute("aria-label","Temporary password for "+user.username);
      reset.append(password);
      reset.append(actionButton("Reset", async () => {
        if (password.value.length < 10 || password.value.length > 128) throw new Error("Temporary password must be 10–128 characters.");
        if (!confirm("Reset password for " + user.username + "? The new password must be shared securely.")) return false;
        await invoke({ action: "reset_password", username: user.username, password: password.value });
        password.value = "";
        say("Password reset for " + user.username + ". Share it securely.");
      }));
      actions.append(reset); tr.append(actions); tbody.append(tr);
    }
    table.append(tbody); list.append(table);
  };
  let accessCheckId = 0;
  const concealPanel = () => {
    panel.hidden = true;
    panel.setAttribute("aria-hidden", "true");
    delete panel.dataset.adminAuthorized;
    list.replaceChildren();
    auditList?.replaceChildren();
  };
  const checkAccess = async ({ hideFirst = true } = {}) => {
    const checkId = ++accessCheckId;
    // Hide immediately for auth/focus transitions. Periodic rechecks can retain
    // the verified console while the request runs to avoid unnecessary flicker.
    if (hideFirst) concealPanel();
    try {
      const { data: { session } } = await client.auth.getSession();
      if (checkId !== accessCheckId) return;
      if (!session?.user) { concealPanel(); return; }

      // The Edge Function is the authority: it independently validates the
      // session and Admin role. A client-side role value never grants visibility.
      const result = await invoke({ action: "list" });
      if (checkId !== accessCheckId) return;

      // Re-read the session after the privileged request to avoid revealing the
      // console if the account changed while authorization was in flight.
      const { data: { session: verifiedSession } } = await client.auth.getSession();
      if (checkId !== accessCheckId || !verifiedSession?.user ||
          verifiedSession.user.id !== session.user.id) return;

      render(result.users || []);
      panel.dataset.adminAuthorized = "true";
      panel.hidden = false;
      panel.setAttribute("aria-hidden", "false");
      await refreshAudit();
    } catch (error) {
      if (checkId === accessCheckId) {
        concealPanel();
        say(error.message, true);
      }
    }
  };

  // Hide synchronously on every auth transition, before the next async check.
  client.auth.onAuthStateChange(() => {
    concealPanel();
    window.setTimeout(checkAccess, 0);
  });
  window.addEventListener("h871:auth-state", () => {
    concealPanel();
    checkAccess();
  });
  window.addEventListener("focus", checkAccess);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkAccess();
  });
  window.setInterval(() => checkAccess({ hideFirst: false }), 30000);
  concealPanel();
  checkAccess();

  form.addEventListener("submit",async(event)=>{
    event.preventDefault(); const submit=form.querySelector('button[type="submit"]'); submit.disabled=true; say("Creating account…");
    try {
      const username=form.querySelector("#new-username").value.trim().toLowerCase();
      const password=form.querySelector("#new-user-password").value;
      const role=form.querySelector("#new-user-role").value;
      const result=await invoke({action:"create",username,password,role});
      form.reset(); say("Created "+result.username+" with role "+result.role+".");
      await refresh(); await refreshAudit();
    } catch(error) { say(error.message,true); }
    finally { submit.disabled=false; }
  });
  document.querySelector("#user-admin-refresh-audit")?.addEventListener("click",refreshAudit);
})();

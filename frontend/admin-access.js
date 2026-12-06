(() => {
  const config = window.H871_SUPABASE_CONFIG || {};
  const status = document.querySelector("#admin-access-state");
  const app = document.querySelector("#admin-app");
  const logout = document.querySelector("#admin-logout");
  if (!status || !app || !window.supabase?.createClient || !config.url || !config.anonKey) {
    if (status) { status.hidden = false; status.dataset.state = "error"; status.textContent = "Administration cannot start: Supabase configuration or client library is unavailable."; }
    return;
  }

  const client = window.supabase.createClient(config.url, config.anonKey);
  let checkId = 0;
  let redirecting = false;

  const deny = (message) => {
    if (redirecting) return;
    redirecting = true;
    app.hidden = true;
    status.hidden = false;
    status.dataset.state = "error";
    status.textContent = message + " Returning to the main workspace…";
    window.setTimeout(() => window.location.replace("./index.html"), 1400);
  };

  const checkAccess = async ({ hideFirst = false } = {}) => {
    const id = ++checkId;
    if (hideFirst) app.hidden = true;
    try {
      const { data: { session }, error: sessionError } = await client.auth.getSession();
      if (id !== checkId) return;
      if (sessionError || !session?.user) return deny("Administrator sign-in is required.");

      const { data, error } = await client.functions.invoke("admin-manage-users", { body: { action: "list" } });
      if (id !== checkId) return;
      if (error || data?.error || !Array.isArray(data?.users)) {
        let reason = data?.message || data?.error || error?.message || "Administrator authorization failed.";
        const response = error?.context;
        if (response?.clone) {
          try {
            const payload = await response.clone().json();
            reason = payload?.message || payload?.error || reason;
          } catch (_) {}
        }
        return deny(reason.includes("ADMIN_REQUIRED") ? "This account does not have Administrator access." : "Access verification failed: " + reason);
      }

      const { data: { session: verifiedSession }, error: verifyError } = await client.auth.getSession();
      if (id !== checkId) return;
      if (verifyError || !verifiedSession?.user || verifiedSession.user.id !== session.user.id) {
        return deny("The active account changed during verification.");
      }

      status.hidden = true;
      app.hidden = false;
    } catch (error) {
      if (id === checkId) deny("Administration is unavailable: " + (error?.message || "verification error"));
    }
  };

  client.auth.onAuthStateChange(() => {
    app.hidden = true;
    checkAccess({ hideFirst: true });
  });
  window.addEventListener("focus", () => checkAccess({ hideFirst: true }));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkAccess({ hideFirst: true });
  });
  window.setInterval(() => checkAccess(), 15000);

  logout?.addEventListener("click", async () => {
    logout.disabled = true;
    const { error } = await client.auth.signOut();
    if (error) {
      logout.disabled = false;
      status.hidden = false;
      status.dataset.state = "error";
      status.textContent = "Sign out failed: " + error.message;
      return;
    }
    window.location.replace("./index.html");
  });

  checkAccess({ hideFirst: true });
})();
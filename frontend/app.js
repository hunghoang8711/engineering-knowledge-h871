const config = window.H871_SUPABASE_CONFIG || {};
const form = document.querySelector("#search-form");
const input = document.querySelector("#global-search");
const message = document.querySelector("#search-message");
const resultsEl = document.querySelector("#search-results");
const authForm = document.querySelector("#auth-form");
const emailInput = document.querySelector("#auth-email");
const passwordInput = document.querySelector("#auth-password");
const authMessage = document.querySelector("#auth-message");
const signUpButton = document.querySelector("#sign-up-button");
const signOutButton = document.querySelector("#sign-out-button");
const userStatus = document.querySelector("#user-status");
const connectionStatus = document.querySelector("#connection-status");
const searchButton = form?.querySelector('button[type="submit"]');

let client = null;
let currentRole = null;
let currentUser = null;

function isConfigured() {
  return typeof config.url === "string" &&
    /^https:\/\/[a-zA-Z0-9-]+\.supabase\.co$/.test(config.url) &&
    typeof config.anonKey === "string" &&
    config.anonKey.length > 20 &&
    !config.url.includes("YOUR_PROJECT_REF") &&
    !config.anonKey.includes("YOUR_SUPABASE");
}

function setAuthMessage(text, isError = false) {
  if (!authMessage) return;
  authMessage.textContent = text;
  authMessage.classList.toggle("error", isError);
}

function setSearchMessage(text, isError = false) {
  if (!message) return;
  message.textContent = text;
  message.classList.toggle("error", isError);
}

function clearResults() {
  if (resultsEl) resultsEl.replaceChildren();
}

function renderResults(groups) {
  clearResults();
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  if (!total) {
    const empty = document.createElement("p");
    empty.className = "result-empty";
    empty.textContent = "No matching records found.";
    resultsEl?.append(empty);
    return;
  }
  for (const group of groups) {
    if (!group.items.length) continue;
    const section = document.createElement("section");
    section.className = "result-group";
    const heading = document.createElement("h3");
    heading.textContent = group.label;
    section.append(heading);
    for (const item of group.items) {
      const card = document.createElement("article");
      card.className = "result-item";
      const title = document.createElement("strong");
      title.textContent = item.title || item.name || "Untitled";
      card.append(title);
      const detail = document.createElement("p");
      detail.textContent = item.description || item.summary || item.content || item.notes || item.status || item.category || "No additional details";
      card.append(detail);
      if (item.code) {
        const code = document.createElement("span");
        code.className = "result-meta";
        code.textContent = item.code;
        card.append(code);
      }
      section.append(card);
    }
    resultsEl?.append(section);
  }
}

async function loadUserState() {
  if (!client) return;
  const { data: { session }, error } = await client.auth.getSession();
  if (error) {
    setAuthMessage(error.message, true);
    return;
  }
  const signedIn = Boolean(session?.user);
  currentUser = session?.user || null;
  const authPanel = document.querySelector("#auth-panel");
  if (authPanel) { authPanel.dataset.signedIn = String(signedIn); authPanel.hidden = signedIn || !["overview","search"].includes((location.hash||"#overview").slice(1)); }
  const displayName = signedIn ? (localStorage.getItem("h871_profile_display_name") || session.user.user_metadata?.username || session.user.email.split("@")[0]) : "Sign in";
  if (userStatus) userStatus.textContent = displayName;
  const avatar = document.querySelector("#account-avatar"); if (avatar) avatar.textContent = signedIn ? displayName.charAt(0).toUpperCase() : "H";
  const setText = (id,value) => { const el=document.getElementById(id); if(el) el.textContent=value; };
  setText("account-name", signedIn ? displayName : "Guest"); setText("account-email", signedIn ? (session.user.user_metadata?.username ? "Username account" : session.user.email) : "Not signed in");
  setText("account-role", signedIn ? (currentRole || "Role not assigned") : "Public view");
  const out=document.querySelector("#menu-logout"), inn=document.querySelector("#menu-signin"); if(out)out.hidden=!signedIn;if(inn)inn.hidden=signedIn;
  syncProfileDisplay(displayName, signedIn ? (session.user.user_metadata?.username ? "Username account" : session.user.email) : "Not signed in", currentRole || (signedIn ? "Role not assigned" : "Public view"));
  if (signOutButton) signOutButton.hidden = !signedIn;
  if (signUpButton) signUpButton.hidden = true;
  if (searchButton) searchButton.disabled = !signedIn;
  currentRole = null;
  const adminNavLink = document.querySelector("#admin-nav-link");
  // Keep the link as it is while a signed-in user's role is being looked up (no hide/show blink).
  if (adminNavLink && !signedIn) {
    adminNavLink.hidden = true;
    try { sessionStorage.removeItem("h871:admin-hint"); } catch (_) {}
  }
  if (!signedIn) {
    window.dispatchEvent(new Event("h871:auth-state"));
    connectionStatus && (connectionStatus.textContent = "Supabase connected · Sign in required");
    setAuthMessage("Sign in with an authorized H871 account to access records.");
    setSearchMessage("Sign in to search H871 records.");
    return;
  }
  const { data: roleRow, error: roleError } = await client
    .from("user_roles").select("role").eq("user_id", session.user.id).maybeSingle();
  if (roleError) {
    setAuthMessage("Signed in, but role lookup failed: " + roleError.message, true);
    return;
  }
  currentRole = roleRow?.role || null;
  if (adminNavLink) adminNavLink.hidden = currentRole !== "admin";
  // Display hint only: lets the next page show the link from its first paint. It grants nothing;
  // admin.html and the admin Edge Function still verify the role on the server.
  try { if (currentRole === "admin") sessionStorage.setItem("h871:admin-hint", "1"); else sessionStorage.removeItem("h871:admin-hint"); } catch (_) {}
  connectionStatus && (connectionStatus.textContent = currentRole ? "Connected · " + currentRole : "Connected · role not assigned");
  setAuthMessage(currentRole
    ? "Signed in. Your workspace role is: " + currentRole + "."
    : "Account created/signed in, but no role is assigned yet. Ask the H871 administrator to grant viewer, editor, or admin access.", !currentRole);
  setSearchMessage(currentRole
    ? "Search across projects, customers, documents and approved knowledge entries."
    : "Your account has no assigned role yet. Records remain inaccessible until an administrator assigns one.", !currentRole);
  updateWriteAccess();
  window.dispatchEvent(new Event("h871:auth-state"));
}

if (!isConfigured() || !window.supabase?.createClient) {
  connectionStatus && (connectionStatus.textContent = "Supabase not configured");
  setAuthMessage(!isConfigured() ? "Supabase configuration is missing or still contains placeholders. Check frontend/supabase-config.js." : "The Supabase JavaScript library did not load. Refresh the page or check whether your network/browser blocks the CDN.", true);
  setSearchMessage("Search is disabled until the dedicated H871 Supabase project is configured.");
  if (searchButton) searchButton.disabled = true;
} else {
  client = window.supabase.createClient(config.url, config.anonKey);
  // Share this single client with navigation.js (loaded after this file). A second
  // createClient() on the same page creates a second auth instance on the same storage key.
  window.h871Client = client;
  connectionStatus && (connectionStatus.textContent = "Supabase configured");

  // A disabled account may still hold an unexpired access token in another browser.
  // Revalidate against the trusted Edge Function on startup, focus, tab return,
  // and periodically. Database RLS remains the authoritative data-access barrier.
  let accountCheckInFlight = false;
  let disabledLogoutInProgress = false;
  const clearPrivateWorkspace = () => {
    ["#module-records", "#search-results", "#user-admin-list", "#user-admin-audit"].forEach(selector => {
      document.querySelector(selector)?.replaceChildren();
    });
    ["#module-workspace", "#profile-workspace", "#user-admin-panel", ".workspace-editor"].forEach(selector => {
      const element = document.querySelector(selector);
      if (element) element.hidden = true;
    });
    const authPanel = document.querySelector("#auth-panel");
    if (authPanel) authPanel.hidden = false;
    setSearchMessage("This account is disabled. Sign in with an active H871 account.");
  };
  const forceDisabledLogout = async () => {
    if (disabledLogoutInProgress) return;
    disabledLogoutInProgress = true;
    clearPrivateWorkspace();
    try { await client.auth.signOut({ scope: "local" }); } catch (_) {}
    currentUser = null;
    currentRole = null;
    clearPrivateWorkspace();
    setAuthMessage("Your H871 account has been disabled by an administrator. You have been signed out.", true);
    const status = document.querySelector("#user-status");
    if (status) status.textContent = "Account disabled";
    const connection = document.querySelector("#connection-status");
    if (connection) connection.textContent = "Account disabled · Sign-in blocked";
  };
  const verifyActiveAccount = async () => {
    if (!client || accountCheckInFlight || disabledLogoutInProgress) return;
    accountCheckInFlight = true;
    try {
      const { data: { session } } = await client.auth.getSession();
      if (!session?.user) return;
      const { error } = await client.functions.invoke("check-account-status", { body: {} });
      const status = error?.context?.status;
      if (status === 401 || status === 403) await forceDisabledLogout();
      else if (error && status) console.warn("H871 account status check failed:", status, error.message);
    } catch (error) {
      console.warn("H871 account status check unavailable:", error?.message || error);
    } finally {
      accountCheckInFlight = false;
    }
  };

  // navigation.js waits on this promise for the first role instead of repeating the user_roles query.
  // It resolves with role:null when the lookup failed, in which case navigation.js looks the role up itself.
  window.h871AuthReady = loadUserState()
    .then(() => ({ userId: currentUser?.id || null, role: currentRole }))
    .catch(() => ({ userId: null, role: null }));
  verifyActiveAccount();
  window.setInterval(verifyActiveAccount, 15000);
  window.addEventListener("focus", verifyActiveAccount);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") verifyActiveAccount();
  });
  client.auth.onAuthStateChange((event) => {
    // supabase-js emits INITIAL_SESSION to every new subscriber right away. The startup
    // loadUserState()/verifyActiveAccount() above already cover it, so skip the duplicate.
    if (event === "INITIAL_SESSION") return;
    // Defer follow-up API calls so they do not run inside the auth callback.
    window.setTimeout(() => { loadUserState(); verifyActiveAccount(); }, 0);
  });
}

authForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!client) return setAuthMessage("Supabase is not configured yet.", true);
  const identity = emailInput.value.trim();
  const password = passwordInput.value;
  if (!identity || !password) return setAuthMessage("Enter your username and password.", true);
  let data, error;
  if (identity.includes("@")) {
    // Backward compatibility: existing administrator accounts can continue
    // signing in with their original email address.
    ({ data, error } = await client.auth.signInWithPassword({ email: identity, password }));
  } else {
    const result = await client.functions.invoke("username-login", {
      body: { username: identity.toLowerCase(), password }
    });
    error = result.error;
    data = result.data;
    if (!error && data?.access_token && data?.refresh_token) {
      ({ error } = await client.auth.setSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token
      }));
    } else if (!error) {
      error = new Error(data?.message || data?.error || "Username sign-in failed.");
    }
  }
  if (error) return setAuthMessage(error.message || "Invalid username or password.", true);
  setAuthMessage("Signed in successfully.");
  await loadUserState();
});

signUpButton?.addEventListener("click", async () => {
  if (!client) return setAuthMessage("Supabase is not configured yet.", true);
  const email = emailInput.value.trim();
  const password = passwordInput.value;
  if (!email || !password || password.length < 6) {
    return setAuthMessage("Enter a valid email and a password with at least 6 characters.", true);
  }
  const { data, error } = await client.auth.signUp({ email, password });
  if (error) return setAuthMessage(error.message, true);
  if (!data.session) {
    setAuthMessage("Account request created. Check your email to confirm the account, then sign in. An admin must assign your role.");
  } else {
    setAuthMessage("Account created and signed in. An admin must assign your role before you can access records.");
    await loadUserState();
  }
});

signOutButton?.addEventListener("click", async () => {
  if (!client) return;
  const { error } = await client.auth.signOut();
  if (error) return setAuthMessage(error.message, true);
  clearResults();
  setAuthMessage("Signed out.");
  await loadUserState();
});

const writeAccessLabel = document.querySelector("#write-access-label");
const writeForms = ["project-form","customer-form","document-form","knowledge-form"]
  .map(id => document.querySelector("#" + id)).filter(Boolean);

function updateWriteAccess() {
  const canWrite = ["admin","editor"].includes(currentRole);
  if (writeAccessLabel) writeAccessLabel.textContent = !currentRole ? "Sign in required" : canWrite ? "Write access · " + currentRole : "Read only · viewer";
  for (const recordForm of writeForms) {
    for (const control of recordForm.querySelectorAll("input,textarea,select,button")) control.disabled = !canWrite;
  }
}
function feedback(formId, text, isError = false) {
  const el = document.querySelector("#" + formId + "-feedback");
  if (el) { el.textContent = text; el.classList.toggle("error", isError); }
}
async function saveRecord(formId, table, makeRecord, successText) {
  const recordForm = document.querySelector("#" + formId);
  recordForm?.addEventListener("submit", async event => {
    event.preventDefault();
    if (!client) return feedback(formId, "Supabase is not configured.", true);
    if (!["admin","editor"].includes(currentRole)) return feedback(formId, "Your account has read-only access.", true);
    const { data: { session } } = await client.auth.getSession();
    if (!session?.user) return feedback(formId, "Please sign in again.", true);
    const submit = recordForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    feedback(formId, "Saving…");
    try {
      const { error } = await client.from(table).insert({ ...makeRecord(), created_by: session.user.id });
      if (error) throw error;
      recordForm.reset();
      feedback(formId, successText);
    } catch (error) {
      feedback(formId, "Save failed: " + error.message, true);
    } finally { updateWriteAccess(); }
  });
}
saveRecord("knowledge-form","knowledge_entries",() => ({
  title: document.querySelector("#knowledge-title").value.trim(),
  category: document.querySelector("#knowledge-category").value || null,
  content: document.querySelector("#knowledge-content").value.trim(),
  confidence: document.querySelector("#knowledge-confidence").value,
  review_status: "pending"
}),"Knowledge entry saved as pending review.");
updateWriteAccess();

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const query = input?.value?.trim();
  clearResults();
  if (!client) return setSearchMessage("Supabase is not configured yet.", true);
  if (!query) return setSearchMessage("Enter a keyword to search.");
  const { data: { session } } = await client.auth.getSession();
  if (!session?.user) return setSearchMessage("Sign in before searching.", true);
  if (!currentRole) return setSearchMessage("Your account has no assigned role. Ask an administrator for access.", true);

  setSearchMessage("Searching H871 records…");
  if (searchButton) searchButton.disabled = true;
  try {
    const pattern = "%" + query.replace(/[%_,]/g, " ") + "%";
    const queries = await Promise.all([
      client.from("projects").select("id,code,name,description,status").or(`name.ilike.${pattern},code.ilike.${pattern},description.ilike.${pattern}`).limit(10),
      client.from("customers").select("id,name,industry,notes").or(`name.ilike.${pattern},industry.ilike.${pattern},notes.ilike.${pattern}`).limit(10),
      client.from("documents").select("id,title,original_filename,file_type,summary,status,relative_path").or(`title.ilike.${pattern},original_filename.ilike.${pattern},summary.ilike.${pattern}`).limit(10),
      client.from("knowledge_entries").select("id,title,content,category,confidence,review_status").eq("review_status","approved").or(`title.ilike.${pattern},content.ilike.${pattern},category.ilike.${pattern}`).limit(10)
    ]);
    const labels = ["Projects", "Customers", "Documents", "Approved knowledge"];
    const errors = queries.filter(result => result.error);
    if (errors.length) throw new Error(errors[0].error.message);
    const groups = queries.map((result, index) => ({
      label: labels[index],
      items: result.data || []
    }));
    const total = groups.reduce((sum, group) => sum + group.items.length, 0);
    renderResults(groups);
    setSearchMessage(`Found ${total} matching record(s) for “${query}”.`);
  } catch (error) {
    setSearchMessage("Search failed: " + error.message, true);
  } finally {
    if (searchButton) searchButton.disabled = false;
  }
});

function syncProfileDisplay(name,email,role){const values={"profile-display-name":name,"profile-display-email":email,"profile-display-role":role,"profile-avatar":(name||"H").charAt(0).toUpperCase()};Object.entries(values).forEach(([id,v])=>{const el=document.getElementById(id);if(el)el.textContent=v;});const f=document.querySelector("#profile-name");if(f&&currentUser&&!f.value)f.value=localStorage.getItem("h871_profile_display_name")||"";}

document.querySelector("#account-toggle")?.addEventListener("click",()=>{const menu=document.querySelector("#account-menu");const open=menu.hidden;menu.hidden=!open;document.querySelector("#account-toggle").setAttribute("aria-expanded",String(open));});
document.addEventListener("click",e=>{if(!e.target.closest(".account-area")){const menu=document.querySelector("#account-menu");if(menu)menu.hidden=true;}});
document.querySelectorAll("[data-account-action]").forEach(b=>b.addEventListener("click",async()=>{const action=b.dataset.accountAction;document.querySelector("#account-menu").hidden=true;if(action==="signin"){document.querySelector("#auth-panel").hidden=false;document.querySelector("#auth-panel").scrollIntoView({behavior:"smooth"});}if(action==="logout"&&client){const {error}=await client.auth.signOut();if(error)setAuthMessage(error.message,true);else{await loadUserState();window.scrollTo({top:0,behavior:"smooth"});}}if(action==="profile"||action==="settings"){document.querySelector("#profile-workspace").hidden=false;document.querySelector("#module-workspace").hidden=true;document.querySelectorAll(".main-content > section,.main-content > .workspace-editor,.main-content > .metric-grid,.main-content > .lower-grid,.main-content > .section-heading").forEach(el=>el.hidden=true);document.querySelector("#profile-title").textContent=action==="settings"?"Profile settings":"Profile overview";}}));
document.querySelector("#profile-form")?.addEventListener("submit",e=>{e.preventDefault();const name=document.querySelector("#profile-name").value.trim();const msg=document.querySelector("#profile-feedback");if(!name){msg.textContent="Enter a display name.";return;}localStorage.setItem("h871_profile_display_name",name);syncProfileDisplay(name,currentUser?.email||"",currentRole||"Role not assigned");document.querySelector("#user-status").textContent=name;document.querySelector("#account-name").textContent=name;document.querySelector("#account-avatar").textContent=name.charAt(0).toUpperCase();msg.textContent="Display name saved in this browser.";});


// H871 account self-service: password changes are performed through Supabase Auth.
document.querySelector("#profile-password-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const feedback = document.querySelector("#profile-password-feedback");
  const password = document.querySelector("#profile-new-password").value;
  const confirmation = document.querySelector("#profile-confirm-password").value;
  const say = (text, error = false) => { feedback.textContent = text; feedback.classList.toggle("error", error); };
  if (!client) return say("Supabase is not configured.", true);
  if (password.length < 10 || password.length > 128) return say("Password must be 10–128 characters.", true);
  if (password !== confirmation) return say("Passwords do not match.", true);
  const { data: { session } } = await client.auth.getSession();
  if (!session?.user) return say("Please sign in again.", true);
  const { error } = await client.auth.updateUser({ password });
  if (error) return say(error.message, true);
  event.currentTarget.reset();
  say("Password updated successfully.");
});

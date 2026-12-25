// Test double for @supabase/supabase-js (UMD global `supabase`). Test-only; never shipped.
(function () {
  const CFG = window.__MOCK || {};
  const QUERY_MS = CFG.queryMs ?? 150;
  const SESSION_MS = CFG.sessionMs ?? 5;
  const now = () => performance.now();
  window.__log = [];
  window.__clients = 0;
  const listeners = [];

  const iso = "2026-12-01T00:00:00Z";
  const p = (id, code, name, tags) => ({ id, code, name, description: name + " description", status: "active", tags, main_concept_document_id: null, created_at: iso, updated_at: iso });
  const FIX = {
    projects: [p("p1", "TEST2026-01", "Automated Sample Handling Demonstrator", ["Pick-and-place"]), p("p2", "TEST2026-02", "Conveyor Retrofit", ["Conveyor"]), p("p3", "TEST2026-03", "Vision Inspection Cell", [])],
    documents: [
      { id: "d1", project_id: "p1", title: "Spec", original_filename: "spec.pdf", file_type: "pdf", notes: "n1", tags: [], relative_path: "p1/spec.pdf", status: "active", created_by: "u1", updated_by: null, created_at: iso, updated_at: iso },
      { id: "d2", project_id: "p1", title: "Layout", original_filename: "layout.pdf", file_type: "pdf", notes: "n2", tags: [], relative_path: "p1/layout.pdf", status: "active", created_by: "u1", updated_by: null, created_at: iso, updated_at: iso },
      { id: "d3", project_id: "p2", title: "Quote", original_filename: "quote.pdf", file_type: "pdf", notes: "", tags: [], relative_path: "p2/quote.pdf", status: "active", created_by: "u1", updated_by: null, created_at: iso, updated_at: iso },
    ],
    customers: [
      { id: "c1", name: "ACME", customer_type: "end_user", end_user_name: null, description: "Main customer", industry: "Auto", notes: "", created_at: iso },
      { id: "c2", name: "Globex", customer_type: "intermediary", end_user_name: "Initech", description: "Partner", industry: "", notes: "", created_at: iso },
    ],
    project_customers: [
      { project_id: "p1", customer_id: "c1", end_user_name: "ACME Plant" },
      { project_id: "p2", customer_id: "c2", end_user_name: "Initech" },
    ],
    knowledge_entries: [
      { id: "k1", title: "Pneumatic gripper sizing", content: "Rule of thumb", category: "Pneumatics", confidence: "high", review_status: "approved", created_at: iso },
      { id: "k2", title: "Servo tuning", content: "Start with low gain", category: "Motion", confidence: "medium", review_status: "approved", created_at: iso },
    ],
  };

  function splitCols(cols) {
    const out = []; let depth = 0, cur = "";
    for (const ch of String(cols || "*")) {
      if (ch === "(") depth++; if (ch === ")") depth--;
      if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function pick(rows, cols, table) {
    const parts = splitCols(cols);
    if (parts.includes("*")) return rows.map((r) => ({ ...r }));
    return rows.map((r) => {
      const o = {};
      for (const c of parts) {
        if (c.startsWith("customers(")) { o.customers = FIX.customers.find((x) => x.id === r.customer_id) || null; continue; }
        o[c] = r[c];
      }
      return o;
    });
  }
  function currentSession() {
    const raw = localStorage.getItem("mock-session");
    if (!raw) return null;
    const u = JSON.parse(raw);
    return { access_token: "t", user: { id: u.id, email: u.email, user_metadata: {} } };
  }
  function emit(event) { const s = currentSession(); listeners.forEach((cb) => setTimeout(() => cb(event, s), 0)); }
  window.__emitAuth = emit;

  function builder(table) {
    const st = { table, op: "select", cols: "*", filters: [], single: null, order: null };
    const b = {
      select(cols) { if (st.op === "select") st.cols = cols; return b; },
      insert() { st.op = "insert"; return b; },
      update() { st.op = "update"; return b; },
      upsert() { st.op = "upsert"; return b; },
      delete() { st.op = "delete"; return b; },
      order() { return b; }, limit() { return b; }, or() { return b; }, in() { return b; }, ilike() { return b; },
      eq(c, v) { st.filters.push([c, v]); return b; },
      maybeSingle() { st.single = "maybe"; return b; },
      single() { st.single = "one"; return b; },
      then(res, rej) { return run().then(res, rej); },
    };
    async function run() {
      const entry = { table, op: st.op, cols: st.cols, t: now() };
      window.__log.push(entry);
      await new Promise((r) => setTimeout(r, QUERY_MS));
      if (st.op === "select" && localStorage.getItem("mock-fail-" + table) === "1") {
        return { data: null, error: { message: "mock network failure" } };
      }
      if (st.op !== "select") return { data: null, error: null };
      let rows = (table === "user_roles" ? [{ role: localStorage.getItem("mock-role") || "admin" }] : (FIX[table] || [])).slice();
      for (const [c, v] of st.filters) rows = rows.filter((r) => !(c in r) || r[c] === v);
      rows = pick(rows, st.cols, table);
      if (st.single) return { data: rows[0] || null, error: null };
      return { data: rows, error: null };
    }
    return b;
  }

  window.supabase = {
    createClient() {
      window.__clients++;
      return {
        auth: {
          async getSession() { window.__log.push({ table: "(auth)", op: "getSession", t: now() }); await new Promise((r) => setTimeout(r, SESSION_MS)); return { data: { session: currentSession() }, error: null }; },
          onAuthStateChange(cb) { listeners.push(cb); setTimeout(() => cb("INITIAL_SESSION", currentSession()), 0); return { data: { subscription: { unsubscribe() {} } } }; },
          async signOut() { localStorage.removeItem("mock-session"); emit("SIGNED_OUT"); return { error: null }; },
          async signInWithPassword() { return { data: {}, error: null }; },
          async setSession() { return { error: null }; },
          async updateUser() { return { error: null }; },
        },
        from: (t) => builder(t),
        rpc: async () => ({ data: null, error: null }),
        functions: { async invoke(name) { window.__log.push({ table: "(fn)", op: name, t: now() }); await new Promise((r) => setTimeout(r, QUERY_MS)); return { data: { status: "active" }, error: null }; } },
        storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: "about:blank" }, error: null }), upload: async () => ({ error: null }), remove: async () => ({ error: null }) }) },
      };
    },
  };
})();

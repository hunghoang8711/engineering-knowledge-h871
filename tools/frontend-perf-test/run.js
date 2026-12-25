// Browser test: baseline (b6df9b9) vs new frontend, against a mocked supabase-js (150 ms per query).
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = __dirname;
const MOCK_JS = fs.readFileSync(path.join(ROOT, "mock-supabase.js"), "utf8");
const FAKE_CONFIG = 'window.H871_SUPABASE_CONFIG={url:"https://abcdefghij.supabase.co",anonKey:"' + "k".repeat(40) + '"};';
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };

function serve(dir, port) {
  return new Promise((resolve) => {
    const s = http.createServer((req, res) => {
      const p = decodeURIComponent(req.url.split("?")[0]);
      let f = path.join(dir, p === "/" ? "index.html" : p);
      if (!fs.existsSync(f) && fs.existsSync(f + ".html")) f = f + ".html"; // clean URLs like Cloudflare: /projects
      if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("nf"); }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
      fs.createReadStream(f).pipe(res);
    }).listen(port, "127.0.0.1", () => resolve(s));
  });
}

const INIT = `(() => {
  const sel = '.project-card,.customer-card,.module-record,.project-detail-header';
  window.__firstVisible = null; window.__cardsAdded = 0; window.__recMut = 0; window.__errs = [];
  addEventListener('error', e => window.__errs.push(String(e.message)));
  addEventListener('unhandledrejection', e => window.__errs.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
  const mo = new MutationObserver(muts => { for (const m of muts) {
    if (m.target.id === 'module-records') window.__recMut++;
    m.addedNodes.forEach(n => { if (n.nodeType === 1 && (n.matches(sel) || n.querySelector(sel))) window.__cardsAdded++; }); } });
  mo.observe(document, { childList: true, subtree: true });
  const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const tick = () => { if (window.__firstVisible === null) { const el = [...document.querySelectorAll(sel)].find(visible); if (el) window.__firstVisible = performance.now(); } requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})();`;

async function newCtx(browser, base, user = "u1", opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript("window.__MOCK={queryMs:150,sessionMs:5};if(!localStorage.getItem('mock-session')&&!sessionStorage.getItem('mock-seeded')){localStorage.setItem('mock-session',JSON.stringify({id:" + JSON.stringify(user) + ",email:" + JSON.stringify(user + "@example.test") + "}));sessionStorage.setItem('mock-seeded','1');}");
  await ctx.addInitScript(INIT);
  await ctx.route("**/*", async (route) => {
    const u = route.request().url();
    if (u.endsWith("/supabase-config.js") || u.includes("/supabase-config.js?")) return route.fulfill({ contentType: "application/javascript", body: FAKE_CONFIG });
    if (u.includes("cdn.jsdelivr.net")) { if (opts.cdnDelay) await new Promise((r) => setTimeout(r, opts.cdnDelay)); return route.fulfill({ contentType: "application/javascript", body: MOCK_JS }); }
    if (!u.startsWith(base) && !u.startsWith("data:")) return route.abort();
    return route.continue();
  });
  return ctx;
}

async function metrics(page) {
  return page.evaluate(() => {
    const log = (window.__log || []).map((e) => ({ t: Math.round(e.t), table: e.table, op: e.op, cols: e.cols }));
    const q = log.filter((e) => !e.table.startsWith("("));
    return {
      clients: window.__clients, firstVisible: window.__firstVisible === null ? null : Math.round(window.__firstVisible),
      cardsAdded: window.__cardsAdded, recMut: window.__recMut, errs: window.__errs,
      roles: q.filter((e) => e.table === "user_roles").length, queries: q.length,
      accountChecks: log.filter((e) => e.op === "check-account-status").length,
      docCols: (q.find((e) => e.table === "documents") || {}).cols || null,
      cards: document.querySelectorAll(".project-card").length, customerCards: document.querySelectorAll(".customer-card").length,
      records: document.querySelectorAll("#module-records .module-record").length,
      chips: document.querySelectorAll(".file-chip").length,
      msg: (document.querySelector("#module-message") || {}).textContent || "",
      status: (document.querySelector("#connection-status") || {}).textContent || "",
      cacheKeys: Object.keys(sessionStorage).filter((k) => k.startsWith("h871:list-cache")),
      text: ((document.querySelector("#module-records") || document.body).innerText || "").replace(/\s+/g, " ").trim(),
      detailTitle: (document.querySelector(".project-detail-header h2") || {}).textContent || "",
      detailFiles: document.querySelectorAll(".project-document-list > *").length,
    };
  });
}
async function visit(page, url, wait = 1300) {
  const pageErrors = []; const onErr = (e) => pageErrors.push(String(e.message)); page.on("pageerror", onErr);
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(wait);
  page.off("pageerror", onErr);
  const m = await metrics(page); m.pageErrors = pageErrors; return m;
}

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { (ok ? pass++ : fail++); console.log((ok ? "  PASS " : "  FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

(async () => {
  const sBase = await serve(path.join(ROOT, "base/frontend"), 8101);
  const sNew = await serve(path.join(ROOT, "new/frontend"), 8102);
  const browser = await chromium.launch();
  const B = "http://127.0.0.1:8101", N = "http://127.0.0.1:8102";
  const res = { base: {}, neu: {} };

  // ---- cold loads, same scenarios on both versions
  for (const [label, base] of [["base", B], ["neu", N]]) {
    for (const [name, url] of [["projects", "/projects.html"], ["customers", "/customers.html"], ["knowledge", "/knowledge.html"], ["project-detail", "/project-detail.html?id=p1"], ["customer-detail", "/customer-detail.html?id=c1"], ["overview", "/index.html"]]) {
      const ctx = await newCtx(browser, base); const page = await ctx.newPage();
      res[label][name] = await visit(page, base + url); await ctx.close();
    }
  }

  console.log("\n== COLD LOAD (no cache), 150 ms per query ==");
  console.log("page             | first card visible ms (base -> new) | user_roles | total queries | clients | docs columns (new)");
  for (const k of Object.keys(res.base)) {
    const a = res.base[k], b = res.neu[k];
    console.log(k.padEnd(16) + " | " + String(a.firstVisible).padStart(5) + " -> " + String(b.firstVisible).padEnd(5) + "                      | " + a.roles + " -> " + b.roles + "      | " + String(a.queries).padStart(2) + " -> " + String(b.queries).padEnd(2) + "        | " + a.clients + " -> " + b.clients + "  | " + (b.docCols || "-"));
  }

  console.log("\n== CORRECTNESS: cold output identical to baseline ==");
  for (const k of ["projects", "customers", "knowledge"]) check(k + " list text identical", res.base[k].text === res.neu[k].text && res.neu[k].text.length > 20, res.neu[k].text.slice(0, 60));
  check("projects: 3 cards, 3 file chips like baseline", res.neu.projects.cards === 3 && res.neu.projects.chips === res.base.projects.chips, "chips " + res.neu.projects.chips + " vs " + res.base.projects.chips);
  check("customers: 2 cards", res.neu.customers.customerCards === 2);
  check("knowledge: 2 entries", res.neu.knowledge.records === 2);
  check("project-detail title + file list identical", res.neu["project-detail"].detailTitle === res.base["project-detail"].detailTitle && res.neu["project-detail"].detailFiles === res.base["project-detail"].detailFiles && res.neu["project-detail"].detailFiles >= 2, res.neu["project-detail"].detailTitle + " files=" + res.neu["project-detail"].detailFiles);
  check("project-detail still loads FULL document columns", /relative_path/.test(res.neu["project-detail"].docCols || ""));
  check("projects list uses light document columns", res.neu.projects.docCols === "id,project_id,title,original_filename", res.neu.projects.docCols);
  check("customers list skips the documents query", res.neu.customers.docCols === null);
  check("customer-detail still loads documents", res.neu["customer-detail"].docCols !== null);
  check("customer-detail renders same as baseline", res.neu["customer-detail"].text === res.base["customer-detail"].text || res.neu["customer-detail"].records === res.base["customer-detail"].records);
  check("overview page: same status text, no cache written", res.neu.overview.status === res.base.overview.status && res.neu.overview.cacheKeys.length === 0, res.neu.overview.status);
  check("sidebar status leaves 'Connecting…' after load", !/Connecting/.test(res.neu.projects.status), res.neu.projects.status);
  for (const k of Object.keys(res.neu)) check(k + ": no JS errors", res.neu[k].errs.length === 0 && res.neu[k].pageErrors.length === 0, [...res.neu[k].errs, ...res.neu[k].pageErrors].join("|").slice(0, 120));

  console.log("\n== ITEM 4: shared client, no duplicate queries ==");
  for (const k of Object.keys(res.neu)) check(k + ": one Supabase client", res.neu[k].clients === 1, "base " + res.base[k].clients);
  for (const k of ["projects", "customers", "knowledge", "project-detail", "customer-detail", "overview"]) check(k + ": user_roles queried once", res.neu[k].roles === 1, "base " + res.base[k].roles);
  check("projects cold is faster than baseline", res.neu.projects.firstVisible < res.base.projects.firstVisible, res.base.projects.firstVisible + " -> " + res.neu.projects.firstVisible);
  check("customers cold is faster than baseline", res.neu.customers.firstVisible < res.base.customers.firstVisible, res.base.customers.firstVisible + " -> " + res.neu.customers.firstVisible);

  // ---- warm flow (item 5)
  console.log("\n== ITEM 5: warm navigation (stale-while-revalidate) ==");
  let ctx = await newCtx(browser, N); let page = await ctx.newPage();
  const cold = await visit(page, N + "/projects.html");
  check("cold visit wrote a cache entry for u1 projects", cold.cacheKeys.length === 1 && /:u1:projects$/.test(cold.cacheKeys[0]), cold.cacheKeys.join(","));
  await visit(page, N + "/customers.html");
  const warm = await visit(page, N + "/projects.html");
  console.log("  first card visible: cold " + cold.firstVisible + " ms -> warm " + warm.firstVisible + " ms");
  check("warm first paint is much faster than cold", warm.firstVisible !== null && warm.firstVisible < cold.firstVisible - 80, cold.firstVisible + " -> " + warm.firstVisible);
  check("warm view shows the same 3 cards, same text", warm.cards === 3 && warm.text === cold.text);
  check("warm: cards rendered once (no repaint when data unchanged)", warm.cardsAdded === 3, "cardsAdded=" + warm.cardsAdded);
  check("warm: fresh data still requested (revalidation)", warm.queries >= 3 && warm.roles === 1, "queries=" + warm.queries);
  check("warm: final message is the normal count message", /3 projects/.test(warm.msg), warm.msg);

  // write invalidation
  await page.evaluate(async () => { await window.h871Client.from("projects").update({ name: "x" }).eq("id", "p1"); });
  check("a write through the client clears list caches", (await metrics(page)).cacheKeys.length === 0);
  const afterWrite = await visit(page, N + "/projects.html");
  check("after a write the next visit takes the normal path and rebuilds the cache", afterWrite.firstVisible > 120 && afterWrite.cacheKeys.length === 1, "firstVisible=" + afterWrite.firstVisible);

  // sign-out
  await page.evaluate(async () => { await window.h871Client.auth.signOut(); });
  await page.waitForTimeout(100);
  check("sign-out clears list caches", (await metrics(page)).cacheKeys.length === 0);
  const signedOut = await visit(page, N + "/projects.html", 800);
  check("signed out: no cached cards shown, sign-in message shown", signedOut.cards === 0 && /Sign in/.test(signedOut.msg), signedOut.msg);
  await ctx.close();

  // user switch
  ctx = await newCtx(browser, N, "u1"); page = await ctx.newPage();
  await visit(page, N + "/projects.html");
  await page.evaluate(() => localStorage.setItem("mock-session", JSON.stringify({ id: "u2", email: "u2@example.test" })));
  const u2 = await visit(page, N + "/projects.html");
  check("another user never sees the first user's cache", u2.firstVisible > 120, "firstVisible=" + u2.firstVisible);
  check("first user's cache entry was purged, only u2's remains", u2.cacheKeys.length === 1 && /:u2:projects$/.test(u2.cacheKeys[0]), u2.cacheKeys.join(","));
  await ctx.close();

  // refresh failure keeps the cached list
  ctx = await newCtx(browser, N); page = await ctx.newPage();
  await visit(page, N + "/projects.html");
  await page.evaluate(() => localStorage.setItem("mock-fail-projects", "1"));
  const failed = await visit(page, N + "/projects.html");
  check("refresh failure keeps the cached cards visible", failed.cards === 3, "cards=" + failed.cards);
  check("refresh failure explains itself", /Could not refresh projects/.test(failed.msg), failed.msg);
  await ctx.close();

  // corrupt cache
  ctx = await newCtx(browser, N); page = await ctx.newPage();
  await visit(page, N + "/projects.html");
  await page.evaluate(() => { const k = Object.keys(sessionStorage).find((x) => x.startsWith("h871:list-cache")); sessionStorage.setItem(k, "{not json"); });
  const corrupt = await visit(page, N + "/projects.html");
  check("corrupt cache is ignored and page loads normally", corrupt.cards === 3 && corrupt.pageErrors.length === 0 && corrupt.errs.length === 0);
  await page.evaluate(() => { const k = Object.keys(sessionStorage).find((x) => x.startsWith("h871:list-cache")); const e = JSON.parse(sessionStorage.getItem(k)); e.t = Date.now() - 13 * 3600 * 1000; sessionStorage.setItem(k, JSON.stringify(e)); });
  const old = await visit(page, N + "/projects.html");
  check("cache older than 12 h is ignored", old.firstVisible > 120, "firstVisible=" + old.firstVisible);
  await ctx.close();

  // knowledge + customers warm
  ctx = await newCtx(browser, N); page = await ctx.newPage();
  const k1 = await visit(page, N + "/knowledge.html"); const k2 = await visit(page, N + "/knowledge.html");
  check("knowledge warm paint is faster", k2.firstVisible < k1.firstVisible - 80, k1.firstVisible + " -> " + k2.firstVisible);
  const c1 = await visit(page, N + "/customers.html"); const c2 = await visit(page, N + "/customers.html");
  check("customers warm paint is faster and identical", c2.firstVisible < c1.firstVisible - 80 && c2.text === c1.text, c1.firstVisible + " -> " + c2.firstVisible);
  await ctx.close();

  // =====================================================================
  console.log("\n== FIRST PAINT, MENU CLICK, CLEAN URLS, ADMIN LINK (video findings) ==");
  const sample = (page) => page.evaluate(() => {
    const h = (sel) => { const e = document.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().height) : 0; };
    const a = document.querySelector("#admin-nav-link");
    return {
      overviewShown: h("#search") > 0 || h("#manage-records") > 0 || h(".metric-grid") > 0 || h(".notice") > 0,
      workspaceShown: h("#module-workspace") > 0,
      title: (document.querySelector("#module-title") || {}).textContent || "",
      message: (document.querySelector("#module-message") || {}).textContent || "",
      adminShown: !!a && !a.hidden && a.getBoundingClientRect().height > 0, adminExists: !!a,
    };
  });
  const early = async (browser, base, url, opts = {}) => {      // look at the page while the Supabase script is still downloading
    const c = await newCtx(browser, base, "u1", { cdnDelay: 900 }); const p = await c.newPage();
    if (opts.hint) await c.addInitScript(() => { try { sessionStorage.setItem("h871:admin-hint", "1"); } catch (e) {} });
    await p.goto(base + url, { waitUntil: "commit" }); await p.waitForTimeout(450);
    const s = await sample(p); await c.close(); return s;
  };
  for (const [name, url, title] of [["projects", "/projects.html", "Projects"], ["customers", "/customers.html", "Customers"], ["knowledge", "/knowledge.html", "Knowledge Library"], ["project-detail", "/project-detail.html?id=p1", null], ["customer-detail", "/customer-detail.html?id=c1", null]]) {
    const a = await early(browser, B, url), b = await early(browser, N, url);
    console.log("  " + name.padEnd(16) + " first paint before scripts: overview visible base=" + a.overviewShown + " new=" + b.overviewShown + " | title '" + a.title + "' -> '" + b.title + "'");
    check(name + ": Overview content is not painted before the scripts load", b.overviewShown === false);
    if (title) { check(name + ": page skeleton visible at first paint (baseline showed an empty page)", b.workspaceShown === true && a.workspaceShown === false, "base " + a.workspaceShown); check(name + ": correct title from first paint", b.title === title && b.workspaceShown, "'" + b.title + "'"); check(name + ": no 'Sign in to view records' flash", !/Sign in/.test(b.message), b.message); }
  }

  // menu click that leaves the page must not repaint the old page as the new tab
  for (const [label, base] of [["base", B], ["new", N]]) {
    const c = await newCtx(browser, base); const p = await c.newPage();
    await visit(p, base + "/index.html", 900);
    const hiddenAfterClick = await p.evaluate(() => { document.querySelector('[data-tab="projects"]').click(); return document.querySelector("#module-workspace").hidden; }).catch(() => "ctx-destroyed");
    res[label === "new" ? "neu" : "base"].clickHidden = hiddenAfterClick; await c.close();
  }
  console.log("  clicking Projects on Overview: old page workspace hidden? base=" + res.base.clickHidden + " new=" + res.neu.clickHidden);
  check("menu click to another page leaves the old page untouched", res.neu.clickHidden === true && res.base.clickHidden === false);
  {
    const c = await newCtx(browser, N); const p = await c.newPage();
    await visit(p, N + "/projects", 900);
    await p.evaluate(() => { window.__marker = 1; document.querySelector('[data-tab="projects"]').click(); });
    await p.waitForTimeout(500);
    check("clicking the current tab on /projects (no .html) does not reload the page", await p.evaluate(() => window.__marker === 1));
    await c.close();
  }

  // clean URLs (Cloudflare serves /projects) must get the same behaviour, including the list cache
  {
    const c = await newCtx(browser, N); const p = await c.newPage();
    const c1 = await visit(p, N + "/projects"); await visit(p, N + "/customers"); const c2 = await visit(p, N + "/projects");
    check("/projects: 3 cards and a cache entry (listPage detected without .html)", c1.cards === 3 && c1.cacheKeys.length === 1, "cards=" + c1.cards + " keys=" + c1.cacheKeys.length);
    check("/projects: warm paint is much faster", c2.firstVisible < c1.firstVisible - 80, c1.firstVisible + " -> " + c2.firstVisible);
    const k = await visit(p, N + "/knowledge"); check("/knowledge renders 2 entries", k.records === 2);
    await c.close();
  }

  // Administration link on every page for an admin, none for a viewer
  for (const [name, url] of [["overview", "/index.html"], ["projects", "/projects.html"], ["customers", "/customers.html"], ["knowledge", "/knowledge.html"], ["project-detail", "/project-detail.html?id=p1"], ["customer-detail", "/customer-detail.html?id=c1"]]) {
    for (const [label, base] of [["base", B], ["new", N]]) {
      const c = await newCtx(browser, base); const p = await c.newPage(); await p.addInitScript(() => localStorage.setItem("mock-role", "admin"));
      await visit(p, base + url, 1300); res[label === "new" ? "neu" : "base"]["admin-" + name] = await sample(p); await c.close();
    }
    const a = res.base["admin-" + name], b = res.neu["admin-" + name];
    check("admin: Administration link visible on " + name, b.adminShown === true, "base " + a.adminShown);
  }
  {
    const c = await newCtx(browser, N); const p = await c.newPage(); await p.addInitScript(() => localStorage.setItem("mock-role", "viewer"));
    await visit(p, N + "/projects.html", 1300); const s = await sample(p);
    check("viewer: Administration link stays hidden", s.adminExists && !s.adminShown);
    check("viewer: admin hint not stored", (await p.evaluate(() => sessionStorage.getItem("h871:admin-hint"))) === null);
    await c.close();
  }
  {
    const c = await newCtx(browser, N); const p = await c.newPage(); await p.addInitScript(() => localStorage.setItem("mock-role", "admin"));
    await visit(p, N + "/projects.html", 1300);
    check("admin: hint stored after the role is known", (await p.evaluate(() => sessionStorage.getItem("h871:admin-hint"))) === "1");
    await p.evaluate(async () => { await window.h871Client.auth.signOut(); }); await p.waitForTimeout(150);
    check("sign-out hides the link and clears the hint", (await p.evaluate(() => sessionStorage.getItem("h871:admin-hint"))) === null && !(await sample(p)).adminShown);
    await c.close();
  }
  { // link is visible from the first paint on the next page (script still downloading)
    const s = await early(browser, N, "/customers.html", { hint: true });
    check("admin link already visible on first paint when the previous page saw an admin", s.adminShown === true);
    const s2 = await early(browser, N, "/customers.html");
    check("no hint: link not shown before the role is known", s2.adminShown === false);
  }

  console.log("\nRESULT: " + pass + " passed, " + fail + " failed");
  await browser.close(); sBase.close(); sNew.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("HARNESS ERROR", e); process.exit(2); });

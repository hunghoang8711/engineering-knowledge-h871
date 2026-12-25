# H871 Known Failures and Root-Cause Lessons

This is a curated failure catalogue. It is not a list of blame; it prevents repeating expensive experiments.

## Time Chart / Univer
### Imported data and visible workbook diverged
- Symptom: imported XLSX values were used by Auto Detect, while the displayed Univer sheet remained blank or showed a different workbook.
- Lesson: verify that the workbook instance used for parsing is the same instance attached to the visible Univer UI.
- A proposed `makeCurrent` change broke Univer startup and was reverted (`ba66401` → `a216a0d`). The actual reported startup symptom was later traced to invalid saved Start Time data being surfaced as an engine-start failure.
- Guard chart rendering from invalid configuration so spreadsheet startup can succeed independently of chart visualization (`6e22cac`).

### Misleading “Univer could not start”
- Invalid saved Start Time configuration was treated as a spreadsheet-engine startup error.
- Separate engine initialization, saved-config validation, and chart rendering errors. Do not collapse all failures into one generic loader message.

### Infinite “Loading Univer spreadsheet engine…”
- A static loader can remain indefinitely if a CDN request neither resolves nor rejects, or if main inline JavaScript fails to parse before loader diagnostics execute.
- Add resource-specific timeouts and visible progress/error messages; add an independent early preflight script for parse/runtime errors.
- If the original static text remains unchanged after deployment and hard refresh, first verify that the new page is actually served; do not assume the CDN is at fault.
- On 2026-11-13 a JavaScript syntax error (extra apostrophe in a Map key expression) blocked the entire main script. A temporary GitHub Actions Node syntax check found it; both inline scripts passed after correction. Remove temporary diagnostic workflows/artifacts after use.

### Process Flow dashed link not clickable
- Symptom: solid manual links could be created/removed, but dashed formula suggestions could not be dismissed.
- Root cause: a later `.tc-flow-svg { pointer-events: none }` CSS rule overrode the earlier interactive setting; the canvas pointer-down handler also treated suggestion clicks as empty-canvas marquee selection.
- Fix: force SVG pointer events on, set transparent hit path to `pointer-events:stroke`, enlarge hit width, and exclude edge hit paths from marquee selection.
- Code fix `263f693`; user/browser acceptance still required: click dashed edge, save/reload, restore, test same-pair manual edge and Undo/Redo.

### Over-aggressive Process Flow refactoring risk
- User confirmed the existing flow editor and formula recognition were working before layout improvements. Protect dependency semantics, stable Operation IDs, simulation, resource assignments, and saved data when modifying only visual geometry.
- Shortest endpoint selection is not global obstacle avoidance. Do not promise that connectors never overlap or avoid all nodes.

## Creo Elements/Direct Lisp
### Undefined helper function
- Error: `SEL_ITEM-P` undefined in all three diagnostics.
- Lesson: do not run test harnesses that depend on undocumented/undefined helpers. Validate helper availability and command registration before interpreting test output.

### Unified results window / host embedding
- Error: `Could not embed the results browser in its host window` / `Could not create the unified results window`.
- If no-match assemblies return normally but assemblies with matches fail at window creation, search likely succeeded; isolate UI host-window creation and parent ownership.
- Do not rewrite part-search logic without evidence.

### Visible list but no selection / Apply effect
- A visible list and selectable-looking rows are not proof that host model selection is wired.
- Test row click → selected state → Apply → model selection as separate transitions. Select All must feed the same selection model as individual rows.
- A previous regression was fixed when row selection and Apply were restored; preserve that event path when adding controls.

## Page transitions: slow and flickering (multi-page site)
- Symptom: moving between Projects/Customers/Knowledge feels slow and the screen flashes.
- Root causes (source-verified 2026-12-25, commit `e91af2b`): an `opacity:0` entrance animation applied to page containers and list cards replayed on every load and every render; five different `styles.css?v=` values and two `navigation.js?v=` values split the browser cache; `supabase-js@2` was an unpinned moving range; the sidebar showed a hardcoded “Supabase not configured” until JavaScript finished.
- Lesson: flicker usually comes from CSS that hides content at first paint and from placeholders that JavaScript overwrites, not from the network. Slowness comes from a serial waterfall (scripts → session → role → lists) repeated on every full page load.
- Fix applied: removed the entrance animation, unified asset versions, pinned `supabase-js@2.120.0`, neutral “Connecting…” placeholder. No logic, schema or RLS change.
- Fixed 2026-12-25 in `d569c89`: duplicate Supabase clients and role lookups (a second `onAuthStateChange` subscriber also re-ran startup work because of `INITIAL_SESSION`), sequential `loadCustomers`, wide `documents` list query, no cross-page cache. Mock-browser tested only; real-site acceptance pending.
- Not yet fixed: `check-account-status` polling every 15 s (owner decision); detail pages still load the full project list first. See `skills/frontend-navigation-performance.md`.
- Test-harness lessons: a test double that filters on a column its fixtures lack silently returns no rows (here: no role, which hid the real query count); an init-script observer attached to `document.documentElement` throws before the element exists.
- Evidence boundary: source and syntax checks only; the owner's browser acceptance test is still pending.

## Tab switch: old page repaints as the new tab, empty first paint, missing Administration link
- Symptom (owner video, production `/projects`): every menu click flashed an empty target tab, then a blank frame, then the title only, then the data; Administration showed only on Overview.
- Root causes: menu handler called `activate(tab)` after `location.href=…`; sub-pages start with a hidden workspace and generic “Projects / Sign in…” text; `.html`-only path comparisons failed on `/projects` (the list cache also never ran there); Administration was in `index.html` markup only and `app.js` hid it at the start of every role lookup.
- Fix: commit `5a4aed5` (menu handler, `pageFile`, `data-boot` first-paint guard with per-page static titles, admin link in all menus plus a display-only hint, inline dark canvas, `scrollbar-gutter`). Mock-browser tested (83 checks); real-site acceptance pending.
- Lesson: a feature that depends on the URL shape must be tested on every host form the site is served from. A first-paint theory must be checked with a screenshot taken while the scripts are still loading.

## General web application
- A green Pages action proves deployment workflow completion, not that browser code runs or that Supabase returns the intended data.
- JavaScript parse errors can prevent all following startup code from running; syntax-check every inline script in HTML pages.
- CSS pointer-events and event delegation can silently disable interactive SVG paths.
- Distinguish network/CDN failures, syntax failures, data/config failures, auth/RLS failures, and render failures. Instrument each stage separately.
- Before a change, reproduce and identify the failing layer. Do not make speculative schema or UI rewrites.

 
## Time Chart dependency-arrow design lessons (2026-12-20 audit)

### Midpoint and full-width detour routing made the chart noisy
- Direct midpoint connectors crossed unrelated Operation bars and were visually ambiguous.
- Routing every fallback along the full track edge and across the bottom created long horizontal rails that looked like timeline grid lines.
- The user-provided yellow reference established the preferred geometry: short horizontal source escape, a vertical routing rail, a short approach near the destination, then a final 90-degree turn into the target.
- The active implementation uses this stepped orthogonal geometry with candidate rail selection and intermediate-bar checks. It is still heuristic; do not claim global obstacle avoidance.
- Keep colors/strokes separate from route geometry. Current Time Chart Manual and Formula connectors are both dashed (gray / cyan).

### Manual solid connectors were not stale duplicate graphics
- The solid gray paths originally represented real manual dependencies in `cycleLogic.dependencies`, not a duplicate SVG overlay.
- Removing the line visually by deleting the dependency would destroy user-authored Process Flow data.
- Trace `data-from` / `data-to` back to `allFlowDependencies(records)` before removing any edge.
- The accepted visual cleanup changed the base stroke to dashed; keep the underlying manual/formula classification intact.

### Time Chart AND node + route-spacing slider experiment was rejected
- A compact AND junction and adjustable vertical-rail spacing control were briefly implemented.
- User feedback: the resulting arrows looked worse; the frontend was rolled back to the pre-AND baseline in commit `5b130ac`.
- Do not reintroduce the Time Chart AND overlay or spacing slider without a new design proposal and explicit approval.
- The Process Flow editor's own AND gate is a separate, existing behavior and must be preserved.



## Supabase Edge Function deploy failed with HTTP 401 (2026-12-21)

- Symptom: GitHub Actions reached the deploy step but Supabase CLI failed with `unexpected list functions status 401: Invalid access token`.
- Diagnosis: the Supabase Management API rejected the configured `SUPABASE_ACCESS_TOKEN`. This is a deployment credential problem, not evidence of a bad Edge Function, invalid project ref, or missing SQL migration.
- Recovery that worked: generate a new Supabase Personal Access Token from the account that can access the target project; update the existing GitHub repository Actions secret `SUPABASE_ACCESS_TOKEN`; rerun the manual deployment workflow on `main` for `enqueue-analysis`. Owner confirmed deployment success afterward.
- The `--project-ref` deprecation warning was not causal. Do not change source or migrations to address an authentication 401.
- Prevention: keep the secret name stable, use only a Supabase PAT for CLI Management API authentication, and never expose the token in chat, commits, workflow output, or docs.
- Acceptance boundary: deployment success is not a substitute for runtime tests of CORS, disabled-account rejection, durable queue behavior, or AI completion.

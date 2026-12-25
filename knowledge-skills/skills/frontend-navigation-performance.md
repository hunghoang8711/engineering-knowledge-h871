# Skill — Frontend Navigation Performance and Flicker (GitHub Pages multi-page app)

## Scope
H871 is a static multi-page site on GitHub Pages (no build step). Each sidebar link is a full page load, then `app.js` and `navigation.js` authenticate with Supabase and load data. Use this skill when the owner reports slow page changes, flashing, content jumping, or stale scripts after a deploy.

## Invariants
- Do not add paid services, a build pipeline or a framework to fix speed. Prefer small, reversible edits.
- Do not change schema, RLS or Edge Functions for a pure front-end speed task.
- Auth, role and list-loading logic is protected: change it only as its own planned item with an explicit acceptance test.
- Never cache anything in `sessionStorage`/`localStorage` that would outlive sign-out; clear it on sign-out.

## Diagnose in this order
1. **Flicker** — look for load-time animations that start at `opacity:0` (`grep -n "animation" frontend/styles.css`), placeholders that JavaScript later overwrites (hardcoded status text, `hidden` elements that appear after a role lookup), and lists that render empty before data arrives.
2. **Reloaded assets** — compare the `?v=` value of `styles.css`, `app.js`, `navigation.js` across all pages. Each distinct URL is a separate cache entry. GitHub Pages cache lifetime is short, so version strings only matter for busting and for sharing one entry across pages.
3. **Waterfall** — read startup in `navigation.js` `init()` and `loadModule()`: script download → `getSession` → `user_roles` → list queries. Look for sequential `await`s that could be parallel, duplicate `createClient` calls (`app.js`, `navigation.js`), duplicate role lookups, and polling (`app.js` `verifyActiveAccount`).
4. **Payload** — list pages select wide rows (for example up to 1000 `documents` rows) that are only needed on a detail page.
5. **Measure before and after** in a real browser: DevTools Network (waterfall, cache hits) and Performance. A source audit alone proves nothing about timing.

## Rules that came out of the 2026-12-25 fix
- Never apply an entrance animation that starts transparent to page containers or list cards. It replays on every load and every re-render. If motion is wanted, use hover/focus transitions only.
- Keep one shared asset version string for every page. When any shared asset changes, update the version in **all** HTML files in the same commit (a scripted replace is safer than hand edits; verify counts afterwards: `styles.css`, `app.js`, `navigation.js`).
- Pin third-party CDN scripts to an exact version and an explicit file path. Pick a version that has been public for a few weeks, confirm the tarball contains that file and defines the global the code uses (`supabase.createClient`). To upgrade: change the version in every HTML file that loads it, then run the acceptance test.
- Do not add Subresource Integrity unless the exact bytes served by the CDN were hashed; a wrong hash blocks the script and breaks every page.
- Placeholder text that JavaScript later replaces must be neutral (“Connecting…”), never a failure message (“not configured”).
- Prefer `visibility`/reserved space only where a late-appearing element actually shifts other controls; check the markup first (the Administration link is the last item on `index.html` only).

## Delivery checklist
- `node --check` every changed `.js` and every inline `<script>` in changed HTML.
- `git diff` shows only intended lines; no old version strings remain (`grep`).
- Commit on `main`, then record the commit, evidence labels and the owner's browser acceptance test in `docs/PROJECT_MASTER_HISTORY.md`.
- State plainly what was not measured.

## Shared client and list cache (done 2026-12-25, commit `d569c89`)
- `app.js` owns the Supabase client (`window.h871Client`) and the first role lookup (`window.h871AuthReady`); `navigation.js` reuses both. Never add another `createClient()` on a page that loads `app.js`.
- supabase-js sends `INITIAL_SESSION` to every new `onAuthStateChange` subscriber; handlers that already run startup work must ignore it, or each page repeats role queries.
- List pages (`projects.html`, `customers.html`, `knowledge.html`) paint from a per-user `sessionStorage` snapshot and then replace it with fresh data. Rules that must stay true: keyed by user id, never cached role, cleared on sign-out and on any write through the client, 12-hour limit, invalid data ignored, failed refresh keeps the cached view, detail pages never render from cache.
- Detail and Overview pages must keep full `documents` columns: the project detail view reads notes, tags and `relative_path` from the same array the list loader fills. Any attempt to skip the list load on a detail page needs its own per-project loader and acceptance test.
- Keep the sequential session → role → load order on detail and Overview pages; earlier race fixes depend on it.
- Any new code that writes data must go through `client.from(...)` so the cache guard sees it. A write made some other way (raw fetch, RPC that changes list data) must call the cache-clear logic explicitly.

## Flicker on tab switch: what to check first (2026-12-25, commit `5a4aed5`)
- Ask for a screen recording and read it frame by frame (`ffmpeg -vf fps=15`, contact sheets). Brightness statistics alone found nothing; the frames showed the real sequence.
- The production host (Cloudflare `workers.dev`) serves `/projects`, GitHub Pages serves `/projects.html`. Never compare `location.pathname` to a name ending in `.html`; use `pageFile` in `navigation.js`. Test both URL forms.
- A menu click that navigates must only set `location.href` and return. Calling `activate(tab)` as well repaints the old page as the target tab first.
- Every sub-page ships the Overview markup and its workspace as `hidden`. First paint must already show the page's own skeleton: correct static title, eyebrow, description and “Loading…”. `body[data-boot]` in `styles.css` does this for first paint only and `activate()` removes it; do not make the override permanent or profile/settings views break.
- Set the dark canvas colour inline in `<head>` and keep `scrollbar-gutter:stable` so nothing jumps sideways.
- Administration link: present in every page's menu (hidden by default), shown by `app.js` from the role; do not hide it at the start of a role lookup; the `h871:admin-hint` hint is cosmetic only and server checks remain authoritative.
- Do not assume a cause from the symptom: the “Overview flashes first” theory was disproved by a screenshot of the baseline's first paint (Overview was already hidden by CSS). Screenshot the first paint with the Supabase script delayed (`tools/frontend-perf-test/`, `early()` helper) before changing anything.

## Testing without Supabase
`tools/frontend-perf-test/` has a mock supabase-js (`mock-supabase.js`, 150 ms per query, call log, failure switch) and `run.js` (Playwright/Chromium). To use it: copy the baseline `frontend/` (for example `git archive <commit> frontend`) into `base/` and the current `frontend/` into `new/` next to `run.js`, then `node run.js`. It serves both on localhost, replaces the CDN script and `supabase-config.js` with fakes (the real project is never contacted), and compares first-card time, query counts, client count and rendered text, plus cache safety scenarios. Numbers show relative round-trip savings only; they are not production timings. Two harness bugs worth remembering: attach `MutationObserver` to `document`, not `documentElement`, in an init script; and the mock must ignore filters on columns the fixture rows do not have.

## Open backlog (see master history 2026-12-25)
`check-account-status` polling interval (owner decision: security timeliness versus Edge Function quota); single-page shell (high risk).

## Environment note
A fresh working container may refuse `git push` with HTTP 403 until the repository is added to the session with push access. This is a session permission, not a repository fault.

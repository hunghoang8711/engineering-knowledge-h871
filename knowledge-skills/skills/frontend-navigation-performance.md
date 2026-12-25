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

## Open backlog (see master history 2026-12-25)
Shared Supabase client and removal of duplicate role lookups; parallel list loading and lazy `documents`; stale-while-revalidate cache; `check-account-status` polling interval (owner decision: security timeliness versus Edge Function quota); single-page shell (high risk).

## Environment note
A fresh working container may refuse `git push` with HTTP 403 until the repository is added to the session with push access. This is a session permission, not a repository fault.

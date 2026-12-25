# Current implementation update — 2026-12-20

> This is the current handover snapshot. For full evidence, open [Project Status & Engineering Handover](../docs/PROJECT_STATUS_2026-12-20.md) and [Project Master History](../docs/PROJECT_MASTER_HISTORY.md). Older dated snapshots below are historical and must not override this section.

## Latest update — 2026-12-21
- F-01/F-02 fixes in `supabase/functions/enqueue-analysis` are committed and CI-verified. Exact GitHub Pages + Cloudflare origin allowlist is active in source; unlisted origins are rejected; disabled lifecycle accounts are blocked before privileged role lookup/enqueue; lifecycle lookup errors fail closed; missing lifecycle rows remain compatible with legacy email accounts.
- GitHub Actions validation run `50619360072` (run 88) passed Deno type-check, frontend syntax check and unit tests.
- Owner confirmed that Supabase deployment of `enqueue-analysis` succeeded after replacing the invalid `SUPABASE_ACCESS_TOKEN` GitHub Actions secret with a valid Supabase Personal Access Token.
- Deployment troubleshooting lesson: HTTP 401 `Invalid access token` at Supabase CLI's function-list stage is an authentication/secret issue, not a function-code failure. Secret name must remain exactly `SUPABASE_ACCESS_TOKEN`; never expose its value.
- Production acceptance is still pending: allowed-origin preflights, forbidden-origin 403, active Editor 202, disabled existing-session 403/no queue row, legacy account compatibility, and an actual synthetic PDF analysis from Cloudflare.
- Do not claim global disabled-account logout/revocation is complete from this endpoint fix alone. Verify `check-account-status`, migration 0014 live state, direct RLS reads, private Storage access and second-browser behavior separately.

## Repository and deployment
- Repository: `hunghoang8711/engineering-knowledge-h871`, branch `main`, Public at audit time.
- Cloudflare Worker: `engineering-knowledge-h871`; last documented production URL: `https://engineering-knowledge-h871.hunghoang87121.workers.dev/`.
- Static asset root: `frontend/`; GitHub Pages remains a fallback.
- Last user-reported Cloudflare rollout checkpoint: 2026-12-06. No fresh live deployment verification was performed on 2026-12-20.
- Keep the repository Public and Pages fallback enabled unless the user explicitly approves a later change.

## Supabase and authentication
- Dedicated project: `hwynbpvorlusicgafuxs`, region `ap-southeast-1`; private bucket `h871-project-documents`.
- Roles: admin/editor/viewer. User reported core Viewer, Editor and Admin production tests PASS.
- Migration 0012 username mapping and migration 0013 account lifecycle are present; 0013 was user-reported applied.
- 2026-12-06 GitHub Actions run `47623593035` confirmed deployment of `admin-manage-users` and `username-login`.
- Migration 0014 and full disabled-account enforcement across a second browser remain unverified. Inspect live migration/policy state before applying anything.
- Source audit findings: `enqueue-analysis` does not check disabled account status before service-role role lookup; `check-account-status` has Pages-only CORS and no confirmed frontend call site in the inspected primary modules.

## AI analysis
- Durable queue source, migrations 0007–0009, enqueue/worker Edge Functions and five-minute scheduled GitHub Actions workflow are present.
- Upload supports PDF/Word/Excel/PowerPoint up to 50 MB. Current AI reader is PDF-only, with a 5 MiB processing limit.
- User-reported synthetic PDF test passed for `TEST2026-01`; do not generalize to all production files.
- Current queue rows, secrets, Gemini model/free quota and `H871_GEMINI_DATA_PROCESSING_APPROVED` were not checked in the 2026-12-20 audit.
- Source audit: enqueue function CORS currently allows only GitHub Pages although the documented primary frontend origin is Cloudflare Workers.

## Time Chart active baseline
- Source: `frontend/cycle-time-univer.html`; active blob SHA `65df40bb4cb5e83b2da86a00f0c92b8b83c52d77`.
- Univer 1.4.0 + ExcelJS; workbook remains source of truth; stable Operation IDs and workflow references are required.
- Process Flow keeps editable manual dependencies and dismissible formula-derived suggestions; simulation and cycle-boundary logic must remain unchanged by visual-only edits.
- Time Chart arrows: both Manual and Formula styles are dashed (gray / cyan); adjacent continuous recognized operations are suppressed at 0.01 s tolerance; stepped orthogonal routing is active.
- Time Chart AND nodes and the vertical spacing slider were rolled back on 2026-12-06. Do not reapply without explicit approval.
- The Process Flow editor's own AND gate is a separate, existing feature; preserve it.

## Working rules
- Inspect current main, current source and latest history before every change.
- Make small, isolated changes; preserve data, stable IDs, schema, RLS and saved chart compatibility.
- Do not infer live deployment from source or CI. Label evidence as source-verified, CI-verified, user-reported or live-verified.
- Keep all work free-first; never enable billing or paid fallbacks.
- Update the relevant skill and Master History after every meaningful implementation or decision.

---

# Historical snapshot — 2026-12-05

> The following snapshot is retained for chronology. Where it conflicts with the current 2026-12-20 handover above, use the current handover and verify the live system.


> This update supersedes older date/status statements below where repository source or later user-confirmed results provide newer evidence. Always verify the live Supabase state before backend changes.

## Username authentication (source and deployment boundary)

- Username + password login and admin-managed account creation/listing are committed on `main`.
- Existing email login remains supported.
- Migration: `supabase/migrations/0012_username_auth.sql`.
- Edge Functions: `supabase/functions/username-login` and `supabase/functions/admin-manage-users`.
- Username mappings are stored in private `public.hub_usernames`; passwords remain exclusively in Supabase Auth. Admin operations check the signed-in caller's `admin` role. Roles remain `admin`, `editor`, `viewer`.
- Usernames: 3–32 lowercase letters, digits, dot, underscore, hyphen. Account creation requires admin workflow; public sign-up is not the intended path.
- The GitHub Pages deployment workflow succeeded for the latest `main` revision on 2026-12-04. **This does not prove the SQL migration or Edge Functions were deployed to Supabase, nor that username login and role enforcement passed end-to-end.** Obtain/verify the live migration, function deployment, and real viewer/editor login tests before claiming acceptance.

## AI analysis queue current source state

- The repository contains enqueue and worker Edge Function source, migrations 0007–0009, and a GitHub Actions queue-worker workflow scheduled every five minutes.
- Recent queue-worker Actions runs completed successfully on 2026-12-04/05. This proves only that the workflow invocation completed successfully; inspect the response/job state to prove a document was processed.
- The queue worker is guarded by server-side secrets and `H871_GEMINI_DATA_PROCESSING_APPROVED=true`; never enable external processing for confidential files without owner/company approval.
- User-reported synthetic test: project `TEST2026-01`, file `H871_Gemini_Synthetic_Test.pdf`, successful summary “Automated Sample Handling Demonstrator” and tags Pick-and-place, Six-axis Robot, Pneumatic Gripper, Automation Cell, Sample Handling. This is evidence for that synthetic test only, not general production acceptance.
- Free-only Gemini policy remains: no billing activation or paid fallback. A successful GitHub Action does not prove quota eligibility, model completion, or correctness of analysis.

## Current documentation entry points

Read `knowledge-skills/START_HERE.md`, this context, `knowledge-skills/SKILL_INDEX.md`, and the latest relevant section of `docs/PROJECT_MASTER_HISTORY.md` before any new change. The root README was refreshed on 2026-12-05 to remove obsolete bootstrap status.

---

# H871 Project Context

Last consolidated: 2026-12-05 (Asia/Ho_Chi_Minh). This is a working summary; verify all live state before changes.

## Purpose and owner intent
H871 is a professional engineering knowledge hub for automation machine design and industrial automation. It should accumulate project/customer history, technical documents, engineering calculations, reusable knowledge, and lessons learned so future design work becomes faster and more accurate.

Core user context: automation machine design engineer. Discuss project work in Vietnamese; keep technical names, code, and UI labels in their conventional English form.

## Hard constraints
- Free-first; no paid services, billing activation, or paid fallback as a workaround.
- Preserve existing data and working behavior.
- Incremental, narrowly scoped implementation.
- No unnecessary database schema, migration, or RLS changes.
- Never expose credentials, service-role keys, Gemini keys, customer drawings, or confidential company data.
- AI-generated engineering content remains a suggestion until verified; preserve source traceability.
- Clearly distinguish source/CI validation from actual live browser acceptance.

## Repository / services
- GitHub: `hunghoang8711/engineering-knowledge-h871`
- Main branch: `main`; routine knowledge updates should be committed directly to main.
- GitHub Pages: `https://hunghoang8711.github.io/engineering-knowledge-h871/`; Pages publishes `frontend/`.
- Supabase project ref: `hwynbpvorlusicgafuxs`; region: `ap-southeast-1`.
- Private Storage bucket: `h871-project-documents` (reported 50 MB limit).
- Existing role model: admin/editor write access via `has_hub_role`; preserve deployed RLS.
- Earlier environment check found no `pg_cron`; verify before relying on it.
- Current repo has `frontend/`, `docs/`, `supabase/`, and GitHub workflows. Inspect actual files before assuming paths or status.

## Product / UI decisions
- Project-centric workspace: projects, customers, documents, AI analysis, Knowledge Library, calculations, Time Chart.
- Fixed left navigation and separate pages; avoid fragile hash-only navigation.
- No Global Search tab, no separate global Documents tab.
- No separate global Time Chart Library. Saved charts are accessed within their project.
- Time Chart can be opened directly from its card; avoid redundant Open button when card itself navigates.
- Delete actions should be protected behind an overflow menu to reduce accidental deletion; clicking outside closes the menu.
- Keep UI professional, compact, readable, and consistent.
- Shared brand assets live under `frontend/assets/brand/`; logo is centralized.

## AI Project Intelligence
- Gemini-first, free-tier only; original PDF should be analyzed as a whole including diagrams and images.
- Do not replace multimodal understanding with a self-built text-only extraction pipeline.
- Initial analysis scope was PDF; do not assume Office analysis is supported merely because files can be stored.
- Main Concept revision drives project summary/tags/description. Preserve analysis history and restore history; failed runs must not overwrite last valid results.
- Original synchronous Edge Function hit execution/time/resource failures (reported 150-second limit, 546 compute resource, Gemini 503). Async queue + worker was chosen.
- User-reported synthetic success: project `TEST2026-01`, file `H871_Gemini_Synthetic_Test.pdf`, output summary “Automated Sample Handling Demonstrator” and tags Pick-and-place, Six-axis Robot, Pneumatic Gripper, Automation Cell, Sample Handling.
- `enqueue-analysis` was reported deployed; scheduled GitHub Actions worker was discussed. Verify current workflow, secrets, queue, and Supabase deployment before relying on this state. No paid fallback.

## Time Chart / Cycle Time Builder
- Integrated page: `frontend/cycle-time-univer.html`; standalone lab: `frontend/time-chart-lab.html`.
- Spreadsheet engine: Univer 1.4.0. XLSX handling uses browser-side ExcelJS.
- Project-linked persistence uses `public.project_cycle_time_charts` and existing `chart_data` JSONB. Migration 0011 was reported created; inspect live schema before any migration.
- No separate global Time Chart listing.
- Spreadsheet is the source of truth. Keep row order as displayed in Excel; operation parsing must not depend on fixed row numbers or assume no blank rows.
- Time bars extend from Start Time to End Time. Support Start + Duration → End, with End editable where intended.
- User needs formula support for cell references and basic arithmetic (`=B1`, `=B1+C5`, subtraction, multiplication, division); verify formulas against real workbooks.
- XLSX import supports multiple rectangular source ranges appended vertically in selection order; verify equal column widths, duplicate headers, formula offsets, and saved/reopened content.
- User wants multi-range paste/import and persistent role/range setup after re-import.
- Process Flow is derived from Spreadsheet formulas but must remain editable. Auto formula links are suggestions that can be dismissed without changing formulas; manual links can be created/removed independently.
- Automatic layout uses dependency layers, crossing-reduction sweeps, orthogonal routing, and shortest of 16 source/target port pairs. It is not yet a global obstacle-avoiding router.
- Stable Operation IDs, not row numbers, should anchor dependencies and dismissed suggestions so worksheet row changes do not break identity.
- Preserve current Cycle Logic, simulation, resource assignments, and flow editor when changing visual routing.
- Current open verification from latest history: retest dashed formula suggestion click/dismiss on live chart after pointer-events fix; verify persistence, restore, manual links, and Undo/Redo. Also verify latest Excel-to-workflow linkage after blank-row deletion/re-import.

## Other engineering tools / CAD
- Creo Elements/Direct Modeling 18.1 (not Creo Parametric); user uses basic Lisp and wants practical menu/ribbon/user-input-line workflows.
- AutoCAD 2023 and Inventor 2021 are also in the user's environment.
- Creo Lisp tooling discussions include density/material diagnostics, assembly part filtering, results-browser selection, Select All, Apply, and BOM-like selectable results. User reported prior failures involving undefined `SEL_ITEM-P`, command-line invocation, and host-window embedding. Exact final code state must be retrieved from the relevant GitHub files before further edits.
- User prefers reusable versioned Lisp files (e.g. ver02/ver03) integrated into main knowledge repository, rather than creating a branch for each iteration. Consolidate source, skills, tests, and lessons in one coherent location.

## Frontend performance state (2026-12-25)
- Site is multi-page; each navigation reloads scripts and repeats auth + data loading. Items 1–3 of the performance audit are done in commit `e91af2b`: entrance animation removed, one shared asset version (`20261225-perf1`) on all pages, `supabase-js` pinned to 2.120.0, neutral “Connecting…” sidebar text. Source/syntax-verified only; browser acceptance pending.
- Items 4–5 done in commit `d569c89` (asset version `20261225-perf2`): one shared Supabase client, one role lookup, parallel list queries, light document columns on list pages, per-user `sessionStorage` list cache with safe invalidation. Mock-browser tested (52 checks); real-site acceptance pending.
- Remaining backlog: relaxing `check-account-status` polling (owner decision), per-project loader for detail pages, optional single-page shell. Details: `skills/frontend-navigation-performance.md` and `docs/PROJECT_MASTER_HISTORY.md` (2026-12-25).
- Commit `5a4aed5` (asset version `20261225-perf3`): menu click no longer repaints the old page, list pages show their own skeleton at first paint, `/projects` and `/projects.html` are treated alike (production is Cloudflare `/projects`), Administration link on every page for admins. Mock-browser tested (83 checks); real-site acceptance pending.
- When changing any shared asset, bump the version string in every HTML page in the same commit.

## Source of truth and limitations
Detailed chronology: `docs/PROJECT_MASTER_HISTORY.md`. It contains extensive implementation notes and test status through 2026-11-14. Git commit history contains additional proof of individual code/documentation changes.
This package is based on retained project memory, conversation summaries, current master-history content, and commit evidence. It is not a verbatim export of every message from every historical ChatGPT thread. Where exact transcripts are unavailable, do not invent them. New sessions should add newly recovered details here and in the master history.

# H871 Project Status & Engineering Handover

**Audit date:** 2026-12-20 (Asia/Ho_Chi_Minh)  
**Repository:** https://github.com/hunghoang8711/engineering-knowledge-h871  
**Branch:** `main`  
**Audited HEAD:** `fbee1ada23b8e8d91bda87edeea6fbc32669f729`  
**Repository visibility:** Public  
**Purpose:** Current-state reference for continuing H871 safely. This document separates repository evidence, user-reported production results, and items that still require live verification.

> Read this file together with [START_HERE](../knowledge-skills/START_HERE.md), [PROJECT_CONTEXT](../knowledge-skills/PROJECT_CONTEXT.md), [PROJECT_MASTER_HISTORY](PROJECT_MASTER_HISTORY.md), and the relevant engineering skill. This is a curated handover, not a verbatim transcript archive.

---

## 1. Executive status

H871 is a free-first, project-centric Engineering Knowledge Hub for industrial automation and machine-design engineering. The repository contains the static frontend, Supabase migrations and Edge Functions, GitHub Actions workflows, project history, and reusable engineering skills.

### Current status at audit time

| Area | Repository/source state | Production evidence / caveat |
|---|---|---|
| GitHub source | `main`, audited HEAD above | Repository is still Public. |
| Frontend hosting | Cloudflare Workers Static Assets config exists; GitHub Pages workflow remains | User-reported Cloudflare rollout on 2026-12-06. No fresh Cloudflare deployment/browser check was performed in this audit. |
| Production URL | https://engineering-knowledge-h871.hunghoang87121.workers.dev/ | Treat as last documented production URL; re-check current deployment before release. |
| Supabase | Dedicated project `hwynbpvorlusicgafuxs`, region `ap-southeast-1` | Live schema, policies, function versions and secrets were not queried in this documentation audit. |
| Authentication | Username login, admin user management, roles and lifecycle code exist | User reported Viewer / Editor / Admin core tests PASS. Deployment of `admin-manage-users` and `username-login` was confirmed by the 2026-12-06 Actions run documented in Cloudflare deployment notes. |
| Disabled-account enforcement | Migrations 0013/0014 and `check-account-status` source exist | 0013 was user-reported run; 0014 and the account-status function's live deployment/acceptance remain unverified. |
| AI analysis | Durable queue, enqueue/worker functions, migrations 0007–0009 and scheduled GitHub workflow exist | A synthetic document test was user-reported successful. Current secrets, approval flag, live queue state and latest end-to-end job were not rechecked. |
| Time Chart | Univer-based Cycle Time Builder, Process Flow, simulation and saved chart source exist | Current active arrow baseline is the pre-AND rollback version described below. Browser visual acceptance remains user-driven. |
| Security / CORS | `enqueue-analysis` now has exact GitHub Pages + Cloudflare origin allowlisting and lifecycle enforcement in source; CI passed and owner confirmed Supabase deployment on 2026-12-21. | Production preflight and disabled-existing-session acceptance remain pending; separately verify `check-account-status` and migration 0014. |

**Evidence labels used below**
- **Source-verified:** confirmed in current committed repository files.
- **CI-verified:** a named GitHub Actions workflow/run completed; only its actual checks are proven.
- **User-reported:** user explicitly reported a production or browser result.
- **Not rechecked:** no live service/browser query was made during the 2026-12-20 documentation audit.
- **Open finding:** source inspection identifies a likely defect or missing acceptance evidence; do not silently treat it as fixed.

---

## 2. Product scope and navigation

The product is a project-centric workspace. Current frontend source includes:

- Overview / workspace entry.
- Projects and project detail.
- Customers and customer detail, including intermediary/end-user relationships.
- Knowledge Library, including approved engineering knowledge and calculation-oriented content.
- Review Queue / intake workflow.
- Project-linked documents and AI analysis.
- Project-linked Cycle Time / Time Chart.
- Separate Administration route at `frontend/admin.html`.

Product decisions to preserve:
- No separate global Documents page; documents are grouped with projects.
- No separate global Time Chart Library; charts are opened from their project.
- Keep navigation and page routing stable; avoid fragile hash-only navigation rewrites.
- Keep delete actions protected behind overflow menus.
- Keep the interface compact, professional and readable.
- Administration must remain a separate, server-authorized route; hiding a link is not authorization.

---

## 3. Repository and deployment architecture

### Repository structure

- `frontend/`: static HTML, CSS and JavaScript application.
- `supabase/migrations/`: ordered SQL migration source, currently 0014 is the highest numbered migration in the tree.
- `supabase/functions/`: authentication, administration, document analysis, enqueue and worker Edge Functions.
- `.github/workflows/`: Pages deployment, manual Edge Function deployment, AI worker schedule and AI validation.
- `docs/`: architecture, security, feature contracts and chronological master history.
- `knowledge-skills/`: current project context, continuation playbooks, skills and failure lessons.
- Root `wrangler.jsonc`: Cloudflare Worker Static Assets configuration, asset directory `./frontend`.

### Hosting posture

- Cloudflare Worker name: `engineering-knowledge-h871`.
- Last documented production URL: https://engineering-knowledge-h871.hunghoang87121.workers.dev/
- Static asset directory: `./frontend`.
- Expected Workers Builds settings: repository root, production branch `main`, no build command, deploy command `npx wrangler deploy`.
- GitHub Pages remains configured as a fallback: https://hunghoang8711.github.io/engineering-knowledge-h871/
- Keep GitHub Pages available until Cloudflare and Supabase acceptance is complete.
- Repository remains Public. Do not change it to Private without explicit user authorization and a separate check that Cloudflare's GitHub integration and the user's GitHub connector will retain access.

**Deployment evidence boundary:** a commit is not a deployment; a Pages workflow does not deploy Cloudflare; a Cloudflare Worker deployment does not deploy Supabase Edge Functions; a successful function deployment does not prove browser behavior.

---

## 4. Supabase and data architecture

- Dedicated Supabase project ref: `hwynbpvorlusicgafuxs`.
- Region: `ap-southeast-1`.
- Private Storage bucket: `h871-project-documents`.
- Browser code uses the publishable/anon key with RLS. Service-role credentials and Gemini API keys remain server-side only.
- Existing authorization roles: `admin`, `editor`, `viewer`.
- Admin/editor are intended to create or modify workspace records; Viewer is read-only.
- Project-linked Time Charts use `public.project_cycle_time_charts`, including `chart_data` JSONB and multiple chart rows per project after migrations 0010/0011.
- Never apply a migration just because it exists. Inspect live schema, migration history, policies, triggers, RPC signatures/ownership and function deployments first.

### Migration inventory

The repository contains migrations:
- 0001–0003: initial workspace schema, projects/documents/customers, tags.
- 0004: AI Project Intelligence / Main Concept / analysis and project history foundation.
- 0005–0006: document tags and project/customer end-user relationships.
- 0007–0009: durable asynchronous AI job queue, Gemini background interactions and poll/retry accounting.
- 0010–0011: project Time Chart persistence and multiple charts per project.
- 0012: private username-to-Auth-user mapping.
- 0013: account lifecycle status and privileged-action audit log; replaces `has_hub_role` to exclude disabled accounts.
- 0014: active-role read policies for workspace tables and private Storage reads.

**Deployment evidence:** migration files in GitHub prove source presence only. User reported running migration 0013 successfully. The live application of migration 0014 was not confirmed in the available evidence; inspect the actual Supabase migration state before relying on it.

---

## 5. Authentication, Administration and access control

### Implemented in source

- Existing Supabase Auth remains the credential authority.
- Existing email login is preserved.
- Username login maps a normalized username to an Auth user UUID through private `public.hub_usernames`; passwords are never stored in that table.
- Username format: 3–32 lowercase letters, digits, dot, underscore or hyphen.
- Username-account password policy in the admin function: 10–128 characters.
- Username accounts use internal `login.h871.invalid` addresses; this domain cannot receive password-reset email.
- `username-login` resolves the username server-side, checks disabled status, then delegates password verification to Supabase Auth.
- `admin-manage-users` requires a valid signed-in caller and Admin role. Actions include list/create, role update, enable/disable, password reset and audit listing.
- The Administration page has its own access gate and is not embedded in Overview.
- Migration 0013 adds `hub_user_accounts` and `hub_user_audit_log`; the Edge Function protects the last active Admin and prevents self-disable.
- Migration 0014 is designed to make active role membership mandatory for protected reads, including private document downloads.

### User-reported production evidence

- Viewer: PASS.
- Editor: PASS.
- Admin: PASS.
- On 2026-12-06, GitHub Actions run `47623593035` successfully deployed `admin-manage-users` and `username-login` to Supabase project `hwynbpvorlusicgafuxs`.
- User reported the Cloudflare workspace and dedicated Administration flow appeared to work after rollout.

### Still open

- Negative authorization tests: anonymous and non-admin calls to `admin-manage-users` must be rejected.
- Legacy email-based Admin sign-in regression.
- Duplicate username and invalid password-policy tests.
- Full disable/enable behavior across an already-open second browser, direct table reads and private file downloads.
- Confirm migration 0014 and `check-account-status` deployment and browser integration.
- Rate limiting for username login.
- Last-Admin concurrency protection at the database transaction/lock level.
- Legacy email-only accounts are not enumerated in the username account management list.

---

## 6. AI Project Intelligence and asynchronous analysis

### Intended behavior

- Gemini API first; free-tier eligible model/API only.
- No billing activation, paid model, paid fallback or silent provider switch.
- Whole-PDF multimodal understanding is intended, including diagrams/images; do not replace it with a custom text-only parser/OCR pipeline.
- AI output remains an unreviewed suggestion until verified and applied.
- Keep immutable analysis runs and project history. Failed/incomplete analysis must not replace the last valid Main Concept/project summary.
- Main Concept apply/restore is a separate action from document analysis.

### Current source architecture

1. Frontend uploads a file to the private Storage bucket.
2. Upload supports PDF, Word, Excel and PowerPoint up to 50 MB.
3. AI analysis is PDF-only and limited to 5 MiB by the current frontend and worker checks. Office documents can be stored but are skipped for AI analysis.
4. `enqueue-analysis` authenticates the caller, checks Admin/Editor role, verifies project/document association, and uses an idempotency key.
5. A durable job is created through the queue RPC.
6. `process-analysis-queue` claims a leased job, downloads the private PDF, submits or polls a Gemini Interaction, validates structured output and persists a terminal result.
7. GitHub Actions workflow `h871-ai-analysis-queue.yml` is scheduled every five minutes when repository variable `H871_QUEUE_WORKER_ENABLED=true`; manual run-once and wait-for-completion modes are also defined.
8. The worker is gated by server-side `H871_GEMINI_DATA_PROCESSING_APPROVED=true` and a worker secret. A Gemini API key alone is not approval to process confidential files.

### Evidence and limits

- User-reported synthetic test: project `TEST2026-01`, file `H871_Gemini_Synthetic_Test.pdf`, summary “Automated Sample Handling Demonstrator”, tags Pick-and-place, Six-axis Robot, Pneumatic Gripper, Automation Cell and Sample Handling.
- GitHub Actions invocations reported successful on 2026-12-04/05. A worker response of `idle` is not a processed document.
- Current model name, free-tier eligibility/quota, secret values/configuration, approval flag, migration state and live queue records were not checked in this audit.
- The synchronous path previously encountered reported 150-second execution limits, resource failures and Gemini 503/504 responses; durable asynchronous processing was chosen to make requests recoverable.

---

## 7. Time Chart / Cycle Time Builder / Process Flow

### Active architecture

- Integrated implementation: `frontend/cycle-time-univer.html`.
- Spreadsheet engine: Univer 1.4.0; XLSX handling uses browser-side ExcelJS.
- Spreadsheet values/formulas are authoritative. Time Chart, Process Flow and simulation are derived views.
- Saved chart data is project-linked in `project_cycle_time_charts.chart_data`.
- Multiple charts per project are supported by migrations 0010/0011.
- Parse recognized operations from worksheet record order; skip blank rows. Do not assume fixed row numbers.
- Stable Operation IDs and stable workflow references must survive row insertion/deletion and save/reopen.
- Process Flow combines formula-derived dependency suggestions with user-created manual links. Formula suggestions can be dismissed without changing formulas; manual links can be added/removed independently.
- Process Flow has its own AND-gate behavior for multi-predecessor logic. This is distinct from the rejected Time Chart AND-node experiment below.
- Existing simulation features include Repeat N Cycles, continuous flow, resource/exclusive-resource behavior, cycle boundaries, and event-based playback/inspection. Preserve simulation semantics when changing visual routing.

### Active Time Chart arrow baseline

The active `frontend/cycle-time-univer.html` at audit time has blob SHA:
`65df40bb4cb5e83b2da86a00f0c92b8b83c52d77`.

The active behavior is the pre-AND rollback version:
- Dependencies are projected from the single `allFlowDependencies(records)` graph.
- Manual dependencies and formula suggestions both render dashed; manual is muted gray, formula is cyan.
- The display-only redundancy filter hides only a dependency whose target is the immediately following recognized Time Chart record and whose Start matches source End within 0.01 seconds.
- Non-adjacent dependencies remain visible even when their times are contiguous.
- The connector uses stepped orthogonal geometry: source bar exit → selected vertical rail → short approach lane above the target → final turn into the target bar.
- Candidate rails are checked against intermediate bars and penalized for reuse/crowding. This is a heuristic, not a global graph-wide obstacle-avoiding router.
- The SVG overlay is a read-only rendering layer. Do not mutate formulas, manual links, stable IDs or simulation state from it.

### Rejected experiment

On 2026-12-06, compact AND nodes on Time Chart plus a vertical-spacing slider were implemented, then rolled back after the user reported the arrows looked worse. The frontend was restored to the exact pre-experiment blob above in commit `5b130ac486697300e12477662aed1a3c83e8cca2`. Do not reintroduce Time Chart AND nodes or the spacing slider without a separate design review and explicit user approval.

### Visual QA still required

Use the user's real workbook and test: chain, fork, merge, dense crossing links, non-adjacent dependency, adjacent continuous suppression, adjacent overlap/gap, reverse-time dependency, cluster filtering, hidden endpoints, scrolling, resizing, save/reload, formula suggestion dismiss/restore, manual link edits and Undo/Redo. Syntax checks do not establish visual quality.

---

## 8. Source audit findings requiring follow-up

These are source-level findings, not claims that a live failure was reproduced.

### F-01 — Enqueue CORS allowlist — source fix committed

- Fixed in supabase/functions/enqueue-analysis/access-control.ts and imported by index.ts.
- Exact allowlist now includes GitHub Pages and https://engineering-knowledge-h871.hunghoang87121.workers.dev; no wildcard and no reflection of unlisted origins.
- Vary: Origin is included. Origin-less server-to-server requests remain supported. Requests carrying an unlisted Origin are rejected with HTTP 403.
- Deployment: owner confirmed successful Supabase deployment of `enqueue-analysis` on 2026-12-21 after rotating the GitHub Actions Supabase PAT.
- Remaining acceptance: test OPTIONS + POST from the Cloudflare production origin and GitHub Pages, plus an unlisted Origin returning HTTP 403. Deployment success is not runtime acceptance.

### F-02 — Disabled-account status in enqueue authorization — source fix committed

- enqueue-analysis now queries hub_user_accounts.status with the service-role client immediately after validating the bearer session and before querying user_roles or calling the enqueue RPC.
- disabled and any unexpected non-active status are rejected with HTTP 403 (ACCOUNT_DISABLED). A lifecycle lookup error fails closed with HTTP 500; no job is created.
- Missing lifecycle rows remain active for backward compatibility with legacy email accounts, matching migration 0013 and has_hub_role semantics.
- Deployment: owner confirmed successful Supabase deployment of the updated function on 2026-12-21.
- Remaining acceptance: test an active Editor, a disabled user with an already-issued JWT, a legacy email account with no lifecycle row, and verify no job row is created for the disabled user.

### F-03 — Account-status function CORS and deployment path are incomplete for Cloudflare

- `check-account-status` source currently allows only the GitHub Pages origin.
- The manual Edge Function deployment workflow's target choices do not include `check-account-status`.
- The inspected primary frontend modules did not show a direct invocation of this function; verify the intended client integration before claiming periodic client-side logout enforcement.
- **Next action:** if this guard is still part of the intended design, add the Cloudflare origin, add a manual deploy target, connect the frontend guard, deploy and test the second-browser disable scenario. Database RLS from migration 0014 remains the authoritative access boundary.

### F-04 — Migration 0014 deployment remains unverified

- Migration 0014 is in source and defines active-role read policies for core workspace tables, AI history, Time Charts, project/customer links, user_roles and private document downloads.
- No live database migration-state query was performed in this audit.
- **Next action:** inspect `supabase_migrations.schema_migrations` or the actual deployed schema/policies read-only before deciding whether to apply anything. Never replay it blindly.

---

## 9. Security, privacy and cost rules

- Do not commit customer drawings, original project documents, extracted confidential text, credentials, API keys, access tokens, database passwords or service-role keys.
- Never put `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY` or worker secrets in browser code.
- Keep the Storage bucket private and enforce RLS.
- Confirm company approval before sending real company/customer documents to Gemini or NotebookLM.
- Use synthetic documents for pipeline tests unless approval is explicit.
- Free-first means no billing activation, paid fallback or hidden paid dependency. Re-check current model eligibility and quota.
- Keep this repository Public until the user explicitly authorizes a visibility change. Public source must remain free of secrets and confidential information.

---

## 10. Current next-work priority

1. Complete F-01/F-02 production acceptance tests for the already-deployed `enqueue-analysis` function.
2. Decide whether `check-account-status` is the intended frontend guard; if yes, resolve F-03 and verify F-04.
3. Run a controlled account-disable test in two browsers, including direct protected data reads and private file access.
4. Run one synthetic PDF end-to-end analysis from the Cloudflare production origin; inspect job and analysis records, not only the Actions status.
5. Re-run Time Chart visual regression tests on the active pre-AND baseline before any connector changes.
6. Only after Cloudflare and Supabase acceptance is stable, consider repository privacy change; require explicit user approval.

---

## 11. Audit scope and limitations

This audit inspected the current GitHub repository tree (96 entries), repository metadata, recent commits, README, architecture and feature docs, project context/skills, Time Chart active source, authentication and AI Edge Function source, migrations 0012–0014, Time Chart migrations 0010–0011, and deployment/worker workflows.

Not performed:
- No live Supabase database, Storage, Edge Function, secret or queue query. The F-01/F-02 source fixes have not yet been deployed to the live enqueue-analysis Edge Function.
- No live Cloudflare Worker request or deployment inspection.
- No real browser interaction or visual Time Chart acceptance test.
- No schema migration, RLS change, code fix or credential change.
- No repository visibility change.

This document is a current-state and continuation reference. The chronological source of decisions remains `docs/PROJECT_MASTER_HISTORY.md`; reusable methods remain in `knowledge-skills/`.

 
### Validation update — 2026-12-20
- First CI run (50619160819) failed at Deno type-check because the enqueue worker URL trailing-slash regex was already malformed in the source baseline. Corrected the expression in enqueue-analysis/index.ts to use the valid slash-escape pattern.
- The final corrected commit is f3a6f0943e4aba3f25a6d1d2ecd76fea196ac101. A post-fix CI run has not yet been observed; tests must remain marked pending.

 
### Validation update — CI PASS
- GitHub Actions run 50619360072 completed successfully after the final source correction.
- Deno type-check passed for enqueue-analysis, access-control helpers/tests, and the existing AI modules.
- Frontend JavaScript syntax check passed.
- Unit tests passed, including the new exact-origin and lifecycle-status tests.
- This validates repository source only; the Supabase Edge Function still needs deployment and production-origin/disabled-session acceptance.


## 2026-12-21 — F-01/F-02 deployment recovery and current handover

### User-confirmed deployment result
- The owner reported that the manual GitHub Actions workflow successfully deployed the updated Supabase Edge Function `enqueue-analysis` to project `hwynbpvorlusicgafuxs` after replacing the GitHub Actions secret `SUPABASE_ACCESS_TOKEN` with a newly generated Supabase Personal Access Token.
- The previous deployment attempt failed before function deployment when Supabase CLI tried to list functions and received HTTP 401 `Invalid access token`. This was an authentication/secret problem, not an F-01/F-02 source-code defect.
- The deprecation warning for `--project-ref` was not the cause of the failure. Do not change deployment behavior solely because of that warning; update CLI syntax separately when intentionally maintaining the workflow.
- Successful deployment is user-reported evidence that the deployment workflow completed. It is not a live test of CORS headers, account lifecycle enforcement, queue RPC behavior, or browser AI analysis.

### F-01 — enqueue-analysis CORS source fix
- Exact allowlist: `https://hunghoang8711.github.io` and `https://engineering-knowledge-h871.hunghoang87121.workers.dev`.
- Adds `Vary: Origin`; does not use wildcard CORS or reflect arbitrary origins.
- Rejects unlisted Origin values with HTTP 403 `ORIGIN_NOT_ALLOWED`; origin-less trusted server-to-server calls remain supported.
- Allowed preflight requests return CORS headers. Production preflight responses still require browser/network acceptance evidence.

### F-02 — disabled-account check in enqueue-analysis
- After Supabase Auth validates the bearer JWT, the function reads `hub_user_accounts.status` before the privileged `user_roles` lookup and before the enqueue RPC.
- Disabled and unexpected non-active statuses return HTTP 403 `ACCOUNT_DISABLED`.
- Lifecycle lookup errors fail closed with HTTP 500 `ACCOUNT_STATUS_LOOKUP_FAILED`.
- Missing lifecycle rows remain active for legacy email-account compatibility under the migration 0013 contract.
- This protects the AI enqueue endpoint; it does not by itself prove global session revocation, direct table/RLS protection, private Storage access enforcement, or logout in every open browser.

### Validation evidence
- GitHub Actions run `50619360072` (run 88) passed Deno type-check, frontend navigation syntax validation, and unit tests including access-control tests.
- User then reported successful deployment of `enqueue-analysis` after repairing the Supabase access token.
- Production acceptance remains pending: allowed-origin preflight from Cloudflare and GitHub Pages, forbidden-origin rejection, active Editor enqueue, disabled account using an already-issued JWT, no queue row for disabled user, and legacy account without lifecycle row.
- No SQL migration was required for F-01/F-02 deployment. Do not run migration 0014 or any other migration as part of this fix without a separate live-schema preflight and explicit need.

### Supabase deployment troubleshooting lesson
1. A Supabase CLI error `unexpected list functions status 401: Invalid access token` occurs during Supabase API authentication; it is not evidence that the Edge Function source is invalid.
2. Verify the GitHub Actions repository secret is named exactly `SUPABASE_ACCESS_TOKEN` and contains a valid Supabase Personal Access Token (not anon/publishable key, service-role key, or user JWT).
3. Generate the PAT from the Supabase account that has access to the target project; update the existing repository secret value without changing its name.
4. Re-run the manual workflow on `main` with target `enqueue-analysis` and confirm the deploy job succeeds.
5. Never paste the PAT into chat, source files, workflow logs, issues, or documentation. Never record the token value.

### Current next actions
- First perform a real PDF AI Analysis request from the Cloudflare production site using an active Editor/Admin account and capture the visible result/job status.
- Then perform controlled CORS and disabled-account acceptance tests. Use a test account/document where possible; avoid creating test jobs with confidential company documents.
- Separately verify the account-disable behavior across an already-open second browser, direct RLS reads, and private document downloads. Do not equate enqueue protection with full account revocation.
- Review the remaining source/live findings for `check-account-status` and migration 0014 before claiming the entire disabled-account system is complete.

### Evidence boundary
- Source and CI: verified in repository/Actions as recorded above.
- Supabase deployment: user-reported successful on 2026-12-21.
- Production HTTP behavior and end-to-end AI result: not yet confirmed in this update.

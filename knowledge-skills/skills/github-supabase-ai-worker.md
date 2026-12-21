# Skill — GitHub, Supabase, and Gemini AI Worker

## GitHub operating practice
- Repository is public and Pages deploys `frontend/`; never commit private customer documents, drawings, credentials, or secrets.
- Inspect current `main` and the target file before editing. Use current blob SHA for updates and current branch head for commits.
- User prefers incremental commits on `main`, not a new branch for every small change.
- Check the Pages workflow after frontend changes. A green deployment workflow proves only that workflow completed.
- Keep `docs/PROJECT_MASTER_HISTORY.md` updated after implementation and record commit IDs, exact validation, and remaining tests.
- The root README was originally stale relative to later project development; the knowledge package must be linked prominently so onboarding does not rely on outdated bootstrap status.

## Supabase safety
- Project ref `hwynbpvorlusicgafuxs`, region `ap-southeast-1`; private bucket `h871-project-documents`.
- Never expose service-role credentials in frontend. Use authenticated client access and existing RLS.
- Before SQL or migrations: inspect live tables, columns, constraints, indexes, policies, functions, and migration history read-only.
- Do not re-run historical migration files just because they exist. Migration 0004 was previously known to overlap with objects the user reported already existed.
- Prefer additive, reversible changes; no schema/RLS changes unless needed.
- Verify ownership and authorization at the database boundary; UI visibility is not authorization.
- Avoid logging document contents or credentials.

## Gemini / asynchronous analysis
- Product intent: whole-PDF multimodal analysis, including technical drawings/images. Do not substitute a local text-only extraction pipeline.
- Free-only model/API. No billing enablement or paid fallback.
- The synchronous Edge Function path exceeded the reported 150-second limit and hit resource/503 errors. Long-running inference belongs in an asynchronous queue/worker architecture.
- Keep enqueue request short: authorize, validate, create/requeue job, return promptly. Worker handles file fetch and model call.
- Worker should be retry-aware and idempotent; preserve attempts, provider/model identifiers, errors, and result history.
- Do not mark failed/incomplete analysis as the new Main Concept. Only apply valid successful results.
- User-reported synthetic test succeeded for TEST2026-01 and produced “Automated Sample Handling Demonstrator”; this is not proof every current workflow or production PDF succeeds.
- Earlier environment check found no pg_cron. GitHub Actions polling was used/discussed; inspect active workflow schedules, run history, secrets, and worker endpoint before changing cadence.
- If Gemini free quota or availability is exhausted, report it clearly. Never silently fall back to a paid model.

## Validation checklist
- Verify the enqueue endpoint returns promptly and does not perform long inference inline.
- Verify queue status transitions, attempt count, retry policy, idempotency, and terminal failure handling.
- Verify worker downloads the intended private object and sends the whole supported PDF.
- Verify model response schema and source references.
- Verify Main Concept apply/restore history and that prior valid project summary survives failure.
- Verify scheduled worker actually runs and processes pending jobs.
- Verify all secrets exist only in GitHub/Supabase secret storage, never committed or sent to the browser.


## Username authentication and controlled user administration (added 2026-12-05)

- Existing Supabase Auth remains the password authority. Never store passwords in application tables.
- Username lookup uses the private `public.hub_usernames` mapping table; it has RLS enabled and no direct anon/authenticated grants or client policies.
- `username-login` resolves a normalized username server-side and delegates password verification to Supabase Auth. Keep the service-role key in the Edge Function secret store only.
- `admin-manage-users` must validate the caller's signed-in Auth session and require the `admin` role before listing or creating accounts. UI hiding is not an authorization boundary.
- Existing email login remains supported. Roles remain `admin`, `editor`, and `viewer`.
- Migration `0012_username_auth.sql` and both Edge Functions are repository source, not proof of live Supabase deployment. Confirm migration state, function deployment, secrets, CORS origin, and RLS/ACL before acceptance.
- Test username login with admin/editor/viewer accounts. Confirm viewer cannot write, editor has only intended write scope, admin alone can manage users, and sign-out immediately hides privileged UI. Recheck server authorization directly rather than relying only on visible controls.
- Latest Pages workflow success on 2026-12-04 proves deployment workflow completion only; it does not prove Supabase migration/function deployment or real login behavior.

## Current async worker operational evidence

- Queue migrations 0007–0009, enqueue/worker source, helper tests, and the five-minute GitHub Actions worker are present in the repository.
- Recent Actions worker invocations completed successfully. Inspect safe response status fields and durable queue/analysis records before claiming an actual analysis succeeded; an `idle` response is not a processed job.
- User-reported synthetic success for `TEST2026-01` / `H871_Gemini_Synthetic_Test.pdf` applies only to that sample.
- Verify `H871_GEMINI_DATA_PROCESSING_APPROVED=true`, worker secret, Supabase secrets, queue migration state, and configured free-tier model before live processing. Do not infer secret configuration from a green workflow.


## Supabase Edge Function deployment authentication failure (2026-12-21)

- Symptom: GitHub Actions reports `unexpected list functions status 401: {"message":"Invalid access token"}` before the deploy command can upload the function.
- Root cause class: Supabase CLI cannot authenticate its Management API request with the configured `SUPABASE_ACCESS_TOKEN`. This is separate from Supabase project ref, Edge Function code, database schema, and browser JWTs.
- Recovery: create a new Supabase Personal Access Token from an account with access to the target project; update the repository Actions secret named exactly `SUPABASE_ACCESS_TOKEN`; rerun the manual deploy workflow on `main` with the desired target.
- Do not substitute the Supabase anon/publishable key, service-role key, or an end-user access JWT. Do not rename the secret or expose its value.
- The CLI warning that `--project-ref` is deprecated is informational and was not the cause of the 401. Treat CLI syntax modernization as separate maintenance.
- Evidence distinction: a successful workflow/deploy proves the selected Edge Function was deployed according to the workflow; it does not prove CORS, JWT lifecycle checks, queue creation, or end-to-end AI behavior. Run explicit production acceptance tests.

## H871 F-01/F-02 current checkpoint (2026-12-21)

- `enqueue-analysis` has exact Cloudflare Workers + GitHub Pages CORS allowlisting and disabled-account lifecycle enforcement before privileged role lookup/enqueue.
- CI run `50619360072` (run 88) passed Deno type-check, frontend syntax check, and unit tests.
- Owner confirmed successful deployment after rotating the Supabase PAT stored in GitHub Actions.
- Still test: preflight from both allowed origins; unlisted origin 403; active Editor enqueue 202; disabled account with existing JWT 403 and no queue record; legacy email account with no lifecycle row remains supported; synthetic PDF end-to-end analysis.
- This endpoint-level fix is not equivalent to revoking all existing sessions or proving RLS/private Storage enforcement. Verify the separate account-status and migration 0014 paths.

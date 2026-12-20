# H871 asynchronous document analysis — implementation contract

Status: implementation contract with repository code and workflow present. Live deployment and end-to-end acceptance must be verified separately; do not use the historical 2026-10-30 deployment snapshot below as current status.

## Current implementation and evidence status — 2026-12-05

- Repository source exists for the durable enqueue endpoint, queue worker, queue migrations 0007–0009, worker helper tests, and the GitHub Actions scheduled worker.
- The workflow `.github/workflows/h871-ai-analysis-queue.yml` is configured for every five minutes and has recent successful GitHub Actions runs on 2026-12-04 and 2026-12-05. A successful workflow run proves the invocation returned successfully; it does not by itself prove a PDF was processed or an analysis result was persisted.
- User-reported synthetic test: project `TEST2026-01`, file `H871_Gemini_Synthetic_Test.pdf`; successful analysis returned summary “Automated Sample Handling Demonstrator” and tags Pick-and-place, Six-axis Robot, Pneumatic Gripper, Automation Cell, Sample Handling. This is a user-reported result for that synthetic test only.
- Prior user-reported deployment state included the enqueue function and scheduled worker. The current live status of all Edge Functions, migrations 0007–0009, secrets, the data-processing approval flag, and current queue records has not been independently inspected in this documentation update. Verify those before changing or relying on production behavior.
- The original synchronous Edge Function encountered a reported 150-second execution limit, compute-resource failures, and Gemini 503 responses. The asynchronous design is intended to keep the browser request short and let the worker submit/poll a durable Gemini interaction.
- Free-only policy remains strict: do not enable billing or a paid fallback. The worker must fail closed when external data processing is not approved or the configured model/quota is unavailable.

## Why this change is needed

The current `analyze-document` Edge Function performs the complete operation in one HTTP request: authorization, Storage download, PDF-to-Base64 conversion, Gemini request, response validation, and result persistence. The browser waits for that request. This makes the user experience depend on one finite Edge Function invocation and makes interrupted requests difficult to recover.

The current implementation also has an application-level 5 MiB PDF limit. Raising that limit alone is unsafe: the function temporarily holds the PDF bytes, Base64 representation, and outgoing JSON request in memory, while provider latency can exceed the Edge Function execution window.

## Target behavior

1. The browser uploads the original file to the existing private `h871-project-documents` bucket.
2. The browser requests creation of an analysis job. The server validates the signed-in user and admin/editor role, confirms that the document belongs to the project, and records a durable job.
3. The browser receives a job/analysis identifier promptly and does not wait for Gemini to finish.
4. A separately deployed worker claims a job, downloads the file from private Storage, calls only the explicitly configured Gemini model, validates the structured result, and persists success or a safe failure.
5. The browser polls the job status with bounded backoff and can leave/reopen the project without losing the job state.
6. Retry is explicit and bounded. A retry must not create duplicate successful results for the same document content and requested analysis version.
7. The Main Concept apply/restore flow remains separate from analysis execution. A successful analysis does not silently overwrite project description or tags until the user applies it as Main Concept.

## Job lifecycle

Allowed states:

- `queued`: accepted and waiting for a worker.
- `processing`: leased by a worker.
- `succeeded`: validated result persisted.
- `failed`: non-retryable or exhausted failure.
- `quota_exhausted`: Gemini free quota/rate limit reached; no paid fallback.
- `cancelled`: cancelled before completion.

A worker claim must be atomic. Each claim has a lease token, lease expiry, attempt count, and heartbeat/update timestamp. Expired leases become eligible for recovery; a worker may only complete a job while it still owns the active lease. This prevents two workers from overwriting each other's results.

## Security boundaries

- Keep `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` server-side only.
- Authenticate the initiating user and check the existing admin/editor role before enqueueing.
- Verify document/project ownership before creating a job and again before processing.
- Keep the Storage bucket private. Workers download only by the stored object path after validating it.
- Do not log document names, file contents, Base64, user tokens, or API keys.
- Do not weaken existing RLS policies. Any new table must enable RLS and define explicit read access; trusted worker writes use server-side credentials only.
- Never send customer/company files to an external AI provider until the workspace owner has confirmed the applicable company data policy. The worker enforces this with `H871_GEMINI_DATA_PROCESSING_APPROVED=true` before it claims any job; a Gemini API key alone is not consent.

## Free-first runtime decision gate

A durable queue is not itself a compute runtime. The worker must execute somewhere, and a queue does not remove provider latency or compute cost.

Before selecting a worker runtime, verify all of the following from current official pricing and account configuration:

- no Billing Account or payment method needs to be added;
- the chosen region and service are actually covered by a no-cost allowance;
- the allowance covers the expected CPU, memory, storage, network egress, scheduling, and invocation pattern;
- the service will not automatically scale into billable usage;
- hard spending limits exist, or the service can be kept disabled when the free allowance is exhausted.

Budget alerts are not hard spending caps. A runtime that merely has a Free Tier allowance but requires Billing activation is not acceptable under the current H871 requirement. If no suitable runtime passes these checks, stop at the durable queue/API design and do not deploy a paid fallback.

## Planned repository implementation sequence

1. **Schema reconciliation (read-only):** compare the deployed database with migration `0004_ai_project_intelligence.sql`; confirm whether the analysis/history tables and columns exist. Do not replay migration 0004 blindly.
2. **Queue schema (additive draft):** add durable claim/lease/retry metadata only after step 1. Prefer extending the analysis-run record if its semantics remain clear; otherwise use a dedicated job table with a unique idempotency key.
3. **Enqueue API — repository draft implemented:** `supabase/functions/enqueue-analysis/index.ts` authenticates the JWT, checks the admin/editor role, verifies document/project ownership and PDF type, then calls the service-role-only `enqueue_project_ai_analysis_job` RPC. The RPC creates the analysis row and queue row in one transaction and uses an advisory lock plus an idempotency key to prevent duplicate jobs. It returns HTTP 202 with job and analysis IDs; it never calls Gemini.
4. **Worker — repository draft implemented:** `supabase/functions/process-analysis-queue/index.ts` claims at most one job per invocation, validates the project/document relationship, calls the restricted `get_h871_project_document_size` RPC to read only the size from the fixed private Storage bucket and rejects PDFs above 5 MiB before downloading, downloads the bounded file, calls only the configured Gemini model, validates the JSON result, and finalizes through the lease-token RPC. It uses an 85-second Gemini timeout, a 180-second lease, bounded retries, terminal quota handling, and no paid fallback. The endpoint uses `H871_QUEUE_WORKER_SECRET` with `verify_jwt = false`; the shared secret must be high entropy and server-side only. `supabase/operations/schedule-analysis-worker.sql` is an opt-in `pg_cron` + `pg_net` + Vault schedule draft (every two minutes), not yet executed.
5. **Frontend — repository draft implemented:** `frontend/navigation.js` now enqueues through `enqueue-analysis`, shows the accepted job ID, polls the analysis history, and can recover by reopening the project.
6. **Worker scheduler — repository draft implemented:** `.github/workflows/h871-ai-analysis-queue.yml` invokes one worker run every five minutes (plus manual dispatch), using only GitHub Actions secrets `H871_SUPABASE_URL` and `H871_QUEUE_WORKER_SECRET`. It uses a standard hosted runner and no third-party actions. GitHub documents standard hosted runners as free for public repositories; scheduled workflows run only from the default branch, can be delayed/dropped under load, and are disabled after 60 days without repository activity. Therefore this is a no-cost candidate, not a guaranteed real-time scheduler. The workflow must not be relied on until it is placed on the default branch after the Edge Function is deployed and secrets are configured. The Supabase Cron script remains an optional alternative, not a prerequisite.
### Queue SQL review notes (repository-only)

The queue migration has been reviewed against the repository's original AI analysis table definition. Its RPC transitions are transaction-scoped: enqueue creates the analysis and job together; claim leases one row with `FOR UPDATE SKIP LOCKED` and synchronizes the analysis to `processing`; finish checks the lease token and expiry before synchronizing both records. Ordinary failures requeue only while attempts remain and a positive retry delay is supplied; quota exhaustion is terminal. Queue table access and RPC execution are restricted to `service_role`.

This is a source review, not a PostgreSQL execution test. Before applying migration 0007, run the expanded read-only preflight. It now compares the exact document and analysis columns/types consumed by the enqueue and worker code, and reports the owner/security-definer/search_path settings of the five queue RPCs. All five queue RPCs now use an empty `search_path` and fully qualified table names, reducing object-shadowing risk in `SECURITY DEFINER` functions. Every required schema row must report `compatible = true`; investigate function ownership/settings rather than assuming the migration owner. The script is diagnostic only and does not change the database. Queue-specific privilege, constraint, and index checks are safe to run both before and after migration 0007; absent queue objects/functions return NULL or empty result sets instead of aborting the preflight. In particular, verify the queue privilege booleans (anon/authenticated false, service_role true) and the aggregate Storage `metadata.size` coverage. The aggregate metadata query returns counts and size maximum only, not object names or paths. The worker does not query the `storage` schema through PostgREST: migration 0007 adds a `SECURITY DEFINER` RPC with an empty `search_path`, fixed bucket scope, and `service_role`-only execution; it returns only a numeric size. The preflight checks its ACL and reports whether each RPC has the expected empty `search_path`. The analysis row snapshots the document SHA-256 and version label inside the enqueue transaction, so a stale worker cannot update source metadata outside lease-guarded finalization. Do not apply migration 0007 if the live analysis table columns differ from the expected fields or if any privilege check fails.

7. **Verification:** test with synthetic PDFs and editor/viewer accounts. Verify duplicate submissions, queued-to-processing status synchronization, oversized-file rejection before download, expired leases, worker interruption, quota exhaustion, malformed model output, and Main Concept apply/restore.

## Current constraints and non-goals

- Do not raise the current 5 MiB synchronous endpoint limit as a workaround.
- Do not create a local-PC worker; the required design is cloud-based.
- Do not activate Google Cloud Billing, add a payment method, or create billable resources.
- Any production Supabase schema, RLS, secret, Edge Function, or scheduler change requires explicit approval and a read-only preflight. This contract does not authorize a production change.
- Do not claim that a job is queued until a durable job record has actually been committed.
- Do not report an analysis as successful until its validated result has been persisted.

## Historical repository/deployment snapshot — 2026-10-30 (superseded)

The following paragraph records the state at that earlier increment. It must not be read as the current deployment state.

Repository-only drafts then existed for the queue schema/RPCs, authenticated enqueue endpoint, shared-secret-protected single-job worker, and an opt-in Supabase Cron setup script, plus `supabase/operations/preflight-async-analysis.sql` (read-only checks for schema, policies, helper RPCs, extensions and bucket metadata). The proposed scheduler uses `pg_cron` + `pg_net` + Vault every two minutes and reads its URL/API key/worker secret from Vault. It must only be enabled after confirming the extensions and current Free-plan allowances in the actual project. `supabase/config.toml` enables JWT verification for enqueue and disables platform JWT verification only for the worker, which performs its own shared-secret check. No secrets have been configured and no function or cron job has been deployed. Live preflight (2026-10-30) confirms `projects.main_concept_document_id`, `projects.private_note`, `project_ai_analyses`, `project_change_history`, and the `apply_main_concept` / `restore_project_history` / `has_hub_role` RPCs already exist. All five inspected core tables have RLS enabled (force RLS is false); the private Storage bucket exists with a 50 MiB limit. The queue table and its four RPCs are absent. `supabase_vault` is installed, while `pg_cron` and `cron.job` are absent. Do not replay migration 0004. Migration 0007 has been tightened so authenticated clients have no direct table privileges on queue internals; only the service role is granted table access. It remains a repository draft pending final review and explicit user approval. No production website, Supabase database, Storage bucket, deployed Edge Function, secret, cron job, or Google Cloud resource has been changed. SQL execution and Deno type/runtime tests remain outstanding.
### Latest preflight hardening (repository-only)

The read-only preflight now includes an explicit compatibility matrix for the live `documents` and `project_ai_analyses` columns/types used by migration 0007 and the Edge Functions, plus a diagnostic report of function owners and security-definer settings. It does not execute the migration, simulate JWT claims, or prove that the Storage RPC can read a real object; those remain controlled post-migration checks.

### Automated validation

A GitHub Actions workflow now runs on relevant pushes, pull requests, and manual dispatch. It type-checks the worker, result-normalization module, and tests, then runs the Deno unit tests. Formatting is not currently enforced by CI. This validates TypeScript compilation and pure helper tests only; it does not execute the Supabase Edge Function against live services or parse/execute migration 0007 against PostgreSQL. The workflow result must be inspected in GitHub Actions before treating these checks as passed.


## Current operational verification checklist

Before changing the live AI pipeline or declaring it production-ready, verify and record:

1. GitHub Actions: latest scheduled run, event type, response status, and safe worker status fields. Do not log secrets or raw document content.
2. Supabase: deployed versions of `enqueue-analysis` and `process-analysis-queue`; migration state for 0007–0009; queue RPC signatures/ownership/ACLs; required secrets and `H871_GEMINI_DATA_PROCESSING_APPROVED`.
3. Queue: one synthetic document job from enqueue through terminal state; verify analysis row and job row consistency, lease/retry behavior, and no duplicate submission.
4. Storage: private bucket and object ownership; verify the worker processes only the intended object path and enforces the configured size limit before download.
5. Gemini: exact configured model and current free-tier eligibility/quota; verify no billing or paid fallback is possible.
6. Frontend: sign in as editor and viewer; verify enqueue authorization, status polling, reopen/recovery, and safe error display.
7. Data handling: use synthetic documents unless the owner/company has explicitly approved external AI processing for the relevant real data.

Record each result as user-reported, live-verified, CI-verified, source-verified, or unverified. A successful worker invocation that returns `idle` is not a successful document analysis.

 
## Cloudflare-origin and disabled-account source audit — 2026-12-20

- Current frontend source `frontend/navigation.js` invokes `enqueue-analysis` for PDF documents.
- The current `enqueue-analysis` Edge Function CORS header is fixed to `https://hunghoang8711.github.io`; it does not include the documented Workers production origin `https://engineering-knowledge-h871.hunghoang87121.workers.dev`. This is a source-level CORS defect/risk for analysis requests from the primary Workers-hosted app.
- The function authenticates the caller and queries `user_roles` through a service-role client for Admin/Editor, but does not check `hub_user_accounts.status`. A disabled user with a still-valid access token may therefore pass this endpoint's role check unless another control blocks it.
- Required follow-up before production acceptance from Cloudflare: add exact-origin CORS allowlisting; reject disabled lifecycle accounts before enqueue; deploy the function; test with an active Editor and a disabled account with an existing session.
- Upload limit and AI processing limit are different: frontend Storage upload allows up to 50 MB for supported PDF/Office formats, but the current AI analysis flow is PDF-only and both frontend and worker enforce 5 MiB. Office files are stored but skipped for AI analysis.
- No live Supabase state, queue records, secret values, approval flag or Gemini free-tier quota was inspected in the 2026-12-20 documentation audit. Do not infer these from repository source or a green scheduled workflow.

 
## Enqueue authorization hardening — 2026-12-20

- enqueue-analysis/access-control.ts now owns the exact GitHub Pages + Cloudflare Workers origin allowlist. Unlisted Origin headers are rejected; CORS does not use wildcard or arbitrary origin reflection. Requests without Origin remain valid for trusted server-to-server invocation.
- Before the service-role role lookup and queue RPC, enqueue-analysis now checks hub_user_accounts.status. Disabled/unexpected non-active statuses return 403; lifecycle lookup errors fail closed. Missing lifecycle rows remain active for legacy email-account compatibility under migration 0013.
- Unit tests cover the origin allowlist and lifecycle-status decisions. The main-branch validation workflow now type-checks and runs these tests.
- Deployment is still required: these commits update GitHub source only. Deploy the enqueue-analysis Edge Function with the manual Supabase workflow and perform the Cloudflare-origin + disabled-existing-session acceptance tests before marking production fixed.

 
### Enqueue syntax correction — 2026-12-20
- The first Deno validation attempt exposed an invalid regex literal in the existing Supabase URL trailing-slash normalization expression.
- Corrected it to a valid slash-escaped regex in enqueue-analysis/index.ts. The first CI failure belongs to the pre-correction commit; a post-fix CI result is still pending.

 
### Validation result — 2026-12-20
- GitHub Actions run 50619360072 (run number 88) passed: Deno type-check, frontend JavaScript syntax check, and all unit tests including enqueue access-control tests.
- The EdgeRuntime.waitUntil global is explicitly declared for standalone Deno type-checking; Supabase Edge Runtime supplies it at runtime.
- Production deployment and live tests from Cloudflare/GitHub Pages remain outstanding.

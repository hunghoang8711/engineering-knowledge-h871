# Engineering Knowledge Hub — H871

A free-first engineering knowledge base for automation machine design: projects, customers, technical documents, calculations, lessons learned, and searchable knowledge.

## Current project status — 2026-12-21

The canonical current-state audit and continuation handover is [H871 Project Status & Engineering Handover](docs/PROJECT_STATUS_2026-12-20.md). It supersedes older status snapshots where later source inspection or user-confirmed evidence exists.

- **Repository:** `hunghoang8711/engineering-knowledge-h871`, branch `main`, currently Public. Keep it Public until the owner explicitly authorizes a visibility change.
- **Frontend:** `frontend/`; Cloudflare Worker `engineering-knowledge-h871` with Static Assets configured to serve `./frontend`. Last documented production URL: https://engineering-knowledge-h871.hunghoang87121.workers.dev/. GitHub Pages remains a fallback. The 2026-12-06 Cloudflare rollout was user-reported; a fresh live deployment check was not performed in the 2026-12-20 documentation audit.
- **Backend:** dedicated Supabase project `hwynbpvorlusicgafuxs`, region `ap-southeast-1`; private Storage bucket `h871-project-documents`. Live schema/functions/secrets were not queried in this audit.
- **Authentication:** username login and separate Administration route exist in source. User reported Viewer, Editor and Admin core tests PASS. The 2026-12-06 GitHub Actions run documented in the deployment notes confirmed deployment of `admin-manage-users` and `username-login`. Disabled-account enforcement still needs full second-browser acceptance and confirmation of migration 0014.
- **AI:** durable enqueue/worker source, migrations 0007–0009 and a five-minute scheduled workflow exist. PDF analysis is limited to 5 MiB; upload/storage accepts supported Office/PDF formats up to 50 MB. A synthetic test was user-reported successful; current live queue, secrets and approval flag were not rechecked.
- **Time Chart:** current active baseline is the pre-AND rollback version of `frontend/cycle-time-univer.html`. Both Manual and Formula arrows are dashed (muted gray / cyan); adjacent continuous links are hidden within 0.01 s; stepped orthogonal routing is active. Time Chart AND nodes and the vertical-spacing slider were rolled back and must not be reintroduced without approval.
- **F-01/F-02:** the `enqueue-analysis` source fixes for Cloudflare CORS and disabled-account lifecycle checks passed CI (Actions run `50619360072`, run 88). The owner reported successful Supabase deployment on 2026-12-21 after rotating the `SUPABASE_ACCESS_TOKEN` GitHub secret. Production acceptance tests remain pending; do not claim the end-to-end behavior is verified yet.

Start every new task with [Start Here](knowledge-skills/START_HERE.md), [Project Context](knowledge-skills/PROJECT_CONTEXT.md), [Skill Index](knowledge-skills/SKILL_INDEX.md), and the latest relevant [Project Master History](docs/PROJECT_MASTER_HISTORY.md).

## Safety principles

- This repository is separate from all other websites and databases.
- Never commit source documents, customer drawings, credentials, API keys, or confidential company data.
- Do not put Supabase `service_role` keys or other secrets in browser code.
- Keep source documents in an approved company folder/network share; store metadata and searchable extracted text separately.
- AI-generated information must retain source references and remain marked as unreviewed until verified.
- Free-first means no billing activation, paid model, or silent paid fallback. Check current provider eligibility and quota before use.

## Mandatory continuation guide

Start with:
1. [Start Here](knowledge-skills/START_HERE.md)
2. [Project Context](knowledge-skills/PROJECT_CONTEXT.md)
3. [Skill Index](knowledge-skills/SKILL_INDEX.md)
4. [Project Master History](docs/PROJECT_MASTER_HISTORY.md)

The skills package is curated from retained project conversations, project memory, repository documentation, and commit evidence. It is not a verbatim transcript archive. Always inspect current source, deployment, and backend state before implementation.

## Architecture

- `frontend/`: static web interface, deployed to Cloudflare Workers Static Assets; GitHub Pages remains a fallback deployment.
- `wrangler.jsonc`: Cloudflare Workers Static Assets configuration for `frontend/`.
- `supabase/`: SQL migrations and server-side Edge Functions.
- `docs/`: architecture, security, project decisions, and chronological history.
- `knowledge-skills/`: durable engineering skills, failure lessons, project context, and continuation playbooks.

Supabase project: dedicated H871 project `hwynbpvorlusicgafuxs`, region `ap-southeast-1`. The Storage bucket `h871-project-documents` is private. Confirm live schema, RLS, functions, secrets, and bucket settings before making backend changes.

## Key feature documentation

- [Username authentication and deployment](docs/username-authentication.md)
- [Supabase setup and migration order](docs/supabase-setup.md)
- [Security checklist](docs/security.md)
- [AI Project Intelligence](docs/ai-project-intelligence.md)
- [Asynchronous analysis job contract](docs/async-analysis-job-contract.md)
- [Architecture](docs/architecture.md)

## Change and verification policy

- Work incrementally on `main` for routine changes; avoid branches for every small fix.
- Inspect the current source and latest master history before editing.
- Preserve existing data, IDs, schema, RLS, saved charts, formulas, and user workflows unless the request explicitly requires a change.
- Reconcile live Supabase state before applying any migration.
- No unapproved billing, paid services, paid model fallback, or external data processing.
- Distinguish source verification, CI verification, live deployment, and user-confirmed browser/backend acceptance.
- Update the relevant skill and `docs/PROJECT_MASTER_HISTORY.md` after every meaningful change.

## Historical note

The initial bootstrap documentation and early setup instructions are retained in Git history. For the current implementation state, use the continuation guide and the latest dated master-history entries above; do not treat old "not configured yet" bootstrap statements as current status.


## Cloudflare production deployment

- Production URL: https://engineering-knowledge-h871.hunghoang87121.workers.dev/
- Cloudflare Worker name: `engineering-knowledge-h871`.
- Static asset root: `./frontend`, configured in root `wrangler.jsonc`.
- Workers Builds deploy command: `npx wrangler deploy`; build command remains empty because the frontend is static HTML/CSS/JavaScript.
- Keep the GitHub Pages workflow intact as a fallback until Cloudflare and Supabase acceptance checks are complete.
- See [Cloudflare Workers deployment](docs/cloudflare-workers-deployment.md) for the deployment boundary and verification checklist.

 
### F-01/F-02 deployment update (2026-12-21)

- enqueue-analysis now has exact GitHub Pages + Cloudflare CORS allowlisting and rejects disabled lifecycle accounts before privileged role lookup/job creation.
- Added unit tests and main-branch CI coverage for the access-control helpers.
- The updated Edge Function has now been deployed successfully according to the owner. Production acceptance remains open. Separately review `check-account-status` and migration 0014 before declaring global disabled-account enforcement complete.
- Details: docs/PROJECT_STATUS_2026-12-20.md and docs/async-analysis-job-contract.md.

 
- Validation: GitHub Actions run `50619360072` passed Deno type-check, frontend syntax check and unit tests. The owner subsequently confirmed successful `enqueue-analysis` deployment after replacing an invalid Supabase PAT in the GitHub Actions secret. Live CORS/account/AI acceptance remains outstanding.

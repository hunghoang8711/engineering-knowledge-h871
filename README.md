# Engineering Knowledge Hub — H871

A free-first engineering knowledge base for automation machine design: projects, customers, technical documents, calculations, lessons learned, and searchable knowledge.

## Current project status — 2026-12-05

The repository has progressed beyond the initial bootstrap. The current continuation guide is [H871 Engineering Knowledge & Skills Package](knowledge-skills/README.md); the root README is only a short orientation, not the full project history.

- **Frontend:** `frontend/` is the static site source. GitHub Pages remains configured as a fallback deployment. Cloudflare Workers production hosting is configured through root `wrangler.jsonc` with Static Assets pointing to `./frontend`; confirm the latest Workers Build deployment before treating a GitHub commit as live.
- **Authentication:** Existing email authentication is preserved. Username + password sign-in, admin-managed username account creation/listing, and role assignment (`admin`, `editor`, `viewer`) are implemented in repository source. Migration `0012_username_auth.sql` and Edge Functions `username-login` / `admin-manage-users` are committed. **Do not assume the migration and both Edge Functions are deployed to Supabase or that end-to-end username login has passed until the live deployment and test are explicitly confirmed.**
- **AI analysis:** The repository contains durable enqueue/worker code, queue migrations, and a GitHub Actions worker scheduled every five minutes. Recent worker workflow runs completed successfully. A successful workflow run proves the endpoint returned an accepted response; it does not by itself prove that a real document job was processed successfully. A synthetic test was user-reported successful for project `TEST2026-01`; verify the current job record and deployed functions before relying on production behavior.
- **Time Chart:** Univer spreadsheet and Process Flow features are present. Spreadsheet data/formulas remain the source of truth. Review the latest master history and run browser acceptance tests before changing chart or dependency behavior.
- **Data safety:** Keep company/customer documents and credentials out of this public repository. Protect existing Supabase data and RLS. Do not apply migrations merely because a file exists.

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

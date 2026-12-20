# Cloudflare Workers deployment — H871

## Production target

- Worker: `engineering-knowledge-h871`
- Production URL: https://engineering-knowledge-h871.hunghoang87121.workers.dev/
- GitHub source: `hunghoang8711/engineering-knowledge-h871`, branch `main`
- Static frontend directory: `frontend/`

## Workers Static Assets

Root `wrangler.jsonc` declares the Worker name and serves static assets from `./frontend`. There is no frontend build step: H871 is a static HTML/CSS/JavaScript application that calls Supabase directly from the browser and through Supabase Edge Functions.

Workers Builds settings:
- Build command: leave blank.
- Deploy command: `npx wrangler deploy`.
- Root directory: repository root.
- Production branch: `main`.

Do not change the Worker name in Wrangler config unless intentionally migrating the production Worker. Do not upload the repository root as public assets; only `frontend/` is the asset directory.

## Dedicated Administration route

- Main workspace: `/index.html`.
- Admin console: `/admin.html`.
- The main workspace does not embed the account-management panel.
- Admin navigation is hidden by default and shown only after the existing role lookup returns `admin`.
- Direct access to `admin.html` requires a valid Supabase session and a successful `admin-manage-users` Edge Function `list` call. Anonymous, non-admin, disabled, or unverified sessions are denied.
- The admin Edge Function remains the authorization boundary. Hiding a navigation link or page is not a substitute for server authorization.

## Supabase Edge Function origin allowlist

The following functions now explicitly allow both the legacy GitHub Pages origin and the current Workers production origin:
- `admin-manage-users`
- `username-login`

After source changes, deploy both functions to the H871 Supabase project. The repository's existing manual GitHub Actions workflow now includes an `auth-and-admin` target:

1. Open GitHub repository → **Actions** → **H871 deploy Supabase Edge Functions**.
2. Select **Run workflow**, branch `main`, target `auth-and-admin`.
3. Confirm the run deploys both `admin-manage-users` and `username-login` successfully.
4. The workflow requires the repository Actions secret `SUPABASE_ACCESS_TOKEN`. If it is missing, add it in Settings → Secrets and variables → Actions. Never paste the token into chat or commit it.

Alternatively, use Windows Command Prompt / PowerShell:
```powershell
npx.cmd supabase@latest functions deploy admin-manage-users --project-ref hwynbpvorlusicgafuxs
npx.cmd supabase@latest functions deploy username-login --project-ref hwynbpvorlusicgafuxs
```

This requires the Supabase CLI to be authenticated for the correct project. Do not expose or commit the service-role key. No SQL migration is required for these CORS-only function changes.

## Release checklist

1. Confirm the latest Cloudflare Workers Build for branch `main` is Ready and references the latest Git commit.
2. Open the production root and hard-refresh. The Overview must not contain User Management.
3. Open `/admin.html` while signed out; it must deny access and return to the workspace.
4. Deploy the two Edge Functions above.
5. Sign in as Admin and open Administration; account list and audit log must load.
6. Sign in as Viewer and Editor; the Administration navigation item must remain hidden and direct `/admin.html` access must be denied.
7. Sign out from the admin console; the page must return to the main workspace.
8. Confirm account creation, role change, disable/enable, reset-password and audit actions only with a dedicated test account.
9. Keep GitHub Pages available until the Cloudflare + Supabase acceptance checks pass.

## Evidence boundary

A successful GitHub Pages Actions run proves only the GitHub Pages workflow. A successful GitHub commit proves only source changes. Cloudflare Workers Build status proves Worker deployment, and live browser tests prove the corresponding frontend behavior. Supabase Edge Function deployment must be verified separately.


## 2026-12-06 rollout checkpoint

- Supabase deployment workflow `H871 deploy Supabase Edge Functions` completed successfully (GitHub Actions run ID `47623593035`).
- The job logs confirm both `admin-manage-users` and `username-login` were deployed to project `hwynbpvorlusicgafuxs`.
- The earlier failed run (ID `47622010467`) was caused by an invalid `SUPABASE_ACCESS_TOKEN`; the user replaced the GitHub Actions secret with a valid Supabase Personal Access Token before the successful run. Never store the token itself in repository files.
- User reports the Cloudflare site and separate Administration route now behave as expected. Treat this as user-reported browser verification; continue the Guest / Viewer / Editor / Admin and account-lifecycle acceptance matrix before changing repository visibility.
- GitHub Pages remains enabled as fallback. Repository visibility remains Public pending explicit user approval and verification of Cloudflare and ChatGPT GitHub connector access after any future Private switch.

 
## Repository source audit — 2026-12-20

The following source-level compatibility items remain open; no live browser test was performed in this audit:

1. `username-login` and `admin-manage-users` explicitly allow both GitHub Pages and the Workers production origin. However, `enqueue-analysis` still has a fixed GitHub Pages-only CORS origin even though `frontend/navigation.js` invokes it. PDF analysis initiated from the Workers origin may fail CORS. Add the exact Workers origin, deploy the function and test from the production site before marking this path accepted.
2. `check-account-status` also has GitHub Pages-only CORS. The inspected primary frontend modules did not show a direct invocation, and the manual deployment workflow does not include a `check-account-status` target. Confirm whether this is still the intended client-side session guard; if so, wire it to the frontend, add the exact Workers origin, add a deploy target and test it.
3. `enqueue-analysis` checks Auth identity and Admin/Editor role using a service-role query but does not also inspect `hub_user_accounts.status`. Add a server-side disabled-account check before job creation; RLS does not protect a service-role query.
4. Migration 0014 and the deployed status of `check-account-status` were not independently verified on 2026-12-20. Inspect the live migration state and policies read-only before applying or replaying any migration.

The 2026-12-06 successful deployment run documented above covers `admin-manage-users` and `username-login`; it does not prove that `enqueue-analysis` or `check-account-status` is deployed with Cloudflare-compatible CORS.

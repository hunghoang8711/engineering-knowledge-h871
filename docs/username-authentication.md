# H871 username + password authentication

## Design
- Existing Supabase Auth remains the credential authority. Passwords are never stored in application tables.
- A private `public.hub_usernames` table maps a normalized username to an Auth user UUID. RLS is enabled and no client policies/grants are provided.
- Username login is handled by the `username-login` Edge Function. It looks up the mapping with the service-role key, then delegates password verification to Supabase Auth and returns the resulting session tokens.
- Account creation/listing is handled by `admin-manage-users`. It requires a valid signed-in caller with the `admin` role. New Auth users receive an internal non-routable address under `login.h871.invalid`; no real email is required.
- Roles remain `admin`, `editor`, and `viewer` in `public.user_roles`. Existing email-based accounts and sign-in remain supported.

## Username rules
- 3–32 characters; lowercase letters, digits, dot, underscore, hyphen.
- Password: minimum 10 characters; maximum 128 characters.
- Admin creates accounts and assigns role at creation. Public sign-up is not used for username accounts.
- The UI never displays or stores a user's password after account creation.

## Deployment
1. Back up the H871 Supabase database.
2. In the H871 Supabase SQL Editor, run `supabase/migrations/0012_username_auth.sql`.
3. Deploy both Edge Functions:
   - `supabase/functions/username-login`
   - `supabase/functions/admin-manage-users`
4. Confirm Edge Function secrets are set by Supabase: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. Never put the service-role key in GitHub or browser code.
5. Deploy the GitHub Pages frontend from `main`.
6. Sign in with the existing administrator account (email login still works). The User Management panel appears only for users with the `admin` role.
7. Create a test account with role `viewer`; verify it can sign in by username and cannot write. Then test an `editor` account and verify write access.

## Security notes
- Username lookup is not exposed through a browser-readable table or public RPC.
- Invalid username/password responses are deliberately generic.
- The synthetic email domain is reserved and cannot receive mail. Do not use this method for password-reset-by-email flows; implement a separate admin reset flow if needed.
- Do not use the username as a password or reuse an administrator password.
- CORS is restricted to the current H871 GitHub Pages origin. If the site is moved to a custom domain, update the allowlist in both functions.
- This source change does not itself apply the SQL migration or deploy Edge Functions. Live activation requires the deployment steps above.


## Repository implementation and deployment status — 2026-12-05

The following repository implementation is present on `main`:
- Migration `supabase/migrations/0012_username_auth.sql` creates the private username-to-Auth-user mapping table, enables RLS, and revokes direct anon/authenticated table access.
- Edge Functions: `username-login` and `admin-manage-users`.
- Frontend supports username sign-in while preserving the existing email sign-in path, and includes an admin-only user management panel.
- Usernames are 3–32 lowercase letters, digits, dot, underscore, or hyphen. Passwords remain in Supabase Auth; the mapping table stores no password.
- The admin management function verifies the caller's Auth session and requires the `admin` role before listing or creating username accounts.
- Public sign-up is disabled in the intended controlled-account workflow.

Related source commits include `e7e02e4` (authentication foundation), `ed7c33f` (username sign-in), `e18b736` (admin UI), `9413a7c` (controlled sign-up), `d8ba90d` (deployment guide), and `cdba617` (hide admin panel immediately on sign-out).

GitHub Pages deployment workflow completed successfully for commit `cdba61777e17a5177f4bedfadadad687d66d003d` on 2026-12-04. This verifies the repository deployment workflow only. The Supabase migration and both Edge Functions still require live deployment confirmation, followed by real username login and admin/editor/viewer authorization tests. Do not claim end-to-end authentication acceptance based on the Pages workflow.

Security boundary: do not store passwords in application tables, expose username mappings to browser clients, or place the service-role key in frontend code.


## Authorization validation — 2026-12-06

### Confirmed by source review
- `public.has_hub_role(text[])` checks the signed-in user's role in `public.user_roles`.
- Shared engineering tables grant SELECT to authenticated users.
- INSERT/UPDATE/DELETE policies for projects, customers, documents, knowledge entries, tags and document tags require `admin` or `editor`.
- Users can read their own role; only admins can manage role rows through the database policy.
- `admin-manage-users` validates the caller JWT and checks the Admin role server-side before listing or creating accounts.
- `hub_usernames` is not directly accessible to anon/authenticated clients.

### Live validation status — 2026-12-06
- Admin login and User Management visibility: confirmed by user in browser.
- Username login for a newly created account: confirmed by user in browser.
- Core production role validation: user reported PASS for Viewer, Editor and Admin.
  - Viewer: PASS (user-reported).
  - Editor: PASS (user-reported).
  - Admin: PASS (user-reported).
- This confirms the user's overall role test result, but the exact individual API operations and negative test evidence were not supplied. Do not infer that every operation in the matrix below was separately exercised.
- Duplicate username, invalid password policy and unauthenticated/non-admin Edge Function calls: pending explicit negative tests unless separately recorded.
- Legacy email login regression, session refresh and sign-out/reload: pending explicit evidence unless separately recorded.

Core role validation is accepted based on the user's production test report. Security edge-case validation remains open.

### Role acceptance matrix
| Test | Viewer | Editor | Admin | Expected result | Evidence |
|---|---:|---:|---:|---|---|
| Username/password sign-in | PASS | PASS | PASS | Valid credentials establish a session | User-reported production role test |
| Read shared workspace records | PASS* | PASS* | PASS* | Authenticated read policies apply | *Included in role test only to the extent exercised by user |
| Create/update/delete shared records | PASS* | PASS* | PASS* | Viewer denied; Editor/Admin allowed by RLS | *Exact operations not individually itemized |
| Open User Management panel | Deny | Deny | PASS* | Admin-only UI and server-side check | Admin visibility previously confirmed; non-admin hiding still requires explicit check |
| Call `admin-manage-users` list/create | Deny | Deny | PASS* | Edge Function must return 403 for non-admin | Non-admin 403 still requires direct negative test |
| Sign out and reload | Pending | Pending | Pending | Session is cleared and protected UI is hidden | Regression test pending |

### Safe production test procedure

Core role testing has been reported PASS for all three roles. Use the remaining steps below as a security/regression checklist, not as a claim that the role tests failed.
1. Keep the existing Admin account. Do not demote or delete it.
2. Create separate temporary accounts such as `h871_viewer_test` and `h871_editor_test`; use unique strong passwords and never reuse the Admin password.
3. As Viewer, verify shared records can be read. Attempt one harmless write against a dedicated test record/table; expected result is an RLS permission denial. Do not test against production business records.
4. As Editor, create a clearly named test knowledge entry, confirm it is saved, then remove it using an authorized cleanup process if deletion is permitted.
5. As Admin, confirm User Management is visible and the user list loads. Confirm the existing Admin can still sign in with the legacy email path.
6. Sign out, refresh the page and confirm protected actions remain unavailable until sign-in.
7. Record actual outcomes and date here; do not infer PASS from UI appearance alone.

### Security follow-up backlog
- Add server-side rate limiting / abuse protection to username login; current implementation has no application-level throttle in this function.
- Add Admin-managed password reset/change workflow because synthetic `.invalid` emails cannot receive password-reset mail.
- Add account disable/enable and role-change actions with audit history; these are not implemented in the current User Management UI.
- Consider session revocation and account lifecycle policy before broad rollout.

### Engineering lesson
Frontend role checks and disabled form controls are not security boundaries. PostgreSQL RLS and the Edge Function's server-side Admin check are the enforcement layers. A role is accepted only after a real API write/read test, not merely because the interface displays the expected label.


## Production test checkpoint — 2026-12-06

User-reported result from the live H871 Production environment:
- Viewer: PASS
- Editor: PASS
- Admin: PASS

Decision:
- Accept the core three-role production test milestone.
- Keep the authentication/authorization workstream open for negative security tests, legacy Admin email regression, session lifecycle checks and account lifecycle improvements.
- Do not change or remove the existing Admin account during follow-up testing.

Next recommended engineering phase:
1. Complete negative authorization tests: call `admin-manage-users` as Viewer and Editor and verify HTTP 403; verify anonymous calls are rejected.
2. Validate duplicate username and password-policy errors without creating unintended accounts.
3. Regression-test legacy Admin email sign-in, refresh-token/session persistence, sign-out and page reload.
4. Implement Admin account lifecycle controls: change role, disable/enable account, and reset password through secure server-side operations. Add audit records for every privileged change.
5. Add rate limiting / abuse protection to `username-login` before broad rollout.

Record test evidence (date, test account role, action, expected result, actual result) without recording passwords or access tokens.


## User Management V2 — implementation and rollout

### Implemented in repository
- Migration `0013_user_management_v2.sql` adds private `hub_user_accounts` lifecycle state and `hub_user_audit_log`; direct browser access is revoked and RLS is enabled.
- `public.has_hub_role(text[])` now excludes accounts whose lifecycle status is `disabled`. Existing accounts without a lifecycle row remain active for backward compatibility.
- `username-login` rejects disabled username accounts before password sign-in.
- `admin-manage-users` now supports:
  - `list`: username, role and account status.
  - `update_role`: change Viewer / Editor / Admin.
  - `set_status`: disable or re-enable an account.
  - `reset_password`: Admin sets a new 10–128 character temporary password.
  - `audit_list`: view the latest 100 account events.
- Admin UI includes role editing, status toggle, password reset and recent audit activity.
- Signed-in users can change their own password from Profile overview using Supabase Auth.
- The existing email-based Admin account is preserved. The current management table enumerates username-mapped accounts; legacy email-only accounts are not yet listed or lifecycle-managed through this panel.

### Disable / enable behavior
- Disable sets lifecycle status to `disabled` and applies a long Supabase Auth ban.
- The updated `has_hub_role` function makes existing JWT sessions lose role-derived database access immediately, even if the access token has not yet expired.
- Auth ban blocks new sign-ins and token refresh while disabled.
- Enable removes the Auth ban and returns lifecycle status to `active`.
- The UI/backend prevents self-disable and prevents demoting or disabling the last active Admin account.
- Account rows and authored business records are not deleted.

### Deployment — required before using V2 in Production
1. Back up the Supabase database.
2. Run `supabase/migrations/0013_user_management_v2.sql` in the H871 Supabase SQL Editor. Do not run it before the earlier username-auth migration.
3. Deploy both updated functions:
   - `npx.cmd supabase@latest functions deploy admin-manage-users`
   - `npx.cmd supabase@latest functions deploy username-login`
4. Wait for the GitHub Pages deployment from `main`, then hard-refresh the site.
5. Sign in as Admin and verify the account list shows Active status and role controls.
6. Test on a dedicated non-critical username account: change role, disable, verify username login is rejected and existing session cannot read/write role-protected data, then enable and sign in again.
7. Test password reset and user self-service password change. Do not send temporary passwords in chat, source control or audit details.
8. Verify audit events are created for account creation, role change, disable/enable and password reset.

### Important release boundary
The V2 source code and migration are committed to GitHub, but they are not live until the migration, updated Edge Functions and GitHub Pages frontend have all been deployed. Do not operate the new controls before migration 0013 and both function deployments are complete.

### Remaining hardening
- Last-Admin protection is checked in the Edge Function; simultaneous concurrent Admin changes should be prevented by a future transactional database RPC/lock if multiple administrators routinely manage accounts at the same time.
- Audit logging currently records username-account lifecycle actions. It does not yet cover every authentication event or all workspace data edits.
- Legacy email-only accounts are preserved but are outside the current username account listing and lifecycle controls.
- Add login rate limiting / abuse protection before broad organizational rollout.


## User Management V2 frontend bug fix — 2026-12-06

Production troubleshooting identified that the role/status/password action buttons invoked the callback without passing the target username. This caused the request body to omit `username`, so the Edge Function could not resolve the target account. The frontend now closes over each rendered user's username and explicitly includes it in `update_role`, `set_status`, and `reset_password` requests. Cancelled confirmation dialogs no longer trigger an unnecessary list/audit refresh.

The admin panel access check now hides the panel before each asynchronous session/role verification, ignores stale overlapping checks, and reveals the panel only after a verified Admin role. A specific `#user-admin-panel[hidden]` CSS rule with `!important` reinforces the initial hidden state. Frontend asset query versions were bumped to force GitHub Pages/browser cache refresh.

### Production verification still required
- Wait for the GitHub Pages workflow to complete, then hard-refresh the site (Ctrl+F5).
- As Admin, change a dedicated test account from Viewer to Editor and verify the role persists after refresh.
- Disable that same test account, verify its status changes to Disabled, then Enable it again.
- Test password reset only with a dedicated test account; share the temporary password securely and do not record it in chat or source control.
- Sign in as Viewer and Editor, navigate between pages, and confirm the User Management / Create user panel never appears, including during initial load.

These frontend changes do not require another SQL migration or Edge Function deployment. The already-deployed `admin-manage-users` and `username-login` functions remain the backend for these actions.


### Edge Function error diagnostics — 2026-12-06

The User Management frontend now reads the JSON response body from Supabase `FunctionsHttpError.context` and displays the Edge Function's actual error code/message and HTTP status. This replaces the generic SDK non-2xx message, allowing production failures such as `USER_NOT_FOUND`, `ADMIN_REQUIRED`, `ROLE_UPDATE_FAILED`, or `LAST_ACTIVE_ADMIN` to be distinguished. This is a frontend-only diagnostic change; it does not modify database data or Edge Function behavior.


## Disabled-account session enforcement (Migration 0014)

Migration `0014_enforce_disabled_account_access.sql` replaces permissive authenticated-read policies with active-role checks for workspace records, project AI analyses/history, Time Charts, project/customer links, and private document downloads. A disabled account therefore cannot continue reading workspace data using an already-issued JWT.

The `check-account-status` Edge Function validates the current bearer session against the account lifecycle table. The frontend calls it on startup, browser focus/tab return, and every 15 seconds. A disabled or invalid session is signed out locally and cached workspace content is cleared. This frontend check improves user experience; Supabase RLS is the authoritative data-access control.

Deployment and verification:
1. Apply `supabase/migrations/0014_enforce_disabled_account_access.sql` in the H871 Supabase SQL Editor.
2. Deploy `npx.cmd supabase@latest functions deploy check-account-status`.
3. Wait for the GitHub Pages workflow to finish deploying the updated frontend.
4. Sign in as a test user in Browser B. From Browser A, disable that user.
5. In Browser B, attempt a direct table read and refresh/navigate. Reads must return no protected records / an RLS denial, and the session guard must sign Browser B out on its next check (within approximately 15 seconds while active, or when the tab regains focus).
6. Confirm the disabled account cannot sign in again. Re-enable it from an Admin account to restore access.

Note: previously generated, unexpired signed storage URLs are bearer links and may remain usable until their expiry. Do not distribute long-lived signed URLs for confidential files.

 
## Consolidated authentication status and source audit — 2026-12-20

### Evidence carried forward
- User-reported production core role tests: Viewer PASS, Editor PASS, Admin PASS.
- GitHub Actions run `47623593035` on 2026-12-06 confirmed successful deployment of `admin-manage-users` and `username-login` to H871 Supabase project `hwynbpvorlusicgafuxs`.
- User-reported migration 0013 execution succeeded. Do not infer migration 0014 was applied; verify the live migration history and resulting policies.
- The Cloudflare Workers production rollout was user-reported working on 2026-12-06. No fresh live browser or Supabase verification was performed on 2026-12-20.

### Current source-level findings
- `username-login` and `admin-manage-users` have exact-origin CORS entries for both GitHub Pages and the Cloudflare Workers production URL.
- `check-account-status` currently has a GitHub Pages-only CORS origin. The inspected primary frontend modules did not show a direct call to this function; verify intended integration before claiming automatic client-side sign-out enforcement.
- The manual Supabase deployment workflow does not expose a `check-account-status` deployment target.
- `enqueue-analysis` also has Pages-only CORS and does not check `hub_user_accounts.status` before its service-role Admin/Editor role lookup. See [async analysis contract](async-analysis-job-contract.md).
- Migration 0014 defines active-role read policies for workspace data and private document downloads. Its live deployment was not checked in the 2026-12-20 audit.

### Required acceptance before broad rollout
1. Verify migration 0014 is applied and active-role RLS policies exist; do not blindly rerun the migration.
2. Test disabling a user in Browser A while Browser B holds an existing session. Browser B must lose direct protected table reads and private document access immediately through RLS; the client may sign out on its next verified status check.
3. Verify disabled username login is rejected, and re-enable restores access.
4. Verify Guest, Viewer and Editor receive 401/403 from Admin-only function actions; preserve the existing Admin account.
5. Confirm legacy email Admin login, sign-out, refresh and page reload.
6. Add rate limiting for username login and transactional last-Admin protection before broad organizational rollout.

Do not store passwords, tokens, user UUIDs or sensitive audit payloads in project documentation.

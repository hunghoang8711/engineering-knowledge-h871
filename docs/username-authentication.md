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

### Live validation status
- Admin login and User Management visibility: confirmed by user in browser.
- Username login for a newly created account: confirmed by user in browser.
- Viewer read-only enforcement: pending explicit negative write test.
- Editor create/update permission: pending live test.
- Admin full-access and legacy email login: pending explicit regression test.
- Duplicate username, invalid password policy and unauthenticated/non-admin Edge Function calls: pending negative tests.
- Session persistence, refresh and sign-out behavior: pending regression tests.

Do not mark role-level acceptance complete until each test is performed against the production site with dedicated test accounts.

### Role acceptance matrix
| Test | Viewer | Editor | Admin | Expected result |
|---|---:|---:|---:|---|
| Sign in with username/password | Required | Required | Required | Valid credentials establish a session |
| Read shared workspace records | Allow | Allow | Allow | Authenticated read policies apply |
| Create/update/delete shared records | Deny | Allow | Allow | RLS is authoritative; UI disabling is only a convenience |
| Open User Management panel | Deny | Deny | Allow | Admin-only UI and server-side check |
| Call `admin-manage-users` list/create | Deny | Deny | Allow | Edge Function must return 403 for non-admin |
| Sign out and reload | Required | Required | Required | Session is cleared and protected UI is hidden |

### Safe production test procedure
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

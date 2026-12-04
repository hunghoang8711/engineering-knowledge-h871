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

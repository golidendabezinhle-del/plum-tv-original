# PLUM TV — Neon migration

The migration branch is deliberately isolated from `main`.

## Database connection
- Set `DATABASE_URL` to the Neon pooled PostgreSQL connection string in the server runtime.
- Set `PLUM_APP_URL` to `https://plum.aclclouds.online`.
- Set `RESEND_API_KEY` and `PLUM_EMAIL_FROM` for email verification and password reset.
- Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` for Google sign-in.
- Set `PAYSTACK_SECRET_KEY` only after the Paystack merchant account is activated for ZAR.
- Keep the URL server-side only. Never use a `VITE_` prefix or expose it to the browser.
- The server connection is created lazily by `src/lib/db.server.ts`.

## Identity foundation
Apply `drizzle/migrations/0002_neon_identity.sql` to a new Neon database. It creates independent PLUM TV users, roles, sessions, email-verification tokens, and password-reset tokens. Session tokens are stored as hashes. The schema intentionally does not auto-promote the first registrant to administrator.

## Remaining cutover work
This is a staged migration, not a completed backend cutover. The existing application still imports Supabase and Lovable authentication in its routes and server functions. Before deployment:
1. Port catalogue, episodes, channels, channel items, subscriptions, payments, viewing history, support inbox, and analytics tables and their query functions.
2. Implement and test PLUM-owned sign-up, verified email login, session rotation/revocation, password reset, Google OAuth callback, and admin role checks.
3. Replace all Supabase storage calls with the selected media-storage provider; Neon stores metadata and URLs, not video files.
4. Remove Supabase/Lovable packages and environment variables only after every application call site has been migrated.
5. Import and reconcile existing records without deleting the legacy source; verify counts and representative records.
6. Run lint, tests, production build, and authentication/authorization checks before any deployment.

Never put database credentials, OAuth secrets, Paystack secrets, or service credentials in source control.

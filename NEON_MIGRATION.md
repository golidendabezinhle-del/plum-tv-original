# PLUM TV — Neon migration

The migration branch is isolated from `main`. The live PLUM TV deployment has not been switched.

## Implemented in this branch
- Server-only Neon PostgreSQL connection through `DATABASE_URL`.
- PLUM-owned email/password accounts, email verification, password reset and Google OAuth.
- Optional phone-number sign-in using the same PLUM session system.
- Admin access only for the designated email after verified authentication.
- Neon-backed catalogue, episodes, channels, admin catalogue/channel management, My List, watch progress, playback analytics and private support messages.
- R10 / R20 Paystack initialization and server-side transaction verification. Access activates only after Paystack reports a matching successful transaction.
- A migration runner that applies PLUM SQL migrations 0002 and later, and deliberately skips the legacy Supabase-only migration 0000.

## Required server environment
- `DATABASE_URL`: Neon pooled PostgreSQL connection string.
- `PLUM_APP_URL`: `https://plum.aclclouds.online`.
- `RESEND_API_KEY` and `PLUM_EMAIL_FROM`: email verification and password reset.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`: Google sign-in.
- `PAYSTACK_SECRET_KEY`: only after the Paystack merchant account is activated for ZAR.
- `PLUM_MOVIE_SERVER_URL` (optional): active Termux movie-feed base URL ending before `/api/movies`.

Never put these values in source control or expose them with a `VITE_` prefix.

## Database setup
Run `npm run db:migrate` with `DATABASE_URL` set. The runner creates `plum_schema_migrations`, applies numbered PLUM migrations once, and records each successful migration.

## Remaining before production cutover
1. Connect the Neon project and apply the migrations.
2. Export the legacy catalogue, episodes, channels, account/subscription records and support data; import and reconcile them without deleting the source.
3. Configure email, Google OAuth and Paystack credentials and verify their callbacks.
4. Choose a proper object-storage provider for video and poster files. Neon stores records and URLs, not large media files. Direct external video URLs can be stored; direct file upload remains disabled until storage is connected.
5. Test login, admin access, catalogue CRUD, channels, subscriptions, playback, support inbox and mobile APK.
6. Run the production build and deploy only after the checks pass.

The legacy Supabase project and its data remain untouched. No live deployment or database cutover has been performed.

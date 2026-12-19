# PLUMTV Cloudzet database server

Standalone Node.js API backed by SQLite at `/data/cloudzet.sqlite`. Attach a persistent volume at `/data`; do not use ephemeral container storage for the database.

## Required environment
- `OWNER_EMAIL`: sole owner login email.
- `OWNER_PASSWORD_HASH`: bcrypt hash of the owner password. Generate offline with `node -e "console.log(require('bcryptjs').hashSync('YOUR_PASSWORD', 12))"` after installing bcryptjs, or use a trusted password manager's generator workflow. Never commit the password or hash.
- `SESSION_SECRET`: long random secret (at least 32 random bytes, hex/base64).
- `DASHBOARD_ORIGIN`: exact dashboard origin allowed by CORS, e.g. the Cloudzet Vercel preview origin.
- `DATABASE_PATH`: optional; defaults to `/data/cloudzet.sqlite`.

The API creates its own tables for Cloudzet-managed content metadata, account references, subscriptions, payment references, sessions, login attempts, audit events and device bridge registrations. It does not connect to or modify PLUM TV production data. No card data or plaintext passwords are stored.

## Routes
- `GET /health`
- `GET /api/auth/setup`
- `POST /api/auth/login` `{email,password}`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `GET /api/admin/summary` (owner session)
- `GET /api/admin/records/:collection` (owner session)
- `POST /api/admin/records/:collection` (owner session; JSON metadata only)
- `DELETE /api/admin/records/:collection/:id` (owner session)

Use a persistent Railway volume mounted at `/data`. Configure `OWNER_EMAIL`, `OWNER_PASSWORD_HASH`, `SESSION_SECRET`, and `DASHBOARD_ORIGIN` as encrypted service variables before exposing the domain. Add backups before importing any production records.

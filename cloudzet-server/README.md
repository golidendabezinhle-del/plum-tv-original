# PLUMTV Cloudzet — private owner database API

This is a standalone Node.js + SQLite service for Cloudzet. It creates a separate database and does not connect to, overwrite, or migrate PLUM TV production data.

## Runtime and storage

- Node.js 22.13 or newer (uses the built-in `node:sqlite` module; no native SQLite npm addon is required).
- SQLite database path is controlled by `DATABASE_PATH`.
- Default path: `$HOME/.local/share/cloudzet/cloudzet.sqlite`.
- On Android/Termux, start with Termux's private home storage. Move the database to an SD-card path only after Android storage permission and write access are verified.
- Keep the phone powered on, online, and the API process running for remote access. A phone-hosted database is not an always-on service.
- Use HTTPS in front of the API before sending credentials or session cookies over the internet. Do not expose the raw HTTP port publicly.

## Android / Termux quick start

From Termux, install the runtime and Git with `pkg update -y && pkg install git nodejs-lts -y`. Clone this branch into a new folder (do not clone over PLUM TV folders), enter `cloudzet-server`, then run `bash termux-start.sh`. The script requests Android storage permission, creates a private owner password hash, writes a mode-600 `.env`, installs dependencies, and starts the API. It uses a writable removable SD-card mount when Android exposes one; otherwise it safely starts in Termux private storage until SD access is confirmed.

## Required private environment settings

Create a local `.env` file with mode 600. Never commit it.

- `OWNER_EMAIL`: the single owner login email.
- `OWNER_PASSWORD_HASH`: generated with `CLOUDZET_PASSWORD='your-long-password' node create-password-hash.mjs`; use a password manager and do not share the plaintext password.
- `SESSION_SECRET`: at least 32 random characters.
- `DASHBOARD_ORIGIN`: exact HTTPS origin of the Cloudzet dashboard, with no trailing slash.
- `DATABASE_PATH`: optional absolute path to the SQLite database.

## Routes

- `GET /health` — service and database health.
- `POST /api/auth/login` — owner login; creates a secure HttpOnly session cookie.
- `GET /api/auth/me` — current owner session.
- `POST /api/auth/logout` — revokes the current session.
- `GET /api/admin/summary` — record counts and recent audit events.
- `GET /api/admin/records/:collection` — list records.
- `POST /api/admin/records/:collection` — create/update metadata.
- `DELETE /api/admin/records/:collection/:id` — delete a record.

Collections are `content`, `accounts`, `subscriptions`, and `payment-references`. Passwords, tokens, card numbers, CVV/CVC, and other secret fields are rejected from records. Payment records must contain provider references only, never card details.

## Security and integration status

Owner-only allowlist, PBKDF2-SHA256 password verification, rate-limited login attempts, hashed revocable sessions, strict dashboard-origin CORS, secure cookies, input limits, SQLite file permissions, and audit events are implemented.

The Vercel dashboard and this phone-hosted API still need a verified HTTPS network route between them. No tunnel provider is assumed. Until that route is proven, use local API tests only. Back up the database before any PLUM TV data import; integration should begin read-only and must not modify the existing PLUM TV database.

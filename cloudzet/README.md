# PLUM CloudZet

PLUM CloudZet is the private owner console and offline-first Android companion for PLUM TV.

## Architecture

- **Android:** SQLCipher-encrypted SQLite database on the removable SD card. The SD card remains the primary local working copy.
- **Cloud metadata:** Supabase Postgres stores a synchronised projection of CloudZet content, account, subscription and payment-reference metadata.
- **Sync API:** Supabase Edge Function `cloudzet-sync` validates the Supabase access token, requires the PLUM TV `admin` role, rejects sensitive fields, and appends idempotent device events.
- **Web console:** Vercel serves this owner dashboard. It authenticates with Supabase Auth and reads CloudZet records under Row Level Security.
- **PLUM TV integration:** The Edge Function exposes a read-only snapshot of catalogue, account identifiers and subscription status. CloudZet does not write to PLUM TV production Auth, catalogue, order or membership tables.

## Production dashboard

`https://plumtv-cloudzet.vercel.app`

The Vercel project is `plumtv-cloudzet`, with the repository root directory set to `cloudzet`. The dashboard requires an authenticated PLUM TV administrator. Vercel deployment protection is disabled because application-level Supabase authentication and database RLS provide the access control.

## Sync data model

- `cloudzet_sync_events` is the append-only event log used by Android devices to exchange changes. It has RLS enabled and no client policies; only the service-role Edge Function can access it.
- `cloudzet_records` is the current-state projection used by the web console. RLS allows an authenticated administrator to read only their own records. Client writes are not granted; all writes pass through the JWT-verified Edge Function.
- The Edge Function filters payload keys that could contain passwords, passphrases, payment-card numbers, CVV/CVC, secrets, or access/refresh tokens.

## SD-card and remote-file limits

The Android app stores its local database on the SD card and syncs metadata when online. Files physically stored only on the SD card are not remotely accessible while the phone is offline. Remote file replication and download are not enabled in this release; do not describe the current metadata sync as full media-file cloud storage.

## Android installation safety

The 2.0.0 Android build uses application ID `tv.plum.cloudzet.mobile` because the original signing key for the installed 1.0.0 package was not available. It installs alongside the old `tv.plum.cloudzet` app. Keep the old app and its data until the new app has been tested. The new package creates its own encrypted SD-card database and does not overwrite the old database.

## Build

- Git branch: `cloudzet-integrated-release-2026-12-20`
- Codemagic workflow: `PLUM CloudZet Android APK`
- GitHub Actions workflow: `PLUM CloudZet Android APK`
- Android application ID: `tv.plum.cloudzet.mobile`
- Android version: `2.0.0`

## Verification status

- Supabase `cloudzet-sync` Edge Function version 7 is active with JWT verification.
- The CloudZet records table and administrator-only read policy are installed.
- The Vercel dashboard is deployed and publicly reachable; sign-in and first Android sync still require end-to-end owner verification.
- No Android 2.0.0 APK is considered delivered until a build artifact is produced and its package/version/signature are verified.

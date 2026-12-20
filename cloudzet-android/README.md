# PLUM CloudZet Android

## Offline-first storage

CloudZet stores its working database on the removable SD card under the new app-specific directory:

`Android/data/tv.plum.cloudzet.mobile/files/PLUMTV-Cloudzet/database/`

The database is SQLCipher-encrypted. Its random database passphrase is wrapped by an AES-GCM key in Android Keystore. Keep the app installed and do not clear app storage; the Keystore key is required to reopen the encrypted database.

New owner-created records are committed locally and added to the encrypted sync outbox in the same SQLite transaction. The app remains usable with no network. When internet is available, WorkManager attempts sync on a connected network and retries failures. The dashboard also provides a manual **SYNC NOW** action.

## Important installation note

This release uses a new Android application ID, `tv.plum.cloudzet.mobile`, because the signing key for the installed 1.0.0 package could not be recovered. It installs alongside the existing `tv.plum.cloudzet` app and does not replace it.

- Keep the old PLUMTV CloudZet 1.0.0 app installed until the new app has been tested.
- Do not clear storage or uninstall the old app.
- The new app creates a separate encrypted database in its own SD-card app folder. It does not silently read or overwrite the old app's database.
- The existing 1.0.0 dashboard reported zero content, account and subscription records. The old app remains available as a fallback.

## Connect PLUM TV sync

1. Open the new **PLUM CloudZet** app.
2. Create its local owner login (this is separate from PLUM TV sign-in).
3. Choose **SYNC NOW**, then **CONNECT PLUM TV ADMIN SYNC**.
4. Enter the email and password for an existing PLUM TV administrator account.
5. Use **SYNC NOW** for the first sync. Later syncs run automatically when online.

The PLUM TV password is sent directly to Supabase Auth over HTTPS and is not saved. Access and refresh tokens are stored only in the encrypted SD-card database.

If the PLUM TV administrator account is Google-only and has no password credential, password-based sync login will not work until that account has a password login configured in Supabase Auth.

## What sync does

- Pushes CloudZet owner-created content, account, subscription and payment-reference metadata as idempotent events.
- Updates a separate CloudZet cloud-record projection for the web owner dashboard.
- Pulls events created by the same PLUM TV administrator on other CloudZet devices.
- Reads a separate, read-only PLUM TV snapshot of catalogue metadata, user account identifiers, and subscription status into the encrypted SD-card database.
- Never writes to PLUM TV's existing Auth users, content catalogue, payment orders, or membership tables.
- Does not transfer passwords, access tokens, refresh tokens, card numbers, CVV/CVC, or secret fields.

The live PLUM TV snapshot is read-only in CloudZet. Production changes must continue through the existing PLUM TV admin/payment flows until a separately reviewed write workflow is implemented.

## Offline limits

Local records and the last successful PLUM TV snapshot remain available offline. Queued changes upload when the device reconnects. Other devices cannot receive the latest changes until they connect to the internet and sync. Files physically stored only on the SD card are not remotely accessible while the phone is offline; cloud file replication is separate from metadata sync.

## Build

Codemagic workflow: **PLUMTV Cloudzet Android APK**  
Branch: `cloudzet-integrated-release-2026-12-20`  
Application ID: `tv.plum.cloudzet.mobile`  
Version: `2.0.0` (versionCode 1)

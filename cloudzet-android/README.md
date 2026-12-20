# PLUM TV CloudZet Android

## Offline-first storage

CloudZet stores its working database on the removable SD card under the app-specific directory:

`Android/data/tv.plum.cloudzet/files/PLUMTV-Cloudzet/database/`

The database is SQLCipher-encrypted. Its random database passphrase is wrapped by an AES-GCM key in Android Keystore. Keep the app installed and do not clear app storage; the Keystore key is required to reopen the encrypted database.

New owner-created records are committed locally and added to the encrypted sync outbox in the same SQLite transaction. The app remains usable with no network. When internet is available, WorkManager attempts sync on a connected network and retries failures. The dashboard also provides a manual **SYNC NOW** action.

## Connect PLUM TV sync

1. Install the new APK over the existing CloudZet app. Do not uninstall the old version and do not clear app storage.
2. Sign in using the existing local CloudZet owner login.
3. Choose **CONNECT PLUM TV ADMIN SYNC**.
4. Enter the email and password for an existing PLUM TV administrator account.
5. Use **SYNC NOW** for the first sync. Later syncs run automatically when online.

The PLUM TV password is sent directly to Supabase Auth over HTTPS and is not saved. Access and refresh tokens are stored only in the encrypted SD-card database.

If the PLUM TV administrator account is Google-only and has no password credential, password-based sync login will not work until that account has a password login configured in Supabase Auth.

## What sync does

- Pushes CloudZet owner-created content, account, subscription and payment-reference metadata as idempotent events.
- Pulls events created by the same PLUM TV administrator on other CloudZet devices.
- Reads a separate, read-only PLUM TV snapshot of catalogue metadata, user account identifiers, and subscription status into the encrypted SD-card database.
- Never writes to PLUM TV's existing Auth users, content catalogue, payment orders, or membership tables.
- Does not transfer passwords, access tokens, refresh tokens, card numbers, CVV/CVC, or secret fields.

The live PLUM TV snapshot is read-only in CloudZet. Production changes must continue through the existing PLUM TV admin/payment flows until a separately reviewed write workflow is implemented.

## Offline limits

Local records and the last successful PLUM TV snapshot remain available offline. Queued changes upload when the device reconnects. Other devices cannot receive the latest changes until they connect to the internet and sync.

## Build

Codemagic workflow: **PLUMTV Cloudzet Android APK**  
Branch: `plumtv-cloudzet-android-apk-2026-12-19`  
Application ID: `tv.plum.cloudzet`  
Version: `1.3.1` (versionCode 5)

Version 1.3.1 makes **SYNC NOW** a prominent dashboard action, fixes the pending-change counter, and uses the corrected PLUM TV snapshot query deployed in `cloudzet-sync` version 6.

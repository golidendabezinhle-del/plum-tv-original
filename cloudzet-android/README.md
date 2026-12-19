# PLUMTV Cloudzet Android

Standalone owner-only Android storage app. The active database is stored on a detected removable SD card in the app-specific external-files directory:
`Android/data/tv.plum.cloudzet/files/PLUMTV-Cloudzet/database/cloudzet-secure.sqlite`

The app deliberately refuses to initialize when no writable removable SD card is detected; it does not silently fall back to internal storage. Android may hide app-specific SD-card files from ordinary file browsers.

## Storage security

- SQLCipher encrypts the active SQLite database.
- A random database passphrase is wrapped using AES-GCM with an Android Keystore key.
- The owner password remains stored as a salted PBKDF2-HMAC-SHA256 hash.
- On first launch after the encrypted release, the app copies the legacy database into a separate encrypted database, verifies that it opens, and only then removes the old active plaintext database.
- App backup is disabled because the Android Keystore key is device-bound. Do not uninstall Cloudzet or clear its app data: doing so can remove the key needed to open the SD-card database.
- Backups made by earlier 1.0.0/1.1.0 builds may still be unencrypted. Do not share them. The new backup action copies the encrypted database, but restoring it on another device requires a separately designed key-transfer/recovery process.

## Current milestone

Includes local owner setup/sign-in, content/account/subscription record entry, record listing, audit events, and encrypted database backup on the SD card.

It does not yet expose a remote API or connect to PLUM TV production. No PLUM TV production data is read or modified. Remote access requires a separately designed secure connection and explicit integration tests. Do not store real customer credentials, payment-card data, or sensitive production records until the integration and recovery controls are complete.

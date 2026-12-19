# PLUMTV Cloudzet Android

Standalone owner-only Android storage app. It stores its SQLite database on a detected removable SD card in the app-specific external-files directory:
`Android/data/tv.plum.cloudzet/files/PLUMTV-Cloudzet/database/cloudzet.sqlite`

The app deliberately refuses to initialize when no writable removable SD card is detected; it does not silently fall back to internal storage. Android may hide app-specific SD-card files from ordinary file browsers. Uninstalling the app can remove its app-specific directory, so copy backups before uninstalling.

This first APK milestone includes local owner setup/sign-in, content/account/subscription record entry, record listing, audit events, and database backup on the SD card.

It does not yet expose a remote API or connect to PLUM TV production. No PLUM TV production data is read or modified. Remote access requires a separately designed secure connection and explicit integration tests.

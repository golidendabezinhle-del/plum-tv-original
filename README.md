# PLUM TV

PLUM TV is an independent streaming application. The active migration branch uses PLUM-owned authentication and Neon PostgreSQL.

- Web app: https://plum.aclclouds.online
- Primary source repository: https://github.com/golidendabezinhle-del/plum-tv-original
- Migration branch: `plum-neon-migration-2026-12-22`

## PLUM TV video uploads and playback

- **VCDN** receives videos selected from the phone Gallery or SD card through its official browser upload SDK. PLUM receives the generated VCDN video ID, creates the hosted-player URL automatically, and saves that URL in Neon.
- **Neon** stores catalogue details and VCDN playback/embed URLs; it does not store the large video files.
- **VCDN link finder/import** remains separate for importing existing public MP4, MKV, WebM, HLS and VCDN player links.
- Phone-file uploads do not run metadata searches. The filename becomes the initial title and can be edited in the PLUM admin catalogue.
- The Backblaze B2 Gallery uploader and its server endpoint have been removed from this upload flow. Cloudzet and Termux are not used.

### Render environment variables

- `VCDN_PUBLIC_TOKEN`: VCDN browser-upload public token/key with upload permission. It is returned only by an authenticated PLUM admin server function; do not hardcode it in the app.
- `VCDN_API_KEY` (or `VCDN_API_TOKEN`): server-side VCDN API key used by PLUM to resolve a VCDN video ID to its HLS playback URL. Keep this secret on the server.
- `VCDN_UPLOAD_BASE_URL`: optional upload API origin for the browser SDK. Defaults to `https://cdn.vcdn.me`; set only if VCDN provides a different upload-service origin for your project.

The official `@vcdn/browser` SDK handles chunked uploads from browser `File` objects and reports byte-level progress. PLUM stores the generated hosted-player URL after VCDN returns a video ID. Playback can use VCDN's embed player while transcoding is in progress, and the playback resolver can return the HLS URL once VCDN marks the video ready.

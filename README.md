# PLUM TV

PLUM TV is an independent streaming application. The active migration branch replaces the legacy backend with PLUM-owned authentication and Neon PostgreSQL.

- Web app: https://plum.aclclouds.online
- Primary source repository: https://github.com/golidendabezinhle-del/plum-tv-original
- Migration branch: `plum-neon-migration-2026-12-22`

The live deployment is kept separate from the migration branch until the Neon database is connected, the legacy catalogue is migrated and the production build is verified.

## PLUM TV video storage

- **Backblaze B2** stores all new videos selected from the phone Gallery. Uploads use authenticated multipart S3-compatible requests; large video files do not pass through the PLUM web server.
- **Neon** stores PLUM catalogue records and playback URLs only.
- **VCDN** remains available only as an external video link finder/import source. PLUM does not upload Gallery files to VCDN.
- The former Cloudzet/Termux and VCDN direct-file upload flows have been removed.

Configure these server-side environment variables before enabling Gallery uploads:

- `B2_BUCKET_NAME`: bucket name.
- `B2_S3_ENDPOINT`: bucket region endpoint, e.g. `https://s3.us-west-004.backblazeb2.com`.
- `B2_REGION`: bucket region, e.g. `us-west-004`.
- `B2_APPLICATION_KEY_ID` and `B2_APPLICATION_KEY`: application key restricted to this bucket, with list/read/write capabilities needed for multipart uploads.
- `B2_PUBLIC_BASE_URL`: public download base URL for the bucket, without a trailing slash (for example the bucket's public B2 URL or a custom CDN hostname).

Set the bucket to public-read if public playback is intended. Configure bucket CORS to allow the PLUM website origin and `PUT`, allow request headers required by S3, and expose the `ETag` response header. Keep the application key only in the hosting provider's server environment; never put it in browser code or GitHub.

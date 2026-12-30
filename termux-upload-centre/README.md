# PLUM phone Upload Centre

This folder contains the local Node.js storage server used by PLUM TV Android.

- Listens only on `127.0.0.1:4173`.
- Saves direct phone uploads to internal storage at `$HOME/storage/movies/PLUM-TV`.
- Saves SD-card uploads to `$HOME/storage/external-1/PLUM-TV` by default. Set `PLUM_SD_DIR` when Android exposes the card at a different mounted path.
- Accepts raw video bytes at `POST /api/upload` with headers `x-file-name`, `x-video-title`, `x-storage-target` and `x-content-kind`.
- Returns a local playback URL and supports HTTP byte ranges at `/media/:storage/:filename`, so seeking works in the PLUM player.
- Reports actual writable storage state at `GET /api/health`.
- Has no VCDN upload integration and does not scrape metadata. PLUM writes the catalogue record to Neon after the phone server confirms the file and playback URL.
- VCDN remains reserved for external hosted-link discovery/import.

The server uses only Node.js built-ins. The existing `public/` folder can remain alongside `server.js`.

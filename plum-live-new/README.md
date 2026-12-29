# PLUM TV Live — new standalone receiver

This folder is a clean, isolated rebuild. It does not reuse the old receiver, old stream key, old Railway service, or old deployment.

## Architecture

PRISM Live Studio → RTMP (MediaMTX) → RTSP processing (FFmpeg) → HLS (MediaMTX) → public PLUM TV player.

- RTMP ingest: TCP 1935, path `/live`
- HLS output: HTTP 8888, path `/processed/index.m3u8`
- MediaMTX control API: port 9997 (internal only; do not expose publicly)
- Public HLS playback is read-only. Publishing requires the private stream key.

## Start on a host that supports persistent TCP ports

1. Copy `.env.example` to `.env`.
2. Replace both values with long, unique random keys. Never publish `.env`.
3. Run `docker compose up -d`.
4. Confirm TCP 1935 and HTTP 8888 are reachable from outside the host.
5. Configure PRISM with the host's RTMP address and the private publishing credentials.
6. Confirm the HLS playlist plays before connecting it to the PLUM TV website or APK.

The exact public URLs cannot be supplied until a host and domain are provisioned. Do not put the MediaMTX API port on the public internet.

## Status

This is the new server source/configuration only. It is not deployed yet. It needs a host with persistent Docker containers and public TCP port 1935; Vercel static/serverless hosting is not an RTMP receiver.

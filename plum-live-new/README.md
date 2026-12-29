# PLUM TV Live — isolated rebuild

Fresh receiver configuration, separate from the previous live-stream project and its credentials.

## Flow
PRISM Live Studio → MediaMTX RTMP ingest (TCP 1935) → FFmpeg relay/transcode → MediaMTX HLS (HTTP 8888) → public PLUM TV player.

- PRISM publish path: `live`
- HLS playlist: `http://HOST:8888/processed/index.m3u8`
- MediaMTX API: port 9997, private only
- Public viewers have read-only access to the processed HLS path.

## Deploy
Requires an always-on Linux VM with Docker + Compose, public IPv4, and inbound TCP 1935 and 8888. Never expose 8554 or 9997.

1. Copy `.env.example` to `.env`.
2. Replace both example values with long unique secrets.
3. Run `docker compose up -d`.
4. Check logs with `docker compose logs -f`.
5. Configure PRISM to publish to `rtmp://HOST:1935/live`, username `plum`, password the private `PLUM_STREAM_KEY`. If PRISM only accepts a URL, append `?user=plum&pass=YOUR_KEY`.
6. Verify `http://HOST:8888/processed/index.m3u8` returns an HLS playlist while live.

The public address only exists after a VM is created. The API must remain private.

## Current status
Source/configuration is prepared; no VM is provisioned and no public stream URL is live. Oracle Cloud Always Free is the selected no-monthly-cost candidate, subject to account verification and VM capacity. Create only Always Free resources; do not upgrade or enable paid resources.

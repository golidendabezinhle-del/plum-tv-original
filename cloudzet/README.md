# PLUMTV Cloudzet

This directory is an isolated Cloudzet application workspace inside the PLUM TV repository. Deploy it as a separate Vercel project with **Root Directory** set to `cloudzet`. Do not attach the production PLUM TV domain.

## Current preview scope

- Private black-and-white management dashboard shell.
- Readiness endpoint at `/api/health`.
- Explicit disconnected states; no fabricated counts or records.
- No changes to PLUM TV production data, auth, payments, or content.

## Required before real data access

1. Configure owner-only authentication and a single-owner allowlist.
2. Provision a persistent encrypted data store for account/subscription metadata and audit records.
3. Implement a signed, outbound-only Android storage bridge. Never expose an unauthenticated file server or store passwords in plaintext.
4. Connect PLUM TV using a least-privilege service integration after backups and read-only verification.
5. Test using a Vercel preview URL before any production domain is attached.

## SD-card availability

The phone must be online and the Cloudzet storage agent running for the SD card to be reachable. Vercel cannot mount an Android SD card directly. If the phone is off or disconnected, the SD-card files are unavailable worldwide.

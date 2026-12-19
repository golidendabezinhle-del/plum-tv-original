# PLUMTV Cloudzet

Separate Cloudzet workspace. Deploy only from this branch with Vercel root directory `cloudzet`. Do not attach the PLUM TV production domain.

## Dashboard and authentication

- The black/white dashboard is a private owner control centre.
- Owner authentication is performed by the separate phone-hosted Cloudzet SQLite API; the Vercel page does not store the phone database or owner password.
- The dashboard reads `CLOUDZET_API_URL` through `/api/config`. Set this encrypted Vercel environment variable only after the phone API has a verified public HTTPS address and the API's `DASHBOARD_ORIGIN` matches the exact Vercel dashboard origin.
- Until `CLOUDZET_API_URL` is configured, sign-in remains unavailable and the dashboard must not pretend the database is connected.
- Browser requests use credentialed CORS to the phone API. The phone API owns the secure session cookie and checks the exact dashboard origin.

## Dashboard status

The overview reads content, account and subscription totals from the phone API. A missing or unreachable phone connection is displayed as offline. The dashboard does not fabricate counts.

## Infrastructure and safety

- The phone-hosted SQLite API is in `cloudzet-server/`; it uses Node's built-in SQLite module and stores its database at the configured path.
- The phone must be powered on, online, and running the API for remote access.
- Mobile carrier NAT may prevent direct inbound connections. No Cloudflare, third-party tunnel, Railway, or Supabase dependency is assumed. Prove a secure HTTPS network route before setting `CLOUDZET_API_URL`.
- No PLUM TV production records are connected or modified. Begin with read-only integration only after backup and schema review.

# PLUMTV Cloudzet

Separate Cloudzet workspace. Deploy only from this branch with Vercel root directory `cloudzet`. Do not attach the PLUM TV production domain.

## Owner access
- The dashboard is hidden until the server validates the owner session.
- Configure `OWNER_EMAIL`, `OWNER_PASSWORD_HASH`, `OWNER_PASSWORD_SALT`, and `SESSION_SECRET` as encrypted Vercel environment variables.
- Password hashing uses PBKDF2-HMAC-SHA256 (310,000 iterations); session cookies are HttpOnly, Secure, SameSite=Strict, and expire after six hours.
- Never put raw passwords or session secrets in source control or browser code.
- Rotate `SESSION_SECRET` to invalidate all existing sessions.
- The current stateless session implementation does not provide a persistent login-attempt counter or immediate per-session revocation; add a private database-backed session store and rate limiter before opening this to wider use. The login endpoint also checks the browser Origin when supplied.

## Current scope
- Owner-gated dashboard shell and login/logout endpoints.
- No connected PLUM TV records or storage yet.
- No password, payment-card data, or real account records are stored in this app at this stage.

## Next infrastructure
1. Provision a dedicated Cloudzet database (do not reuse existing PLUM TV or legacy Cloud Plus projects).
2. Add persistent audit logs, rate limiting, and revocable sessions.
3. Build the signed outbound Android SD-card bridge. Phone must be powered on, online and bridge agent running for SD files to be reachable.
4. Connect PLUM TV with read-only permissions after backup and schema review.

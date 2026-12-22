import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getCookie, getRequestHeader, setCookie, deleteCookie, setResponseHeader } from "@tanstack/react-start/server";
import { getDb } from "@/lib/db.server";

const scrypt = promisify(scryptCallback);
const SESSION_COOKIE = "plum_session";
const GOOGLE_STATE_COOKIE = "plum_google_state";
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const ADMIN_EMAIL = "sibandanondumiso10@gmail.com";

function digest(value: string) { return createHash("sha256").update(value).digest(); }
function token() { return randomBytes(32).toString("hex"); }
async function passwordHash(password: string) {
  if (password.length < 10 || Buffer.byteLength(password, "utf8") > 1024) throw new Error("Use a password of at least 10 characters.");
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64) as Buffer;
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}
async function verifyPassword(password: string, stored: string | null) {
  if (!stored) return false;
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
async function sendMail(to: string, subject: string, html: string) {
  const key = process.env["RESEND_API_KEY"];
  const from = process.env["PLUM_EMAIL_FROM"];
  if (!key || !from) throw new Error("PLUM email delivery is not configured yet.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("PLUM could not send the email. Please try again later.");
}
function baseUrl() {
  const value = process.env["PLUM_APP_URL"];
  if (!value) throw new Error("PLUM_APP_URL is not configured.");
  const url = new URL(value);
  if (url.protocol !== "https:") throw new Error("PLUM_APP_URL must use HTTPS.");
  return url.origin;
}
function secureCookieOptions() {
  return { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", maxAge: SESSION_SECONDS };
}

export async function registerPlumAccount(input: { email: string; password: string; displayName?: string | undefined }) {
  setResponseHeader("Cache-Control", "no-store");
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error("Enter a valid email address.");
  const hash = await passwordHash(input.password);
  const verifyToken = token();
  const sql = getDb();
  const rows = await sql`
    insert into public.plum_users (email, password_hash, display_name)
    values (${email}, ${hash}, ${(input.displayName ?? "").trim().slice(0, 80)})
    on conflict (email_normalized) do nothing
    returning id
  `;
  if (!rows[0]) throw new Error("An account with that email already exists.");
  const userId = rows[0]["id"] as string;
  await sql`insert into public.plum_email_verification_tokens (user_id, token_hash, expires_at)
    values (${userId}, ${digest(verifyToken)}, now() + interval '30 minutes')`;
  const link = new URL("/verify-email", baseUrl());
  link.searchParams.set("token", verifyToken);
  try {
    await sendMail(email, "Verify your PLUM TV account", `<p>Welcome to PLUM TV.</p><p><a href="${link.href}">Verify your email address</a></p><p>This link expires in 30 minutes.</p>`);
  } catch (error) {
    await sql`delete from public.plum_users where id = ${userId}::uuid`;
    throw error;
  }
  return { verificationSent: true };
}

export async function verifyPlumEmail(rawToken: string) {
  setResponseHeader("Cache-Control", "no-store");
  if (!/^[a-f0-9]{64}$/.test(rawToken)) throw new Error("This verification link is invalid or expired.");
  const sql = getDb();
  const rows = await sql`
    update public.plum_email_verification_tokens
    set consumed_at = now()
    where token_hash = ${digest(rawToken)} and consumed_at is null and expires_at > now()
    returning user_id
  `;
  if (!rows[0]) throw new Error("This verification link is invalid or expired.");
  const userId = rows[0]["user_id"] as string;
  await sql`update public.plum_users set email_verified_at = coalesce(email_verified_at, now()), updated_at = now() where id = ${userId}::uuid`;
  await sql`insert into public.plum_user_roles (user_id, role)
    select id, 'admin' from public.plum_users
    where id = ${userId}::uuid and email_normalized = ${ADMIN_EMAIL} and email_verified_at is not null
    on conflict do nothing`;
  return { verified: true };
}

export async function signInPlumAccount(input: { email: string; password: string }) {
  setResponseHeader("Cache-Control", "no-store");
  const email = input.email.trim().toLowerCase();
  const sql = getDb();
  const rows = await sql`select id, password_hash, email_verified_at, disabled_at from public.plum_users where email_normalized = ${email} limit 1`;
  const user = rows[0];
  const valid = await verifyPassword(input.password, (user?["password_hash"] as string | null) ?? null);
  if (!user || !valid || user["disabled_at"]) throw new Error("Email or password is incorrect.");
  if (!user["email_verified_at"]) throw new Error("Please verify your email before signing in.");
  const sessionToken = token();
  await sql`insert into public.plum_sessions (user_id, token_hash, expires_at, user_agent)
    values (${user["id"]}::uuid, ${digest(sessionToken)}, now() + interval '30 days', ${(getRequestHeader("user-agent") ?? "").slice(0, 500)})`;
  setCookie(SESSION_COOKIE, sessionToken, secureCookieOptions());
  return { signedIn: true };
}

export async function getPlumSession() {
  setResponseHeader("Cache-Control", "no-store");
  const raw = getCookie(SESSION_COOKIE);
  if (!raw || !/^[a-f0-9]{64}$/.test(raw)) return null;
  const sql = getDb();
  const rows = await sql`
    select u["id"], u.email, u.display_name, u["email_verified_at"],
      exists(select 1 from public.plum_user_roles r where r["user_id"] = u["id"] and r.role = 'admin') as is_admin
    from public.plum_sessions s join public.plum_users u on u["id"] = s["user_id"]
    where s.token_hash = ${digest(raw)} and s.revoked_at is null and s.expires_at > now() and u["disabled_at"] is null
    limit 1
  `;
  if (!rows[0]) { deleteCookie(SESSION_COOKIE, { path: "/", secure: true, sameSite: "lax" }); return null; }
  await sql`update public.plum_sessions set last_seen_at = now() where token_hash = ${digest(raw)}`;
  return rows[0];
}

export async function signOutPlumAccount() {
  const raw = getCookie(SESSION_COOKIE);
  if (raw && /^[a-f0-9]{64}$/.test(raw)) {
    await getDb()`update public.plum_sessions set revoked_at = now() where token_hash = ${digest(raw)} and revoked_at is null`;
  }
  deleteCookie(SESSION_COOKIE, { path: "/", secure: true, sameSite: "lax" });
  setResponseHeader("Cache-Control", "no-store");
  return { signedOut: true };
}


export async function startGooglePlumOAuth() {
  const clientId = process.env["GOOGLE_CLIENT_ID"];
  if (!clientId) throw new Error("Google sign-in is not configured for PLUM TV yet.");
  const state = token();
  setCookie(GOOGLE_STATE_COOKIE, state, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600 });
  const callback = new URL("/auth/google/callback", baseUrl()).href;
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", callback);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return { url: url.href };
}

export async function finishGooglePlumOAuth(input: { code: string; state: string }) {
  setResponseHeader("Cache-Control", "no-store");
  const expectedState = getCookie(GOOGLE_STATE_COOKIE);
  deleteCookie(GOOGLE_STATE_COOKIE, { path: "/", secure: true, sameSite: "lax" });
  if (!expectedState || !input.state || input.state !== expectedState) throw new Error("Google sign-in state check failed. Please try again.");
  const clientId = process.env["GOOGLE_CLIENT_ID"];
  const clientSecret = process.env["GOOGLE_CLIENT_SECRET"];
  if (!clientId || !clientSecret) throw new Error("Google sign-in is not configured for PLUM TV yet.");
  const callback = new URL("/auth/google/callback", baseUrl()).href;
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code: input.code, client_id: clientId, client_secret: clientSecret, redirect_uri: callback, grant_type: "authorization_code" }),
    signal: AbortSignal.timeout(15000),
  });
  if (!tokenResponse.ok) throw new Error("Google could not complete sign-in. Please try again.");
  const tokenPayload = await tokenResponse.json() as { access_token?: string; token_type?: string };
  if (!tokenPayload.access_token || tokenPayload.token_type?.toLowerCase() !== "bearer") throw new Error("Google returned an invalid sign-in response.");
  const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenPayload.access_token}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!profileResponse.ok) throw new Error("PLUM could not verify your Google account.");
  const profile = await profileResponse.json() as { sub?: string; email?: string; email_verified?: boolean; name?: string };
  if (!profile.sub || !profile.email || profile.email_verified !== true) throw new Error("Use a Google account with a verified email address.");
  const email = profile.email.trim().toLowerCase();
  const sql = getDb();
  const rows = await sql`
    insert into public.plum_users (email, display_name, email_verified_at)
    values (${email}, ${(profile.name ?? "").slice(0, 80)}, now())
    on conflict (email_normalized) do update set
      email_verified_at = coalesce(public.plum_users["email_verified_at"], now()),
      display_name = case when public.plum_users.display_name = '' then excluded.display_name else public.plum_users.display_name end,
      updated_at = now()
    where public.plum_users["disabled_at"] is null
    returning id
  `;
  if (!rows[0]) throw new Error("This PLUM TV account is disabled.");
  const userId = rows[0]["id"] as string;
  if (email === ADMIN_EMAIL) {
    await sql`insert into public.plum_user_roles (user_id, role) values (${userId}::uuid, 'admin') on conflict do nothing`;
  }
  const sessionToken = token();
  await sql`insert into public.plum_sessions (user_id, token_hash, expires_at, user_agent)
    values (${userId}::uuid, ${digest(sessionToken)}, now() + interval '30 days', ${(getRequestHeader("user-agent") ?? "").slice(0, 500)})`;
  setCookie(SESSION_COOKIE, sessionToken, secureCookieOptions());
  return { signedIn: true };
}

export async function requestPlumPasswordReset(emailInput: string) {
  setResponseHeader("Cache-Control", "no-store");
  const email = emailInput.trim().toLowerCase();
  const sql = getDb();
  const rows = await sql`select id from public.plum_users where email_normalized = ${email} and email_verified_at is not null and disabled_at is null limit 1`;
  if (!rows[0]) return { accepted: true };
  const raw = token();
  await sql`insert into public.plum_password_reset_tokens (user_id, token_hash, expires_at)
    values (${rows[0]["id"]}::uuid, ${digest(raw)}, now() + interval '30 minutes')`;
  const link = new URL("/reset-password", baseUrl());
  link.searchParams.set("token", raw);
  await sendMail(email, "Reset your PLUM TV password", `<p><a href="${link.href}">Choose a new PLUM TV password</a></p><p>This link expires in 30 minutes.</p>`);
  return { accepted: true };
}

export async function resetPlumPassword(input: { token: string; password: string }) {
  setResponseHeader("Cache-Control", "no-store");
  if (!/^[a-f0-9]{64}$/.test(input.token)) throw new Error("This reset link is invalid or expired.");
  const hash = await passwordHash(input.password);
  const sql = getDb();
  const rows = await sql`update public.plum_password_reset_tokens set consumed_at = now()
    where token_hash = ${digest(input.token)} and consumed_at is null and expires_at > now()
    returning user_id`;
  if (!rows[0]) throw new Error("This reset link is invalid or expired.");
  await sql`update public.plum_users set password_hash = ${hash}, updated_at = now() where id = ${rows[0]["user_id"]}::uuid`;
  await sql`update public.plum_sessions set revoked_at = now() where user_id = ${rows[0]["user_id"]}::uuid and revoked_at is null`;
  return { passwordChanged: true };
}

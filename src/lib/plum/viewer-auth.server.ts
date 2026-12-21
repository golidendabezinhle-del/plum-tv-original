import { deleteCookie, getCookie, setCookie, setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { viewerIdentity } from "./viewer-auth";

const COOKIE = "plum-viewer-session";
const CLOUDZET_COOKIE = "plum_viewer_session";
const BASE = (process.env["CLOUDZET_BASE_URL"] || "https://plum-tv-cloudzet-2-0.vercel.app").replace(/\/+$/, "");
const MAX_AGE = 60 * 60 * 24 * 30;

const replySchema = z.object({
  error: z.string().optional(),
  viewer: z.object({ phone: z.string() }).optional(),
});

function getIssuedToken(response: Response): string | null {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  const lines = headers.getSetCookie?.() ?? [response.headers.get("set-cookie") ?? ""];
  for (const line of lines) {
    const match = line.match(/(?:^|[,;]\s*)plum_viewer_session=([^;,\s]+)/);
    if (match?.[1]) return match[1];
  }
  return null;
}

export async function authenticateViewer(input: { phone: string; secret: string; signup: boolean }) {
  setResponseHeader("Cache-Control", "no-store");
  const upstream = await fetch(`${BASE}/api/viewers/sign-in`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: JSON.stringify({ phone: input.phone, pin: input.secret, signup: input.signup }),
    cache: "no-store",
  });
  const parsed = replySchema.safeParse(await upstream.json().catch(() => ({})));
  if (!upstream.ok || !parsed.success || parsed.data.error || !parsed.data.viewer) {
    throw new Error(parsed.success ? parsed.data.error ?? "Unable to sign in." : "Cloudzet returned an invalid sign-in response.");
  }
  const token = getIssuedToken(upstream);
  if (!token) throw new Error("Cloudzet did not issue a secure viewer session.");
  setCookie(COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: MAX_AGE });
  return { phone: parsed.data.viewer.phone };
}

export async function readViewer(logout = false) {
  setResponseHeader("Cache-Control", "no-store");
  const token = getCookie(COOKIE);
  if (!token) return null;
  const headers = { Cookie: `plum_viewer_session=${token}`, "Cache-Control": "no-store" };

  if (logout) {
    const upstream = await fetch(`${BASE}/api/viewers/sign-out`, { method: "POST", headers, cache: "no-store" });
    if (!upstream.ok) throw new Error("Unable to sign out. Please try again.");
    deleteCookie(COOKIE, { path: "/", secure: true, sameSite: "lax" });
    return null;
  }

  const upstream = await fetch(`${BASE}/api/viewers/sign-in`, { method: "GET", headers, cache: "no-store" });
  if (!upstream.ok) throw new Error("Unable to check your saved sign-in. Please try again.");
  const data = await upstream.json().catch(() => null) as { authenticated?: boolean; viewer?: { phone?: string } | null } | null;
  if (!data?.authenticated || !data.viewer?.phone) {
    deleteCookie(COOKIE, { path: "/", secure: true, sameSite: "lax" });
    return null;
  }
  return viewerIdentity.parse({ phone: data.viewer.phone });
}

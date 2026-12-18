import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { deleteCookie, getCookie, setCookie, setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { viewerIdentity } from "./viewer-auth";

const COOKIE = "plum-viewer-session";
function client() {
  const url = process.env["SUPABASE_URL"]!;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers });
    } },
  });
}
export async function authenticateViewer(input: {phone: string; secret: string; signup: boolean}) {
  setResponseHeader("Cache-Control", "no-store");
  const { data, error } = await client().rpc("viewer_authenticate", { _phone: input.phone, _secret: input.secret, _signup: input.signup });
  if (error) throw new Error("Sign-in is unavailable. Please try again.");
  const result = z.object({ error: z.string().optional(), token: z.string().regex(/^[a-f0-9]{64}$/).optional(), phone: z.string().optional() }).parse(data);
  if (result.error || !result.token || !result.phone) throw new Error(result.error ?? "Unable to sign in.");
  setCookie(COOKIE, result.token, { httpOnly: true, secure: true, sameSite: "none", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return { phone: result.phone };
}
export async function readViewer(logout = false) {
  setResponseHeader("Cache-Control", "no-store");
  const token = getCookie(COOKIE);
  if (!token) return null;
  const { data, error } = await client().rpc("viewer_session", { _token: token, _logout: logout });
  if (error) throw new Error("Unable to check your saved sign-in. Please try again.");
  if (logout || !data) deleteCookie(COOKIE, { path: "/", secure: true, sameSite: "none" });
  return viewerIdentity.parse(data);
}
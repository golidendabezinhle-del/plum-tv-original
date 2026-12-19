import { z } from "zod";

export function normalizeViewerPhone(value: string): string {
  let phone = value.trim().replace(/[\s()-]/g, "");
  if (/^0\d{9}$/.test(phone)) phone = `+27${phone.slice(1)}`;
  if (/^27\d{9}$/.test(phone)) phone = `+${phone}`;
  return phone;
}

export const viewerCredentials = z.object({
  phone: z.string().max(40).transform(normalizeViewerPhone).pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, "Enter a complete mobile number, including country code.")),
  secret: z.string().refine(s => /^\d{4,6}$/.test(s) || (s.length >= 8 && !/^\d+$/.test(s)), "Use a 4–6 digit PIN or a password of at least 8 characters.").refine(s => new TextEncoder().encode(s).length <= 72, "Your secret is too long."),
  signup: z.boolean(),
});
export const viewerIdentity = z.object({ phone: z.string() }).nullable();
export const VIEWER_SESSION_KEY = ["viewer-session"] as const;
export const VIEWER_HELP_URL = "https://wa.me/27683177578?text=" + encodeURIComponent("Hi PLUM TV, I need help signing in to my phone account. Please help me recover access.");
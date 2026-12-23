import { z } from "zod";

export function normalizeViewerPhone(value: string): string {
  let phone = value.trim().replace(/[\\s()-]/g, "");
  if (/^0\\d{9}$/.test(phone)) phone = `+27${phone.slice(1)}`;
  if (/^27\\d{9}$/.test(phone)) phone = `+${phone}`;
  return phone;
}

export const viewerCredentials = z.object({
  phone: z.string().max(40).transform(normalizeViewerPhone).pipe(z.string().regex(/^\\+[1-9]\\d{7,14}$/, "Enter a complete mobile number, including country code.")),
  pin: z.string().regex(/^\\d{6}$/, "Your PIN must be exactly 6 digits."),
  signup: z.boolean(),
});
export const viewerIdentity = z.object({ phone: z.string() }).nullable();
export const VIEWER_SESSION_KEY = ["viewer-session"] as const;
export const VIEWER_HELP_URL = "https://wa.me/27683177578?text=" + encodeURIComponent("Hi PLUM TV, I need help signing in to my phone account. Please help me recover access.");

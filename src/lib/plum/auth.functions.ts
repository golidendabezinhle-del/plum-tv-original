import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const registerInput = z.object({ email: z.string().email().max(254), password: z.string().min(10).max(1024), displayName: z.string().max(80).optional() });
const loginInput = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(1024) });

export const registerPlum = createServerFn({ method: "POST" }).inputValidator((v: unknown) => registerInput.parse(v)).handler(async ({ data }) => {
  const auth = await import("./auth.server");
  return auth.registerPlumAccount(data);
});
export const verifyPlum = createServerFn({ method: "POST" }).inputValidator((v: unknown) => z.object({ token: z.string() }).parse(v)).handler(async ({ data }) => {
  const auth = await import("./auth.server");
  return auth.verifyPlumEmail(data.token);
});
export const loginPlum = createServerFn({ method: "POST" }).inputValidator((v: unknown) => loginInput.parse(v)).handler(async ({ data }) => {
  const auth = await import("./auth.server");
  return auth.signInPlumAccount(data);
});
export const currentPlumSession = createServerFn({ method: "GET" }).handler(async () => {
  const auth = await import("./auth.server");
  return auth.getPlumSession();
});
export const logoutPlum = createServerFn({ method: "POST" }).handler(async () => {
  const auth = await import("./auth.server");
  return auth.signOutPlumAccount();
});
export const requestPlumReset = createServerFn({ method: "POST" }).inputValidator((v: unknown) => z.object({ email: z.string().email().max(254) }).parse(v)).handler(async ({ data }) => {
  const auth = await import("./auth.server");
  return auth.requestPlumPasswordReset(data.email);
});
export const resetPlum = createServerFn({ method: "POST" }).inputValidator((v: unknown) => z.object({ token: z.string(), password: z.string().min(10).max(1024) }).parse(v)).handler(async ({ data }) => {
  const auth = await import("./auth.server");
  return auth.resetPlumPassword(data);
});

export const startGooglePlum = createServerFn({ method: "POST" }).handler(async () => {
  const auth = await import("./auth.server");
  return auth.startGooglePlumOAuth();
});
export const finishGooglePlum = createServerFn({ method: "POST" }).inputValidator((v: unknown) => z.object({ code: z.string().min(1), state: z.string().min(1) }).parse(v)).handler(async ({ data }) => {
  const auth = await import("./auth.server");
  return auth.finishGooglePlumOAuth(data);
});

import { createMiddleware } from "@tanstack/react-start";
import { getPlumSession } from "@/lib/plum/auth.server";

export const requirePlumAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const session = await getPlumSession();
  if (!session) throw new Error("Sign in to continue.");
  return next({ context: { plumUser: session } });
});

export const requirePlumAdmin = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const session = await getPlumSession();
  if (!session || session["is_admin"] !== true) throw new Error("Administrator access is required.");
  return next({ context: { plumUser: session } });
});

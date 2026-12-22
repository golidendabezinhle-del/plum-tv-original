import { createFileRoute, redirect } from "@tanstack/react-router";
import { finishGooglePlum } from "@/lib/plum/auth.functions";

export const Route = createFileRoute("/auth/google/callback")({
  validateSearch: (search: Record<string, unknown>) => ({
    code: typeof search["code"] === "string" ? search["code"] : "",
    state: typeof search["state"] === "string" ? search["state"] : "",
    error: typeof search["error"] === "string" ? search["error"] : "",
  }),
  loader: async ({ location }) => {
    const search = new URLSearchParams(location.search);
    const error = search.get("error");
    if (error) throw new Error("Google sign-in was cancelled or denied.");
    const code = search.get("code") ?? "";
    const state = search.get("state") ?? "";
    await finishGooglePlum({ data: { code, state } });
    throw redirect({ to: "/" });
  },
  component: () => <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">Finishing your PLUM TV sign-in…</div>,
});

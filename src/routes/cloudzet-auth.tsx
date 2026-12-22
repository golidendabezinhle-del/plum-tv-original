import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/cloudzet-auth")({
  validateSearch: (search: Record<string, unknown>) => ({
    state: typeof search.state === "string" ? search.state : "",
  }),
  component: CloudzetAuthHandoff,
});

function CloudzetAuthHandoff() {
  const { state } = Route.useSearch();
  const [message, setMessage] = useState("Checking your PLUM TV sign-in…");
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const run = async () => {
      if (!/^[a-f0-9]{64}$/i.test(state)) {
        throw new Error("This Cloudzet sign-in link is invalid. Start again in the Cloudzet app.");
      }

      const { data, error } = await supabase.auth.getSession();
      if (error) throw new Error("Could not restore your PLUM TV sign-in. Please sign in again.");
      if (!data.session?.access_token) {
        const redirect = `/cloudzet-auth?state=${encodeURIComponent(state)}`;
        window.location.replace(`/auth?redirect=${encodeURIComponent(redirect)}`);
        return;
      }

      setMessage("Verifying your account with Cloudzet…");
      const cloudzetApiBase = (import.meta.env.VITE_CLOUDZET_API_URL || "https://plum-tv-cloudzet-2-0.vercel.app").replace(/\\/+$/, "");
      const response = await fetch(
        `${cloudzetApiBase}/api/auth/plum/complete`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state, accessToken: data.session.access_token }),
          cache: "no-store",
        },
      );
      const result = await response.json();
      if (!response.ok || !result?.ok || typeof result.code !== "string") {
        throw new Error(typeof result?.error === "string" ? result.error : "Cloudzet could not verify your account.");
      }

      setMessage("Sign-in complete. Returning to Cloudzet…");
      const callback = new URL("tv.plum.cloudzet20://auth/callback");
      callback.searchParams.set("code", result.code);
      callback.searchParams.set("state", state);
      window.location.assign(callback.toString());
    };

    void run().catch((error: unknown) => {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Cloudzet sign-in could not be completed.");
    });
  }, [state]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 text-foreground">
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-7 text-center shadow-xl">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-border text-2xl font-black">P</div>
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">PLUM TV</p>
        <h1 className="mt-2 text-2xl font-bold">Cloudzet 2.0 sign-in</h1>
        <p className="mt-4 text-sm text-muted-foreground" role="status">{message}</p>
        {failed ? (
          <a
            className="mt-6 inline-flex rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground"
            href={`/auth?redirect=${encodeURIComponent(`/cloudzet-auth?state=${state}`)}`}
          >
            Return to PLUM TV sign-in
          </a>
        ) : (
          <p className="mt-6 text-xs text-muted-foreground">Keep this page open. Your password and PLUM TV session are never sent to Cloudzet storage.</p>
        )}
      </section>
    </main>
  );
}

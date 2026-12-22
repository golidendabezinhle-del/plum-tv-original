import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { verifyPlum } from "@/lib/plum/auth.functions";
import { Logo } from "@/components/plum/Logo";

export const Route = createFileRoute("/verify-email")({
  validateSearch: (search: Record<string, unknown>) => ({ token: typeof search["token"] === "string" ? search["token"] : "" }),
  component: VerifyEmailPage,
});

function VerifyEmailPage() {
  const { token } = Route.useSearch();
  const [status, setStatus] = useState<"checking" | "success" | "error">("checking");
  const [message, setMessage] = useState("Verifying your email address…");
  useEffect(() => {
    let active = true;
    void verifyPlum({ data: { token } }).then(() => {
      if (active) { setStatus("success"); setMessage("Your email is verified. You can now sign in to PLUM TV."); }
    }).catch((error: unknown) => {
      if (active) { setStatus("error"); setMessage(error instanceof Error ? error.message : "This verification link is invalid or expired."); }
    });
    return () => { active = false; };
  }, [token]);
  return <main className="flex min-h-screen items-center justify-center bg-background px-4"><section className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center"><div className="mb-6 flex justify-center"><Logo /></div><h1 className="font-display text-2xl">{status === "checking" ? "Checking your email" : status === "success" ? "Email verified" : "Verification failed"}</h1><p className="mt-3 text-sm text-muted-foreground">{message}</p>{status !== "checking" && <Link to="/join" search={{ref:undefined}} search={{ref:undefined}} search={{ref:undefined}} className="mt-6 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Continue to PLUM TV</Link>}</section></main>;
}

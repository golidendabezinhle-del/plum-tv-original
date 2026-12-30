import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { requestPlumReset } from "@/lib/plum/auth.functions";
import { Logo } from "@/components/plum/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/forgot-password")({ component: ForgotPasswordPage });

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await requestPlumReset({ data: { email } });
      setSent(true);
      toast.success("If that verified account exists, a reset link has been sent.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not request a reset link.");
    } finally { setBusy(false); }
  };
  return <main className="flex min-h-screen items-center justify-center bg-background px-4"><section className="w-full max-w-md rounded-2xl border border-border bg-card p-8"><div className="mb-6 flex justify-center"><Logo /></div><h1 className="text-center font-display text-2xl">Forgot password?</h1>{sent ? <p className="mt-4 text-center text-sm text-muted-foreground">If the email belongs to a verified PLUM TV account, you will receive a password reset link.</p> : <form onSubmit={submit} className="mt-6 space-y-4"><div className="space-y-2"><Label htmlFor="reset-email">Email address</Label><Input id="reset-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></div><Button type="submit" className="w-full" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</Button></form>}<div className="mt-6 text-center"><Link to="/join" search={{ref:undefined}} className="text-sm text-primary underline">Back to sign in</Link></div></section></main>;
}

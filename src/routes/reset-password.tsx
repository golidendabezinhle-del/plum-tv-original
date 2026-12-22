import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { resetPlum } from "@/lib/plum/auth.functions";
import { Logo } from "@/components/plum/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>) => ({ token: typeof search["token"] === "string" ? search["token"] : "" }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { token } = Route.useSearch();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await resetPlum({ data: { token, password } });
      setDone(true);
      toast.success("Your PLUM TV password has been changed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not reset your password.");
    } finally { setBusy(false); }
  };
  return <main className="flex min-h-screen items-center justify-center bg-background px-4"><section className="w-full max-w-md rounded-2xl border border-border bg-card p-8"><div className="mb-6 flex justify-center"><Logo /></div><h1 className="font-display text-center text-2xl">Reset your password</h1>{done ? <div className="pt-5 text-center"><p className="text-sm text-muted-foreground">Your password has been updated. Sign in again using your new password.</p><Link to="/join" search={{ref:undefined}} search={{ref:undefined}} search={{ref:undefined}} className="mt-6 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Go to sign in</Link></div> : <form onSubmit={submit} className="mt-6 space-y-4"><div className="space-y-2"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={10} required value={password} onChange={(event) => setPassword(event.target.value)} /></div><Button type="submit" className="w-full" disabled={busy || token.length !== 64}>{busy ? "Updating…" : "Set new password"}</Button>{!token && <p className="text-sm text-destructive">This reset link is invalid or missing.</p>}</form>}</section></main>;
}

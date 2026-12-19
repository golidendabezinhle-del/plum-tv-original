import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ShieldCheck, Sparkles, CheckCircle2, Loader2, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/plum/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeSignInPath } from "@/lib/plum/auth-redirect";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) => ({
    redirect: typeof s["redirect"] === "string" ? s["redirect"] : undefined,
    reset: s["reset"] === "1" || s["reset"] === true,
  }),
  head: () => ({
    meta: [
      { title: "PLUM TV — Admin sign in" },
      { name: "description", content: "Secure administrator access to PLUM TV." },
      { property: "og:title", content: "PLUM TV Admin" },
      { property: "og:description", content: "Private administrator access." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { redirect, reset } = Route.useSearch();
  const navigate = useNavigate();
  const [email] = useState("sibandanondumiso10@gmail.com");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [passwordUpdated, setPasswordUpdated] = useState(false);
  const [resetMode, setResetMode] = useState(reset);
  const [checkingSession, setCheckingSession] = useState(true);
  const setup = false;

  useEffect(() => {
    let active = true;
    const restore = async () => {
      const { data } = await supabase.auth.getUser();
      if (!active) return;
      if (data.user && !resetMode && !reset) {
        void navigate({ href: safeSignInPath(redirect), replace: true });
        return;
      }
      setCheckingSession(false);
    };
    void restore().catch(() => { if (active) setCheckingSession(false); });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        setResetMode(true);
        setCheckingSession(false);
      }
      if (event === "SIGNED_IN" && session && !resetMode && !reset) {
        window.setTimeout(() => { if (active) void restore(); }, 0);
      }
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [navigate, redirect, reset, resetMode]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (resetMode) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        await supabase.auth.signOut();
        setPassword("");
        setResetMode(false);
        setPasswordUpdated(true);
        setSent(false);
        toast.success("Admin password updated. Sign in with your new password.");
      } else if (sent) {
        setSent(false);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ href: safeSignInPath(redirect) });
      }
    } catch (err) {
      toast.error((err as Error).message || "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  const sendRecovery = async () => {
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth?reset=1`,
      });
      if (error) throw error;
      setSent(true);
      toast.success("Password recovery email requested. Check your inbox.");
    } catch (err) {
      toast.error((err as Error).message || "Could not send recovery email");
    } finally {
      setBusy(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 bg-background px-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Restoring your saved admin session…
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center"><Logo className="justify-center" /></div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-xl">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Sparkles className="h-4 w-4" /><span>Viewer Subscription: 100% Free Pass</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            PLUM TV offers unlimited free streaming for all viewers with no subscription fees or mandatory sign-up.
          </p>
          <div className="mt-2.5 flex items-center gap-2 text-[11px] text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" /><span>Free Unlimited Streaming Active</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-card p-6 shadow-2xl backdrop-blur-2xl">
          {passwordUpdated ? (
            <div className="space-y-3 py-4 text-center">
              <p className="font-display text-2xl">Password updated</p>
              <p className="text-sm text-muted-foreground">Your admin password has been updated. You can now sign in with your new password.</p>
              <Button className="w-full rounded-full" onClick={() => setPasswordUpdated(false)}>Continue to sign in</Button>
            </div>
          ) : sent ? (
            <div className="space-y-3 py-4 text-center">
              <p className="font-display text-2xl">{resetMode ? "Password updated" : "Check your email"}</p>
              <p className="text-sm text-muted-foreground">
                {resetMode
                  ? "Your admin password has been updated. You can now sign in."
                  : "If the account is eligible, Supabase will send a secure recovery link to the registered admin email."}
              </p>
              {!resetMode && (
                <Button className="w-full rounded-full" onClick={() => setSent(false)}>Back to sign in</Button>
              )}
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div className="flex items-center gap-2 border-b border-border/40 pb-3">
                {resetMode ? <KeyRound className="h-5 w-5 text-primary" /> : <ShieldCheck className="h-5 w-5 text-primary" />}
                <div>
                  <h1 className="text-lg font-bold">{resetMode ? "Set New Admin Password" : "Admin Sign In"}</h1>
                  <p className="text-xs text-muted-foreground">
                    {resetMode ? "Choose a new password for your administrator account." : "Admin dashboard, content management and live TV controls."}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs">Admin Email</Label>
                <Input id="email" type="email" autoComplete="email" required value={email} readOnly
                  className="rounded-xl border-white/15 bg-background/50" />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs">{resetMode ? "New Password" : "Password"}</Label>
                <Input id="password" type="password" autoComplete={resetMode ? "new-password" : "current-password"}
                  minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)}
                  className="rounded-xl border-white/15 bg-background/50" />
              </div>

              <Button type="submit" className="w-full rounded-full font-semibold" disabled={busy}>
                {busy ? "Please wait…" : resetMode ? "Save New Password" : "Sign In to Admin"}
              </Button>
              {!resetMode && (
                <Button type="button" variant="link" className="w-full text-xs text-muted-foreground"
                  onClick={sendRecovery} disabled={busy}>
                  Forgot password? Send secure reset link
                </Button>
              )}
              <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
                <CheckCircle2 className="h-3.5 w-3.5" /> Administrator sign-in is separate from viewer phone accounts.
              </p>
            </form>
          )}
        </div>

        <div className="text-center">
          <Button variant="link" size="sm" asChild className="text-xs text-muted-foreground">
            <Link to="/">← Back to PLUM TV Home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

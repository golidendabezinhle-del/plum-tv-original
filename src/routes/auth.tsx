import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ShieldCheck, Sparkles, CheckCircle2, Loader2 } from "lucide-react";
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
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();

  const { data: adminExists, isLoading } = useQuery({
    queryKey: ["admin-exists"],
    queryFn: async () => {
      const { data } = await supabase.rpc("admin_exists");
      return !!data;
    },
  });

  const [email, setEmail] = useState("sibandanondumiso10@gmail.com");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const setup = adminExists === false;

  useEffect(() => {
    let active = true;
    const restore = async () => {
      const { data } = await supabase.auth.getUser();
      if (!active) return;
      if (data.user) {
        void navigate({ href: safeSignInPath(redirect), replace: true });
        return;
      }
      setCheckingSession(false);
    };
    void restore().catch(() => { if (active) setCheckingSession(false); });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) window.setTimeout(() => { if (active) void restore(); }, 0);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [navigate, redirect]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (setup) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth` },
        });
        if (error) throw error;
        if (data.session) navigate({ href: safeSignInPath(redirect) });
        else setSent(true);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ href: safeSignInPath(redirect) });
      }
    } catch (err) {
      toast.error((err as Error).message || "Sign in failed");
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
        <div className="text-center">
          <Logo className="justify-center" />
        </div>

        {/* Subscription & Viewer Notice */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-xl">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Sparkles className="h-4 w-4" />
            <span>Viewer Subscription: 100% Free Pass</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            PLUM TV offers unlimited free streaming for all viewers with no subscription fees or mandatory sign-up.
          </p>
          <div className="mt-2.5 flex items-center gap-2 text-[11px] text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Free Unlimited Streaming Active</span>
          </div>
        </div>

        {/* Admin Sign-in Card */}
        <div className="rounded-2xl border border-white/10 bg-card p-6 shadow-2xl backdrop-blur-2xl">
          {sent ? (
            <div className="text-center py-4">
              <p className="font-display text-2xl">Check your email</p>
              <p className="mt-2 text-sm text-muted-foreground">
                We sent a confirmation link to {email}. Open it to activate your administrator account.
              </p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div className="flex items-center gap-2 border-b border-border/40 pb-3">
                <ShieldCheck className="h-5 w-5 text-primary" />
                <div>
                  <h1 className="text-lg font-bold">{setup ? "Create Administrator" : "Admin Sign In"}</h1>
                  <p className="text-xs text-muted-foreground">
                    Admin dashboard, content management and live TV controls.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs">Admin Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="sibandanondumiso10@gmail.com"
                  value={email}
                  readOnly
                  className="rounded-xl border-white/15 bg-background/50"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete={setup ? "new-password" : "current-password"}
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="rounded-xl border-white/15 bg-background/50"
                />
              </div>

              <Button type="submit" className="w-full rounded-full font-semibold" disabled={busy || isLoading}>
                {busy ? "Signing in…" : setup ? "Create Administrator" : "Sign In to Admin"}
              </Button>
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
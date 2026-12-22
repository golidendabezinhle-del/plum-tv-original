import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { registerPlum, loginPlum, currentPlumSession, startGooglePlum } from "@/lib/plum/auth.functions";
import { ViewerPhoneAccess } from "@/components/plum/ViewerPhoneAccess";
import { Logo } from "@/components/plum/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GoogleSignInButton } from "@/components/plum/GoogleSignInButton";

export const Route = createFileRoute("/join")({
  validateSearch: (s: Record<string, unknown>) => ({
    ref: typeof s["ref"] === "string" ? s["ref"].slice(0, 80) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Join PLUM TV — Watch Movies & Live TV" },
      { name: "description", content: "Sign up or sign in to PLUM TV with your phone number and secret password." },
      { property: "og:title", content: "Join PLUM TV" },
      { property: "og:description", content: "PLUM TV account access." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: JoinPage,
});

function JoinPage() {
  const { ref } = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void currentPlumSession().then((session) => {
      if (active && session) void navigate({ to: "/", replace: true });
    }).catch(() => {});
    return () => { active = false; };
  }, [navigate]);

  const runOAuth = async () => {
    setBusy(true);
    try {
      if (ref) sessionStorage.setItem("plum-referral-pending", ref);
      const result = await startGooglePlum();
      window.location.assign(result.url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Google sign-in is not available yet.");
      setBusy(false);
    }
  };

  const submitEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        await registerPlum({ data: { email: email.trim(), password } });
        toast.success("Check your email for the PLUM TV verification link.");
      } else {
        await loginPlum({ data: { email: email.trim(), password } });
        toast.success("Welcome back to PLUM TV.");
        await navigate({ to: "/", replace: true });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Account request failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_rgba(109,40,217,.18),_transparent_55%)] px-4 py-10">
      <div className="mx-auto w-full max-w-5xl">
        <div className="mb-8 flex items-center justify-between">
          <Logo />
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Back to PLUM TV
          </Link>
        </div>
        <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
          <section className="rounded-3xl border border-purple-400/20 bg-gradient-to-br from-[#211033] via-[#100817] to-black p-7 shadow-2xl md:p-9">
            <span className="inline-flex items-center gap-2 rounded-full border border-purple-300/25 bg-purple-400/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-purple-200">
              <Sparkles className="h-3.5 w-3.5" /> Welcome to PLUM TV
            </span>
            <h1 className="mt-6 font-display text-4xl leading-tight md:text-5xl">Your movies.<br/>Your series.<br/><span className="text-purple-300">Your TV.</span></h1>
            <p className="mt-4 max-w-md text-sm leading-6 text-white/65">Create an account to keep your downloads, continue watching and manage your PLUM TV membership.</p>
            <div className="mt-8 space-y-3 text-sm text-white/85">
              {["Browse PLUM TV and watch available live channels", "Download movies while your full-access plan is active", "Unlock all 2025 and 2026 movies with a voucher"].map((item) => (
                <div key={item} className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 shrink-0 text-purple-300"/>{item}</div>
              ))}
            </div>
            <div className="mt-9 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-purple-200">PLUM TV full-access plans</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-purple-300/30 bg-purple-400/10 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-purple-200">14-day voucher</p>
                  <p className="mt-1 font-display text-4xl">R10</p>
                  <p className="mt-2 text-xs leading-5 text-white/70">Full access for 2 weeks, including downloads and all locked 2025 and 2026 movies.</p>
                </div>
                <div className="rounded-2xl border border-white/15 bg-black/35 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-purple-200">Monthly voucher</p>
                  <p className="mt-1 font-display text-4xl">R20</p>
                  <p className="mt-2 text-xs leading-5 text-white/70">The same full access for one whole month, including downloads and all locked 2025 and 2026 movies.</p>
                </div>
              </div>
              <p className="text-xs leading-5 text-white/50">These are the planned voucher prices. Paid access will only activate after the secure PLUM PAY voucher service is connected and verified.</p>
              <div className="rounded-xl border border-white/10 bg-black/35 p-4 text-sm font-semibold text-white/90">New members: 7-day welcome trial planned</div>
            </div>
          </section>

          <section className="rounded-3xl border border-white/10 bg-card p-6 shadow-2xl md:p-8">
            <div className="mb-6">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Member access</p>
              <h2 className="mt-2 font-display text-3xl">{mode === "signup" ? "Create your account" : "Welcome back"}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{mode === "signup" ? "Join PLUM TV in a few steps." : "Sign in to continue watching."}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-secondary/50 p-1">
              <button type="button" onClick={() => {setMode("signup");}} className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${mode === "signup" ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground"}`}>Sign up</button>
              <button type="button" onClick={() => {setMode("signin");}} className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${mode === "signin" ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground"}`}>Sign in</button>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <GoogleSignInButton disabled={busy} onClick={() => void runOAuth()} />
            </div>
            <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border"/><span>OR CONTINUE WITH</span><span className="h-px flex-1 bg-border"/></div>

            <form onSubmit={submitEmail} className="space-y-4">
              <div className="space-y-1.5"><Label htmlFor="member-email">Email address</Label><Input id="member-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="h-11 rounded-xl"/></div>
              <div className="space-y-1.5"><Label htmlFor="member-password">Password</Label><Input id="member-password" type="password" minLength={10} autoComplete={mode === "signup" ? "new-password" : "current-password"} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 10 characters" className="h-11 rounded-xl"/></div>
              <Button type="submit" className="h-11 w-full rounded-xl font-bold" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}</Button>
            </form>
            <div className="mt-5 flex items-center justify-between gap-3 text-xs text-muted-foreground"><span>PLUM TV verifies your email before activation.</span><Link to="/forgot-password" className="shrink-0 text-primary underline">Forgot password?</Link></div>
            <details className="mt-5"><summary className="cursor-pointer text-center text-sm text-muted-foreground">Use phone number instead</summary><ViewerPhoneAccess onSuccess={() => void navigate({to:"/",replace:true})}/></details>
            <div className="mt-6 flex items-center justify-center gap-2 border-t border-border/60 pt-5 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4"/> Secure account sign-in</div>
          </section>
        </div>
      </div>
    </main>
  );
}
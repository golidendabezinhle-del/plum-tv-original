import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, CheckCircle2, ShieldCheck, Sparkles } from "lucide-react";
import { Logo } from "@/components/plum/Logo";
import { ViewerPhoneAccess } from "@/components/plum/ViewerPhoneAccess";

export const Route = createFileRoute("/join")({
  validateSearch: (s: Record<string, unknown>) => ({
    ref: typeof s["ref"] === "string" ? s["ref"].slice(0, 80) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Join PLUM TV — Watch Movies & Live TV" },
      { name: "description", content: "Sign up or sign in to PLUM TV using your phone number and PIN or password." },
      { property: "og:title", content: "Join PLUM TV" },
      { property: "og:description", content: "PLUM TV phone account access." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: JoinPage,
});

function JoinPage() {
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  return (
    <main className="min-h-screen bg-background px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-5xl">
        <div className="mb-8 flex items-center justify-between">
          <Logo />
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Back to PLUM TV
          </Link>
        </div>
        <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
          <section className="rounded-3xl border border-white/15 bg-gradient-to-br from-[#202328] via-[#101113] to-black p-7 shadow-2xl md:p-9">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#d8dce2]">
              <Sparkles className="h-3.5 w-3.5" /> Welcome to PLUM TV
            </span>
            <h1 className="mt-6 font-display text-4xl leading-tight text-white md:text-5xl">
              Your movies.<br/>Your series.<br/><span className="text-[#c7cbd1]">Your TV.</span>
            </h1>
            <p className="mt-4 max-w-md text-sm leading-6 text-white/65">
              Create your PLUM TV account with your mobile number and a private PIN or password.
            </p>
            <div className="mt-8 space-y-3 text-sm text-white/85">
              {["Browse movies, series and available live channels", "Keep your account signed in on your device", "Manage your PLUM TV access securely"].map(item => (
                <div key={item} className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 shrink-0 text-[#c7cbd1]"/>{item}</div>
              ))}
            </div>
            <div className="mt-9 rounded-2xl border border-white/15 bg-white/[0.04] p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-[#c7cbd1]">One simple sign-in</p>
              <p className="mt-2 text-sm leading-6 text-white/70">No Google or Facebook sign-in. No email account needed for viewer access. Use your phone number and your own secret.</p>
            </div>
          </section>
          <section className="rounded-3xl border border-white/15 bg-card p-6 shadow-2xl md:p-8">
            <div className="mb-6">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#c7cbd1]">Member access</p>
              <h2 className="mt-2 font-display text-3xl">{mode === "signup" ? "Create your account" : "Welcome back"}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{mode === "signup" ? "Register using your phone number." : "Sign in to continue watching."}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-secondary/70 p-1">
              <button type="button" onClick={() => setMode("signup")} className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${mode === "signup" ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground"}`}>Sign up</button>
              <button type="button" onClick={() => setMode("signin")} className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${mode === "signin" ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground"}`}>Sign in</button>
            </div>
            <div className="mt-5">
              <ViewerPhoneAccess signup={mode === "signup"} />
            </div>
            <p className="mt-5 text-center text-xs leading-5 text-muted-foreground">Your phone number and secret are used only for your PLUM TV viewer account. Administrator access is kept separate.</p>
            <div className="mt-6 flex items-center justify-center gap-2 border-t border-border/60 pt-5 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4"/> Secure phone sign-in</div>
          </section>
        </div>
      </div>
    </main>
  );
}

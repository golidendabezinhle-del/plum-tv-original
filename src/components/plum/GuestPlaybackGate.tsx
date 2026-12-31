import { useEffect, useState, type ReactNode } from "react";
import { getViewerSession } from "@/lib/plum/viewer-auth.functions";
import { currentPlumSession } from "@/lib/plum/auth.functions";

const GUEST_TRIAL_KEY = "plumtv.guest-trial-started-at.v1";
const GUEST_TRIAL_MS = 7 * 24 * 60 * 60 * 1000;

export function startGuestTrialIfNeeded(): number {
  const now = Date.now();
  try {
    const stored = Number(window.localStorage.getItem(GUEST_TRIAL_KEY));
    if (Number.isFinite(stored) && stored > 0 && stored <= now) return stored;
    window.localStorage.setItem(GUEST_TRIAL_KEY, String(now));
  } catch {
    // Keep the app usable if browser storage is unavailable.
  }
  return now;
}

export function GuestPlaybackGate({
  children,
  redirectTo,
}: {
  children: ReactNode;
  redirectTo: string;
}) {
  const [status, setStatus] = useState<"checking" | "allowed" | "expired">("checking");

  useEffect(() => {
    let active = true;
    void Promise.all([getViewerSession(), currentPlumSession()])
      .then(([viewer, admin]) => {
        if (!active) return;
        if (viewer || admin?.["is_admin"] === true) {
          setStatus("allowed");
          return;
        }
        const startedAt = startGuestTrialIfNeeded();
        setStatus(Date.now() - startedAt < GUEST_TRIAL_MS ? "allowed" : "expired");
      })
      .catch(() => {
        if (!active) return;
        const startedAt = startGuestTrialIfNeeded();
        setStatus(Date.now() - startedAt < GUEST_TRIAL_MS ? "allowed" : "expired");
      });
    return () => {
      active = false;
    };
  }, []);

  if (status === "checking") {
    return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black text-sm text-white/70">Checking guest access…</div>;
  }

  if (status === "expired") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black px-5 py-12 text-white">
        <section className="w-full max-w-md rounded-3xl border border-white/15 bg-zinc-950 p-7 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/20 bg-white text-2xl font-black text-black">P</div>
          <p className="mt-6 text-xs font-bold uppercase tracking-[.24em] text-blue-400">PLUM TV guest access</p>
          <h1 className="mt-3 text-3xl font-black">Your 7 free days are over</h1>
          <p className="mt-3 text-sm leading-6 text-zinc-300">Create a free PLUM TV account to continue watching movies, series and live TV.</p>
          <a href={`/join?redirect=${encodeURIComponent(redirectTo)}`} className="mt-7 inline-flex w-full items-center justify-center rounded-xl bg-white px-5 py-3.5 text-sm font-extrabold text-black transition hover:bg-zinc-200">Sign up to keep watching</a>
          <a href="/" className="mt-4 inline-flex text-sm font-semibold text-zinc-400 underline underline-offset-4">Back to home</a>
        </section>
      </main>
    );
  }

  return <>{children}</>;
}

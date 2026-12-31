import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Download, Share2, ShieldCheck, Smartphone } from "lucide-react";

const APK_URL = "https://plum-download.vercel.app/api/download";
const PAGE_URL = "https://plum-download.vercel.app/get-app";

export const Route = createFileRoute("/get-app")({
  validateSearch: (s: Record<string, unknown>) => ({
    continue: typeof s["continue"] === "string" && /^\/(?:title|watch)\/[A-Za-z0-9_-]{1,200}(?:\?ep=[A-Za-z0-9_-]{1,200})?$/.test(s["continue"]) ? s["continue"].slice(0, 300) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Get PLUM TV PLUS — Android App" },
      { name: "description", content: "Download the official PLUM TV PLUS Android app." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: GetAppPage,
});

function GetAppPage() {
  const { continue: continuePath } = Route.useSearch();
  const [message, setMessage] = useState("");
  const pageUrl = PAGE_URL + (continuePath ? `?continue=${encodeURIComponent(continuePath)}` : "");
  // Explicit Android package intent: Facebook/in-app browsers can hand this tap to the installed PLUM APK.
  const appIntentUrl = continuePath
    ? `intent://plum.aclclouds.online/get-app?continue=${encodeURIComponent(continuePath)}#Intent;scheme=https;action=android.intent.action.VIEW;package=tv.plum.android;component=tv.plum.android/.MainActivity;S.browser_fallback_url=${encodeURIComponent(pageUrl)};end`
    : undefined;

  const sharePage = async () => {
    const shareData = {
      title: "PLUM TV PLUS",
      text: "Download the PLUM TV PLUS Android app here:",
      url: pageUrl,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
        setMessage("Share sheet opened.");
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(pageUrl);
        setMessage("Download link copied. You can paste it into WhatsApp, Facebook, SMS or anywhere.");
      } else {
        setMessage(pageUrl);
      }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") {
        setMessage("Copy this link to share: " + pageUrl);
      }
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-black px-4 py-12 text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.13),transparent_55%)]" />
      <section className="relative w-full max-w-lg rounded-3xl border border-white/15 bg-zinc-950/90 p-7 shadow-2xl sm:p-10">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border border-white/25 bg-white text-4xl font-black tracking-tight text-black shadow-xl">P</div>
        <p className="mt-6 text-center text-xs font-bold uppercase tracking-[0.35em] text-zinc-400">SIYA STUDIOS PRESENTS</p>
        <h1 className="mt-3 text-center text-3xl font-black tracking-tight sm:text-4xl">PLUM TV <span className="text-zinc-400">PLUS</span></h1>
        <p className="mt-3 text-center text-sm leading-6 text-zinc-300">Your movies, series and live entertainment in one Android app.</p>

        {continuePath && (
          <a href={appIntentUrl} className="mt-4 flex w-full items-center justify-center rounded-xl border border-white/30 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/10" aria-label="Open selected title in the PLUM TV Android app">
            Already installed? Open in PLUM TV app
          </a>
        )}

        <a href={APK_URL} download="PLUM-TV-PLUS.apk" className="mt-8 flex w-full items-center justify-center gap-3 rounded-xl bg-white px-5 py-4 text-base font-extrabold text-black transition hover:bg-zinc-200 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-black">
          <Download className="h-5 w-5" /> Download Android APK
        </a>

        <button type="button" onClick={sharePage} className="mt-3 flex w-full items-center justify-center gap-3 rounded-xl border border-white/25 px-5 py-4 text-sm font-bold text-white transition hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-white">
          <Share2 className="h-5 w-5" /> Share download link
        </button>

        {message && <p role="status" className="mt-3 break-words rounded-lg bg-white/10 px-3 py-2 text-center text-xs text-zinc-200">{message}</p>}

        <div className="mt-8 grid gap-4 border-t border-white/10 pt-6 text-sm text-zinc-300">
          <div className="flex items-start gap-3"><Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-white" /><p><strong className="text-white">Android phones</strong><br />Download the APK, open it, and follow Android's install prompts. If asked, allow your browser to install apps from this source.</p></div>
          <div className="flex items-start gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-white" /><p><strong className="text-white">Share anywhere</strong><br />Anyone with this page link can download the app. You can send it through WhatsApp, Facebook, SMS, email or any other platform.</p></div>
        </div>
        <p className="mt-7 text-center text-[11px] tracking-wide text-zinc-500">PLUM TV PLUS · OFFICIAL ANDROID DOWNLOAD</p>
      </section>
    </main>
  );
}

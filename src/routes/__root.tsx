import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Download, X } from "lucide-react";

import appCss from "../styles.css?url";
import { Toaster } from "@/components/ui/sonner";
import { installSpatialNav } from "@/lib/plum/spatial-nav";
import { supabase } from "@/integrations/supabase/client";
import { SignInTracker } from "@/components/plum/SignInTracker";
import { ADMIN_VISIBILITY_QUERY_KEY } from "@/hooks/use-admin-visibility";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">
          Page not found
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ reset }: ErrorComponentProps) {
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
}>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no",
      },
      { title: "PLUM TV — Free Movies, Series & Live TV" },
      {
        name: "description",
        content:
          "Stream continuous movies, African drama, series and live 24/7 channels free on PLUM TV.",
      },
      { name: "theme-color", content: "#050505" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      {
        name: "apple-mobile-web-app-status-bar-style",
        content: "black-translucent",
      },
      { name: "apple-mobile-web-app-title", content: "PLUM TV" },
      { property: "og:site_name", content: "PLUM TV" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/icons/plumtv-siya-logo.webp", type: "image/webp" },
      { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body className="plum-plus-theme bg-background text-foreground antialiased selection:bg-white/20 selection:text-white">
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function SplashScreen({ onDone }: { onDone: () => void }) {
  const [fade, setFade] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFade(true), 1700);
    const doneTimer = window.setTimeout(onDone, 2300);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  return (
    <div
      className={`plum-plus-splash ${fade ? "plum-plus-splash-exit" : ""}`}
      role="status"
      aria-label="PLUM TV Plus loading"
    >
      <div className="plum-plus-orbit plum-plus-orbit-one" />
      <div className="plum-plus-orbit plum-plus-orbit-two" />
      <div className="plum-plus-mark">
        <span className="plum-plus-letter">P</span>
        <span className="plum-plus-symbol">+</span>
      </div>
      <div className="plum-plus-title">PLUM TV <span>PLUS</span></div>
      <p className="plum-plus-tagline">MOVIES · SERIES · LIVE TV</p>
      <div className="plum-plus-loader">
        <div className="plum-plus-loader-bar" />
      </div>
      <p className="plum-plus-credit">BROUGHT TO YOU BY SIYA STUDIOS</p>
    </div>
  );
}

function InstallBanner() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (window.localStorage.getItem("plum-tv-apk-download-started") === "1") {
      setVisible(false);
    }
  }, []);

  if (!visible) return null;

  const startDownload = () => {
    window.localStorage.setItem("plum-tv-apk-download-started", "1");
    setVisible(false);
  };

  return (
    <div className="fixed bottom-3 right-3 z-50 w-[min(22rem,calc(100vw-1.5rem))] animate-in slide-in-from-bottom duration-300">
      <button type="button" aria-label="Dismiss APK download prompt" onClick={() => setVisible(false)} className="absolute -top-3 right-0 flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background text-foreground">
        <X className="h-4 w-4" />
      </button>
      <a
        href="/downloads/plum-tv.apk"
        download="plum-tv.apk"
        onClick={startDownload}
        className="flex items-center justify-between gap-3 rounded-xl border border-purple-500/40 bg-zinc-950/95 p-3.5 shadow-2xl backdrop-blur-md transition hover:border-purple-300/70"
        aria-label="Download the PLUM TV Android APK"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-purple-600 to-pink-600 shadow-md">
            <Download className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-sm font-bold text-white leading-tight">Download PLUM TV Android APK</p>
            <p className="text-xs text-zinc-400">Get the Android app — not the web version</p>
          </div>
        </div>
        <span className="shrink-0 rounded-lg bg-purple-600 px-3.5 py-2 text-xs font-bold text-white shadow">Download APK</span>
      </a>
    </div>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const [showSplash, setShowSplash] = useState(true);
  const finishSplash = useCallback(() => setShowSplash(false), []);

  useEffect(() => installSpatialNav(), []);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error) => console.warn("PLUM TV offline support could not be registered:", error));
    }
  }, []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (
        event !== "SIGNED_IN" &&
        event !== "SIGNED_OUT" &&
        event !== "USER_UPDATED"
      ) {
        return;
      }

      if (event === "SIGNED_OUT") {
        queryClient.setQueryData(ADMIN_VISIBILITY_QUERY_KEY, false);
      }

      router.invalidate();

      if (event !== "SIGNED_OUT") {
        queryClient.invalidateQueries();
      }
    });

    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <>
    {showSplash && <SplashScreen onDone={finishSplash} />}
    <QueryClientProvider client={queryClient}>
      <InstallBanner />
      <SignInTracker />
      <Outlet />
      <Toaster theme="dark" position="top-center" />
    </QueryClientProvider>
    </>
  );
}
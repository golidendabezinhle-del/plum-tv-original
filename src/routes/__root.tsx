import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  useRouterState,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Download, X } from "lucide-react";

import appCss from "../styles.css?url";
import { Toaster } from "@/components/ui/sonner";
import { recordPlumPageView } from "@/lib/plum/playback.functions";
import { startGuestTrialIfNeeded } from "@/components/plum/GuestPlaybackGate";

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

function ErrorComponent({ reset, error }: ErrorComponentProps) {
  const router = useRouter();
  const failedPath = router.state.location.pathname;
  const diagnostic = error instanceof Error ? `${error.name}: ${error.message}${error.stack ? `\n\n${error.stack}` : ""}` : String(error);

  useEffect(() => {
    console.error("PLUM TV route loading error:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        {true && (
          <details className="mt-4 rounded-md border border-border p-3 text-left">
            <summary className="cursor-pointer text-sm font-medium">Technical error details</summary>
            <p className="mt-2 text-xs text-muted-foreground">Page: {failedPath}</p>
            <pre className="mt-2 whitespace-pre-wrap break-words text-xs text-muted-foreground">{diagnostic}</pre>
          </details>
        )}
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
      <body className="bg-background text-foreground antialiased selection:bg-white/20 selection:text-white">
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function InstallBanner() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    try {
      if (window.localStorage.getItem("plum-tv-apk-download-started") === "1") setVisible(false);
    } catch (error) {
      console.warn("PLUM TV could not read local storage:", error);
    }
  }, []);

  if (!visible) return null;

  const startDownload = () => {
    try { window.localStorage.setItem("plum-tv-apk-download-started", "1"); } catch (error) { console.warn("PLUM TV could not save download preference:", error); }
    setVisible(false);
  };

  return (
    <div className="fixed bottom-3 right-3 z-50 w-[min(22rem,calc(100vw-1.5rem))] animate-in slide-in-from-bottom duration-300">
      <button type="button" aria-label="Dismiss APK download prompt" onClick={() => setVisible(false)} className="absolute -top-3 right-0 flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background text-foreground">
        <X className="h-4 w-4" />
      </button>
      <a
        href="https://plum-download.vercel.app/get-app"
        onClick={startDownload}
        className="flex items-center justify-between gap-3 rounded-xl border border-white/20 bg-zinc-950/95 p-3.5 shadow-2xl backdrop-blur-md transition hover:border-white/50"
        aria-label="Download the PLUM TV Android APK"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white text-black shadow-md">
            <Download className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-white leading-tight">Download PLUM TV Android APK</p>
            <p className="text-xs text-zinc-400">Get the Android app — not the web version</p>
          </div>
        </div>
        <span className="shrink-0 rounded-lg bg-white px-3.5 py-2 text-xs font-bold text-black shadow">Download APK</span>
      </a>
    </div>
  );
}

function PlumSplash() {
  return (
    <div
      className="plum-splash"
      role="status"
      aria-label="Loading PLUM TV"
      style={{ position: "fixed", inset: 0, zIndex: 10000, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#030303", color: "#fff" }}
    >
      <div className="plum-splash-mark">P</div>
      <div className="plum-splash-wordmark">PLUM TV</div>
      <div className="plum-splash-tagline">MOVIES <span>•</span> SERIES <span>•</span> LIVE TV</div>
      <div className="plum-splash-loader"><span /></div>
      <p className="plum-splash-credit">BROUGHT TO YOU BY SIYA STUDIOS</p>
    </div>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const pageLocation = useRouterState({ select: (state) => state.location.pathname + state.location.searchStr });
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    startGuestTrialIfNeeded();
    try {
      let visitorId = window.localStorage.getItem("plumtv.analytics.visitor");
      if (!visitorId || !/^[0-9a-f-]{36}$/i.test(visitorId)) {
        visitorId = crypto.randomUUID();
        window.localStorage.setItem("plumtv.analytics.visitor", visitorId);
      }
      void recordPlumPageView({ data: { visitorId, path: pageLocation.slice(0, 500) } })
        .catch((error) => console.warn("PLUM page-view analytics unavailable:", error));
    } catch (error) {
      console.warn("PLUM visitor analytics unavailable:", error);
    }
  }, [pageLocation]);

  useEffect(() => {
    const onAuthChanged = () => {
      router.invalidate();
      void queryClient.invalidateQueries();
    };
    window.addEventListener("plum-auth-changed", onAuthChanged);
    return () => window.removeEventListener("plum-auth-changed", onAuthChanged);
  }, [router, queryClient]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error) => console.warn("PLUM TV offline support could not be registered:", error));
    }
  }, []);

  const routerStatus = useRouterState({ select: (state) => state.status });
  useEffect(() => {
    if (routerStatus === "pending") return;
    if (pathname === "/") {
      if (document.documentElement.dataset.plumHomeReady === "true") {
        setShowSplash(false);
        return;
      }
      const onHomeReady = () => setShowSplash(false);
      window.addEventListener("plum-home-ready", onHomeReady, { once: true });
      return () => window.removeEventListener("plum-home-ready", onHomeReady);
    }
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setShowSplash(false), reducedMotion ? 100 : 350);
    return () => window.clearTimeout(timer);
  }, [routerStatus, pathname]);

  return (
    <QueryClientProvider client={queryClient}>
      {showSplash && <PlumSplash />}
      <InstallBanner />
      <Outlet />
      <Toaster theme="dark" position="top-center" />
    </QueryClientProvider>
  );
}

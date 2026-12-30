import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { getHome, type HomeData } from "@/lib/plum/catalog.functions";
import { PageShell } from "@/components/plum/PageShell";
import { ChannelCard } from "@/components/plum/Media";

const HOME_CACHE_KEY = "plum-tv-home-cache-v2";
const HOME_CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function readHomeCache(): HomeData | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(HOME_CACHE_KEY);
    if (!raw) return undefined;
    const cached = JSON.parse(raw) as { savedAt?: number; data?: HomeData };
    if (!cached.savedAt || Date.now() - cached.savedAt > HOME_CACHE_MAX_AGE || !cached.data || !Array.isArray(cached.data.channels)) {
      window.localStorage.removeItem(HOME_CACHE_KEY);
      return undefined;
    }
    return cached.data;
  } catch {
    return undefined;
  }
}

const homeQuery = queryOptions({
  queryKey: ["home"],
  queryFn: () => getHome(),
  staleTime: 5 * 60_000,
  gcTime: HOME_CACHE_MAX_AGE,
  retry: 1,
});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PLUM TV — Movies, Series, African Films & Live TV" },
      { name: "description", content: "Watch movies, series, African films, drama, sports, shorts and live TV free on PLUM TV. No sign-up." },
      { property: "og:title", content: "PLUM TV — Stream free, no sign-up" },
      { property: "og:description", content: "Movies, series, African films, sports and live TV channels." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const { data } = useQuery({ ...homeQuery, initialData: readHomeCache, refetchOnMount: "always" });
  useEffect(() => {
    if (!data) return;
    try { window.localStorage.setItem(HOME_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data })); }
    catch (error) { console.warn("PLUM TV could not save the offline homepage catalogue", error); }
  }, [data]);
  const channels = data?.channels ?? [];
  return (
    <PageShell padTop>
      <section className="relative mt-8 rounded-2xl border border-purple-400/20 bg-gradient-to-br from-[#1b0b2a] via-[#100817] to-[#08050b] py-5 shadow-[0_18px_55px_rgba(91,33,182,0.12)]">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 px-4 md:px-8">
          <div>
            <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.22em] text-purple-300"><span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> On air now</div>
            <h2 className="font-display text-3xl tracking-wide md:text-4xl">Watch Live</h2>
            <p className="mt-1 text-sm text-white/60">Live channels, playing right here on PlumTV.</p>
          </div>
          <Link to="/live" className="rounded-full border border-purple-300/30 px-4 py-2 text-sm font-semibold text-purple-200 transition-colors hover:bg-purple-400/10">All channels →</Link>
        </div>
        <div className="scrollbar-none flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 md:px-8">{channels.map((channel) => <ChannelCard key={channel.id} channel={channel} />)}</div>
      </section>
    </PageShell>
  );
}
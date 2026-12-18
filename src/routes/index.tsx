import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getHome } from "@/lib/plum/catalog.functions";
import { PageShell } from "@/components/plum/PageShell";
import { ChannelCard } from "@/components/plum/Media";

const homeQuery = queryOptions({ queryKey: ["home"], queryFn: () => getHome(), staleTime: 60_000 });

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
  loader: ({ context }) => context.queryClient.ensureQueryData(homeQuery),
  component: Home,
});

function Home() {
  const { data } = useSuspenseQuery(homeQuery);

  return (
    <PageShell padTop>
      <section className="plum-plus-home-live relative mt-8 rounded-2xl border border-white/20 bg-gradient-to-br from-[#20252a] via-[#111315] to-[#050505] py-5 shadow-[0_18px_55px_rgba(0,0,0,0.5)]">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 px-4 md:px-8">
          <div>
            <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.22em] text-slate-200">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> On air now
            </div>
            <h2 className="font-display text-3xl tracking-wide md:text-4xl">Watch Live</h2>
            <p className="mt-1 text-sm text-white/60">Live channels, playing right here on PlumTV.</p>
          </div>
          <Link to="/live" className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold text-slate-100 transition-colors hover:bg-purple-400/10">All channels →</Link>
        </div>
        <div className="scrollbar-none flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 md:px-8">
          {data.channels.map((channel) => <ChannelCard key={channel.id} channel={channel} />)}
        </div>
      </section>
    </PageShell>
  );
}
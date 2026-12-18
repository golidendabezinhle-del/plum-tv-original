import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { listChannels } from "@/lib/plum/catalog.functions";
import { PageShell } from "@/components/plum/PageShell";
import { ChannelCard } from "@/components/plum/Media";

const channelsQuery = queryOptions({ queryKey: ["channels"], queryFn: () => listChannels(), staleTime: 60_000 });

export const Route = createFileRoute("/live/")({
  head: () => ({
    meta: [
      { title: "Live TV — PLUM TV" },
      { name: "description", content: "Watch PLUM TV channels: non-stop playlists and live broadcasts." },
      { property: "og:title", content: "Live TV on PLUM TV" },
      { property: "og:description", content: "Non-stop channels and live broadcasts, free." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(channelsQuery),
  component: LivePage,
});

function LivePage() {
  const { data } = useSuspenseQuery(channelsQuery);
  return (
    <PageShell>
      <div className="mx-auto max-w-[1800px] px-4 md:px-8">
        <div className="flex items-center gap-3"><span className="h-2.5 w-2.5 rounded-full bg-live" /><h1 className="font-display text-4xl md:text-5xl">Live TV</h1></div>
        <div className="mt-6 flex flex-wrap gap-4 [&>a]:w-full sm:[&>a]:w-72">
          {data.map((c) => <ChannelCard key={c.id} channel={c} />)}
        </div>
      </div>
    </PageShell>
  );
}
import { createFileRoute, notFound } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { getBrowse } from "@/lib/plum/catalog.functions";
import { BROWSE, isBrowseKey, type BrowseKey } from "@/lib/plum/types";
import { PageShell } from "@/components/plum/PageShell";
import { EmptyState, TitleGrid } from "@/components/plum/Media";
import { cn } from "@/lib/utils";

const browseQuery = (key: BrowseKey) =>
  queryOptions({
    queryKey: ["browse", key],
    queryFn: () => getBrowse({ data: { category: BROWSE[key].category, african: BROWSE[key].african } }),
    staleTime: 60_000,
  });

export const Route = createFileRoute("/browse/$category")({
  loader: async ({ context, params }) => {
    if (!isBrowseKey(params.category)) throw notFound();
    try { return await context.queryClient.ensureQueryData(browseQuery(params.category)); } catch (error) { console.error("PLUM browse route loader failed:", error); return context.queryClient.setQueryData(browseQuery(params.category).queryKey, []); }
  },
  head: ({ params }) => {
    const label = isBrowseKey(params.category) ? BROWSE[params.category].label : "Browse";
    return {
      meta: [
        { title: `${label} — PLUM TV` },
        { name: "description", content: `Watch ${label.toLowerCase()} free on PLUM TV.` },
        { property: "og:title", content: `${label} on PLUM TV` },
        { property: "og:description", content: `Stream ${label.toLowerCase()} free, no sign-up.` },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: Browse,
});

function Browse() {
  const { category } = Route.useParams();
  const key = category as BrowseKey;
  const { data } = useSuspenseQuery(browseQuery(key));
  const [genre, setGenre] = useState<string | null>(null);
  const genres = useMemo(() => [...new Set(data.flatMap((t) => t.genres))].sort(), [data]);
  const list = genre ? data.filter((t) => t.genres.includes(genre)) : data;

  return (
    <PageShell>
      <div className="mx-auto max-w-[1800px] px-4 md:px-8">
        <h1 className="font-display text-5xl md:text-6xl">{BROWSE[key].label}</h1>
        {genres.length > 0 && (
          <div className="scrollbar-none mt-4 flex gap-2 overflow-x-auto pb-2">
            {[null, ...genres].map((g) => (
              <button
                key={g ?? "all"}
                onClick={() => setGenre(g)}
                className={cn(
                  "shrink-0 rounded-full border px-4 py-1.5 text-sm transition-colors",
                  genre === g ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {g ?? "All"}
              </button>
            ))}
          </div>
        )}
        <div className="mt-6">
          {list.length ? <TitleGrid titles={list} /> : <EmptyState title="Nothing here yet" body="New titles will appear as soon as they're added." />}
        </div>
      </div>
    </PageShell>
  );
}
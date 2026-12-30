import { createFileRoute, notFound } from "@tanstack/react-router";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { getBrowse } from "@/lib/plum/catalog.functions";
import { STATIC_IMPORTED_MOVIES } from "@/lib/plum/static-imported-movies";
import { BROWSE, isBrowseKey, type BrowseKey } from "@/lib/plum/types";
import { PageShell } from "@/components/plum/PageShell";
import { EmptyState, TitleGrid } from "@/components/plum/Media";
import { cn } from "@/lib/utils";

const BROWSE_CACHE_MAX_AGE = 7 * 24 * 60 * 60_000;
function readBrowseCache(key: BrowseKey) {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(`plum-tv-browse-${key}-v2`);
    if (!raw) return undefined;
    const cached = JSON.parse(raw) as { savedAt?: number; data?: Awaited<ReturnType<typeof getBrowse>> };
    if (!cached.savedAt || Date.now() - cached.savedAt > BROWSE_CACHE_MAX_AGE || !Array.isArray(cached.data)) {
      window.localStorage.removeItem(`plum-tv-browse-${key}-v2`);
      return undefined;
    }
    return cached.data;
  } catch { return undefined; }
}

const browseQuery = (key: BrowseKey) =>
  queryOptions({
    queryKey: ["browse", key],
    queryFn: () => getBrowse({ data: { category: BROWSE[key].category, african: BROWSE[key].african } }),
    staleTime: 5 * 60_000,
    gcTime: BROWSE_CACHE_MAX_AGE,
    retry: 1,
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
  const { data = [] } = useQuery({ ...browseQuery(key), initialData: () => readBrowseCache(key), refetchOnMount: "always" });
  useEffect(() => {
    if (!data.length) return;
    try { window.localStorage.setItem(`plum-tv-browse-${key}-v2`, JSON.stringify({ savedAt: Date.now(), data })); }
    catch (error) { console.warn("PLUM TV could not save this browse category", error); }
  }, [data, key]);
  // Keep the browse catalogue visible even if a server-function response is empty.
  // Merge the public static import batch with Neon results without duplicating titles.
  const fallback = STATIC_IMPORTED_MOVIES.filter((title) =>
    (!BROWSE[key].category || title.category === BROWSE[key].category) &&
    (!BROWSE[key].african || title.is_african),
  );
  const byTitle = new Set(data.map((title) => title.title.trim().toLowerCase()));
  const visibleData = [...data, ...fallback.filter((title) => !byTitle.has(title.title.trim().toLowerCase()))];
  const [genre, setGenre] = useState<string | null>(null);
  const genres = useMemo(() => [...new Set(visibleData.flatMap((t) => t.genres))].sort(), [visibleData]);
  const list = genre ? visibleData.filter((t) => t.genres.includes(genre)) : visibleData;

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
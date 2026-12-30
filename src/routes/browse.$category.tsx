import { createFileRoute, notFound } from "@tanstack/react-router";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { getBrowse } from "@/lib/plum/catalog.functions";
import { BROWSE, isBrowseKey, type BrowseKey } from "@/lib/plum/types";
import { PageShell } from "@/components/plum/PageShell";
import { EmptyState, TitleGrid } from "@/components/plum/Media";
import { cn } from "@/lib/utils";

const CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const browseQuery = (key: BrowseKey) => queryOptions({
  queryKey: ["browse", key],
  queryFn: () => getBrowse({ data: { category: BROWSE[key].category, african: BROWSE[key].african } }),
  staleTime: 5 * 60_000,
  gcTime: CACHE_MAX_AGE,
  retry: 1,
});

function readBrowseCache(key: BrowseKey) {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(`plum-tv-browse-${key}-v1`);
    if (!raw) return undefined;
    const cached = JSON.parse(raw) as { savedAt?: number; data?: Awaited<ReturnType<typeof getBrowse>> };
    if (!cached.savedAt || Date.now() - cached.savedAt > CACHE_MAX_AGE || !Array.isArray(cached.data)) {
      window.localStorage.removeItem(`plum-tv-browse-${key}-v1`);
      return undefined;
    }
    return cached.data;
  } catch { return undefined; }
}

export const Route = createFileRoute("/browse/$category")({
  beforeLoad: ({ params }) => { if (!isBrowseKey(params.category)) throw notFound(); },
  head: ({ params }) => {
    const label = isBrowseKey(params.category) ? BROWSE[params.category].label : "Browse";
    return { meta: [{ title: `${label} — PLUM TV` }, { name: "description", content: `Watch ${label.toLowerCase()} free on PLUM TV.` }, { property: "og:title", content: `${label} on PLUM TV` }, { property: "og:description", content: `Stream ${label.toLowerCase()} free, no sign-up.` }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] };
  },
  component: Browse,
});

function Browse() {
  const { category } = Route.useParams();
  const key = category as BrowseKey;
  const { data = [] } = useQuery({ ...browseQuery(key), initialData: () => readBrowseCache(key), refetchOnMount: "always" });
  const [genre, setGenre] = useState<string | null>(null);
  useEffect(() => {
    try { window.localStorage.setItem(`plum-tv-browse-${key}-v1`, JSON.stringify({ savedAt: Date.now(), data })); }
    catch (error) { console.warn("PLUM TV could not save this category for offline display", error); }
  }, [data, key]);
  const genres = useMemo(() => [...new Set(data.flatMap((t) => t.genres))].sort(), [data]);
  const list = genre ? data.filter((t) => t.genres.includes(genre)) : data;
  return (
    <PageShell>
      <div className="mx-auto max-w-[1800px] px-4 md:px-8">
        <h1 className="font-display text-5xl md:text-6xl">{BROWSE[key].label}</h1>
        {genres.length > 0 && <div className="scrollbar-none mt-4 flex gap-2 overflow-x-auto pb-2">{[null, ...genres].map((g) => <button key={g ?? "all"} onClick={() => setGenre(g)} className={cn("shrink-0 rounded-full border px-4 py-1.5 text-sm transition-colors", genre === g ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground")}>{g ?? "All"}</button>)}</div>}
        <div className="mt-6">{list.length ? <TitleGrid titles={list} /> : <EmptyState title="Nothing here yet" body="New titles will appear as soon as they are added." />}</div>
      </div>
    </PageShell>
  );
}
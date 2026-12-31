import { createFileRoute, notFound } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { getBrowse } from "@/lib/plum/catalog.functions";
import { STATIC_IMPORTED_MOVIES } from "@/lib/plum/static-imported-movies";
import { BROWSE, isBrowseKey, type BrowseKey } from "@/lib/plum/types";
import { PageShell } from "@/components/plum/PageShell";
import { EmptyState, TitleGrid } from "@/components/plum/Media";
import { cn } from "@/lib/utils";
import { Search as SearchIcon } from "lucide-react";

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

const browseQuery = (key: BrowseKey) => queryOptions({
  queryKey: ["browse", key],
  queryFn: () => getBrowse({ data: { category: BROWSE[key].category, african: BROWSE[key].african } }),
  staleTime: 5 * 60_000,
  gcTime: BROWSE_CACHE_MAX_AGE,
  retry: 1,
});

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
  const queryClient = useQueryClient();
  const fallback = useMemo(() => STATIC_IMPORTED_MOVIES.filter((title) => (!BROWSE[key].category || title.category === BROWSE[key].category) && (!BROWSE[key].african || title.is_african)), [key]);
  const { data = fallback } = useQuery({ ...browseQuery(key), initialData: fallback, refetchOnMount: "always" });
  useEffect(() => {
    const cached = readBrowseCache(key);
    if (cached) queryClient.setQueryData(["browse", key], cached);
  }, [key, queryClient]);
  useEffect(() => {
    if (!data.length || data === fallback) return;
    try { window.localStorage.setItem(`plum-tv-browse-${key}-v2`, JSON.stringify({ savedAt: Date.now(), data })); }
    catch (error) { console.warn("PLUM TV could not save this browse category", error); }
  }, [data, key, fallback]);
  const [genre, setGenre] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");
  const byTitle = new Set(data.map((title) => title.title.trim().toLowerCase()));
  const visibleData = [...data, ...fallback.filter((title) => !byTitle.has(title.title.trim().toLowerCase()))];
  const genres = useMemo(() => [...new Set(visibleData.flatMap((title) => title.genres))].sort(), [visibleData]);
  const normalizedSearch = searchText.trim().toLocaleLowerCase();
  const list = visibleData.filter((title) => (!genre || title.genres.includes(genre)) && (!normalizedSearch || [title.title, title.description, title.release_year?.toString(), ...title.genres].some((value) => value?.toLocaleLowerCase().includes(normalizedSearch))));
  return (
    <PageShell>
      <div className="mx-auto max-w-[1800px] px-4 md:px-8">
        <h1 className="font-display text-5xl md:text-6xl">{BROWSE[key].label}</h1>
        <label className="mt-5 flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 transition focus-within:border-blue-400/70">
          <SearchIcon className="h-5 w-5 shrink-0 text-blue-400" />
          <input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder={`Search ${BROWSE[key].label.toLowerCase()}…`} aria-label={`Search ${BROWSE[key].label}`} className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground" />
        </label>
        {genres.length > 0 && <div className="scrollbar-none mt-4 flex gap-2 overflow-x-auto pb-2">{[null, ...genres].map((g) => <button key={g ?? "all"} onClick={() => setGenre(g)} className={cn("shrink-0 rounded-full border px-4 py-1.5 text-sm transition-colors", genre === g ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground")}>{g ?? "All"}</button>)}</div>}
        <div className="mt-6">{list.length ? <TitleGrid titles={list} /> : <EmptyState title="Nothing here yet" body="New titles will appear as soon as they are added." />}</div>
      </div>
    </PageShell>
  );
}
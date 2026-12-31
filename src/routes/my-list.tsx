import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getHome } from "@/lib/plum/catalog.functions";
import type { Title } from "@/lib/plum/types";
import { PageShell } from "@/components/plum/PageShell";
import { Img, EmptyState } from "@/components/plum/Media";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { currentPlumSession } from "@/lib/plum/auth.functions";
import { getMyPlumList, toggleMyPlumList } from "@/lib/plum/my-list.functions";

const homeQuery = queryOptions({ queryKey: ["home"], queryFn: () => getHome(), staleTime: 60_000 });
const KEY = "plumtv.my-list.v1";

const EMPTY_HOME = { featured: [], trending: [], recent: [], popularMovies: [], african: [], series: [], drama: [], sports: [], shorts: [], featuredSoaps: [], dailySoaps: [], channels: [] } as Awaited<ReturnType<typeof getHome>>;
export const Route = createFileRoute("/my-list")({ loader: async ({ context }) => { try { return await context.queryClient.ensureQueryData(homeQuery); } catch (error) { console.error("PLUM My List catalogue loader failed:", error); return context.queryClient.setQueryData(homeQuery.queryKey, EMPTY_HOME); } }, component: MyListPage });

function MyListPage() {
  const { data } = useSuspenseQuery(homeQuery);
  const catalogue = useMemo(() => {
    const all = [...data.featured, ...data.recent, ...data.trending, ...data.popularMovies, ...data.african, ...data.series, ...data.drama, ...data.sports, ...data.shorts];
    return Array.from(new Map(all.map((item) => [item.id, item])).values());
  }, [data]);
  const [saved, setSaved] = useState<Title[]>([]);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let active = true;
    void currentPlumSession().then(async (session) => {
      if (!active) return;
      if (session) {
        setSignedIn(true);
        try {
          const items = await getMyPlumList();
          const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
          const local = Array.isArray(parsed) ? parsed.filter((item): item is Title => !!item && typeof item.id === "string" && typeof item.title === "string") : [];
          if (active) setSaved([...items, ...local.filter((item) => !items.some((savedItem) => savedItem.id === item.id))]);
        } catch (error) {
          try {
            const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
            if (active && Array.isArray(parsed)) setSaved(parsed.filter((item): item is Title => !!item && typeof item.id === "string" && typeof item.title === "string"));
          } catch { if (active) setSaved([]); }
          if (active) toast.error(error instanceof Error ? error.message : "Could not load your saved list.");
        }
      } else {
        try {
          const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
          if (active && Array.isArray(parsed)) setSaved(parsed.filter((item): item is Title => !!item && typeof item.id === "string" && typeof item.title === "string"));
        } catch { if (active) setSaved([]); }
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  const save = async (title: Title) => {
    if (signedIn && /^[0-9a-f-]{36}$/i.test(title.id)) {
      try { await toggleMyPlumList({ data: { titleId: title.id } }); setSaved(await getMyPlumList()); }
      catch (error) { toast.error(error instanceof Error ? error.message : "Could not update My List."); }
      return;
    }
    setSaved((current) => {
      const next = current.some((item) => item.id === title.id) ? current.filter((item) => item.id !== title.id) : [...current, title];
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  };
  return (
    <PageShell>
      <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
        <div className="mb-7 flex items-center gap-3"><Bookmark className="h-7 w-7" /><div><h1 className="font-display text-4xl md:text-5xl">My List</h1><p className="text-sm text-muted-foreground">{signedIn ? "Your saved movies and series, synced to your PLUM account." : "Your saved movies and series on this device. Sign in to sync your list."}</p></div></div>
        {saved.length ? <div className="mb-10 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">{saved.map((title) => <article key={title.id} className="min-w-0"><Link to="/title/$id" params={{ id: title.id }} className="block overflow-hidden rounded-xl border border-border bg-card"><div className="relative aspect-[2/3]"><Img src={title.poster_url ?? title.backdrop_url} alt={title.title} className="absolute inset-0 h-full w-full" /></div><p className="truncate p-2 text-sm font-semibold">{title.title}</p></Link><button type="button" onClick={() => void save(title)} className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-border px-2 py-2 text-xs"><BookmarkCheck className="h-4 w-4" /> Remove</button></article>)}</div> : <EmptyState title="Your list is empty" body="Add a movie or series below to keep it here for later." />}
        <h2 className="mb-4 font-display text-2xl">Add something to your list</h2>
        {catalogue.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">{catalogue.map((title) => { const exists = saved.some((item) => item.id === title.id); return <article key={title.id} className="min-w-0"><Link to="/title/$id" params={{ id: title.id }} className="block overflow-hidden rounded-xl border border-border bg-card"><div className="relative aspect-[2/3]"><Img src={title.poster_url ?? title.backdrop_url} alt={title.title} className="absolute inset-0 h-full w-full" /></div><p className="truncate p-2 text-sm font-semibold">{title.title}</p></Link><button type="button" onClick={() => save(title)} className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-border px-2 py-2 text-xs">{exists ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}{exists ? "Saved · Remove" : "Add to My List"}</button></article>; })}</div> : <EmptyState title="No titles available" body="Titles will appear here when the catalogue is available." />}
      </div>
    </PageShell>
  );
}
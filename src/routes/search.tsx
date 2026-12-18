import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search as SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { searchTitles } from "@/lib/plum/catalog.functions";
import { PageShell } from "@/components/plum/PageShell";
import { EmptyState, Spinner, TitleGrid } from "@/components/plum/Media";

export const Route = createFileRoute("/search")({
  validateSearch: (s: Record<string, unknown>) => ({ q: typeof s["q"] === "string" ? s["q"] : "" }),
  head: () => ({
    meta: [
      { title: "Search — PLUM TV" },
      { name: "description", content: "Find movies, series, sports and more on PLUM TV." },
      { property: "og:title", content: "Search PLUM TV" },
      { property: "og:description", content: "Find something to watch on PLUM TV." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SearchPage,
});

function SearchPage() {
  const { q } = Route.useSearch();
  const navigate = useNavigate({ from: "/search" });
  const [text, setText] = useState(q);
  useEffect(() => {
    const t = setTimeout(() => {
      if (text !== q) navigate({ search: { q: text }, replace: true });
    }, 300);
    return () => clearTimeout(t);
  }, [text, q, navigate]);

  const { data, isFetching, error } = useQuery({
    queryKey: ["search", q],
    queryFn: () => searchTitles({ data: { q } }),
    enabled: q.trim().length > 0,
  });

  return (
    <PageShell>
      <div className="mx-auto max-w-[1800px] px-4 md:px-8">
        <label className="flex items-center gap-3 border-b-2 border-border py-3 focus-within:border-foreground">
          <SearchIcon className="h-6 w-6 text-muted-foreground" />
          <input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search titles, genres, descriptions"
            className="w-full bg-transparent font-display text-3xl tracking-wide outline-none placeholder:text-muted-foreground/60 md:text-5xl"
            aria-label="Search"
          />
        </label>
        <div className="mt-8">
          {isFetching && <Spinner className="mx-auto" />}
          {error && <EmptyState title="Search failed" body={(error as Error).message} />}
          {!isFetching && data && (data.length ? <TitleGrid titles={data} /> : <EmptyState title="No matches" body={`Nothing found for "${q}".`} />)}
        </div>
      </div>
    </PageShell>
  );
}
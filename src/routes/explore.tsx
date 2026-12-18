import { createFileRoute, Link } from "@tanstack/react-router";
import { Film, Clapperboard, Radio, Trophy, Globe2, Drama, PlaySquare, Search } from "lucide-react";
import { PageShell } from "@/components/plum/PageShell";

export const Route = createFileRoute("/explore")({
  head: () => ({
    meta: [
      { title: "Explore — PLUM TV" },
      { name: "description", content: "One place for every PLUM TV movie, series, live channel and sports stream." },
    ],
  }),
  component: ExplorePage,
});

const cardClass = "group flex min-h-36 items-center gap-4 rounded-2xl border border-border bg-card/40 p-5 transition-colors hover:bg-secondary/70";
const iconClass = "flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-border bg-background text-foreground";

function ExplorePage() {
  return (
    <PageShell>
      <section className="mx-auto max-w-6xl px-4 pb-12 pt-4 md:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-muted-foreground">One destination</p>
            <h1 className="mt-2 text-4xl font-semibold tracking-tight text-foreground md:text-5xl">Explore PLUM TV</h1>
            <p className="mt-3 max-w-2xl text-sm text-muted-foreground md:text-base">Every part of PLUM TV, gathered in one place. Choose what you want to watch.</p>
          </div>
          <Link to="/search" search={{ q: "" }} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-secondary">
            <Search className="h-4 w-4" /> Search everything
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Link to="/browse/$category" params={{ category: "movies" }} className={cardClass}>
            <span className={iconClass}><Film className="h-6 w-6" /></span><span className="min-w-0"><span className="block text-lg font-semibold text-foreground">Movies</span><span className="mt-1 block text-sm text-muted-foreground">Browse the full movie library.</span></span><span className="ml-auto text-xl text-muted-foreground transition-transform group-hover:translate-x-1">→</span>
          </Link>
          <Link to="/browse/$category" params={{ category: "series" }} className={cardClass}>
            <span className={iconClass}><Clapperboard className="h-6 w-6" /></span><span className="min-w-0"><span className="block text-lg font-semibold text-foreground">Series</span><span className="mt-1 block text-sm text-muted-foreground">Find series and episodes.</span></span><span className="ml-auto text-xl text-muted-foreground transition-transform group-hover:translate-x-1">→</span>
          </Link>
          <Link to="/live" className={cardClass + " border-foreground/40 bg-secondary/40"}>
            <span className={iconClass}><Radio className="h-6 w-6" /></span><span className="min-w-0"><span className="block text-lg font-semibold text-foreground">Live TV</span><span className="mt-1 block text-sm text-muted-foreground">Open all available live channels.</span></span><span className="ml-auto text-xl text-muted-foreground transition-transform group-hover:translate-x-1">→</span>
          </Link>
          <Link to="/browse/$category" params={{ category: "sports" }} className={cardClass}>
            <span className={iconClass}><Trophy className="h-6 w-6" /></span><span className="min-w-0"><span className="block text-lg font-semibold text-foreground">PLUM Sport</span><span className="mt-1 block text-sm text-muted-foreground">Sports titles and available coverage.</span></span><span className="ml-auto text-xl text-muted-foreground transition-transform group-hover:translate-x-1">→</span>
          </Link>
          <Link to="/browse/$category" params={{ category: "african" }} className={cardClass}>
            <span className={iconClass}><Globe2 className="h-6 w-6" /></span><span className="min-w-0"><span className="block text-lg font-semibold text-foreground">African</span><span className="mt-1 block text-sm text-muted-foreground">African films and stories.</span></span><span className="ml-auto text-xl text-muted-foreground transition-transform group-hover:translate-x-1">→</span>
          </Link>
          <Link to="/browse/$category" params={{ category: "drama" }} className={cardClass}>
            <span className={iconClass}><Drama className="h-6 w-6" /></span><span className="min-w-0"><span className="block text-lg font-semibold text-foreground">Drama</span><span className="mt-1 block text-sm text-muted-foreground">Drama and local favourites.</span></span><span className="ml-auto text-xl text-muted-foreground transition-transform group-hover:translate-x-1">→</span>
          </Link>
          <Link to="/browse/$category" params={{ category: "shorts" }} className={cardClass}>
            <span className={iconClass}><PlaySquare className="h-6 w-6" /></span><span className="min-w-0"><span className="block text-lg font-semibold text-foreground">Shorts</span><span className="mt-1 block text-sm text-muted-foreground">Short-form entertainment.</span></span><span className="ml-auto text-xl text-muted-foreground transition-transform group-hover:translate-x-1">→</span>
          </Link>
        </div>
      </section>
    </PageShell>
  );
}
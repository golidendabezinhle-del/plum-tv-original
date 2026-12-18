import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Film, Loader2, RotateCcw, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Img } from "@/components/plum/Media";
import { useDetectSourceType } from "@/components/plum/admin/MediaField";
import { copyVideoImportPart, startVideoImport } from "@/lib/plum/import.functions";
import { listTermuxUnimportedMovies } from "@/lib/plum/admin.functions";
import { importUrlSchema } from "@/lib/plum/import-policy";
import type { Title } from "@/lib/plum/types";

type ImportState = "queued" | "importing" | "failed";
type ItemState = { status: ImportState; progress: number; error?: string };
const MAX_PARALLEL_IMPORTS = 5;

export function UnimportedMovies() {
  const qc = useQueryClient();
  const start = useServerFn(startVideoImport);
  const copy = useServerFn(copyVideoImportPart);
  const listTermux = useServerFn(listTermuxUnimportedMovies);
  const detect = useDetectSourceType();
  const [rights, setRights] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [states, setStates] = useState<Record<string, ItemState>>({});
  const queueRef = useRef<Title[]>([]);
  const activeRef = useRef(0);
  const queuedRef = useRef(new Set<string>());

  const { data: movies = [], isLoading, error } = useQuery({
    queryKey: ["admin", "unimported-movies"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("titles")
        .select("*")
        .eq("category", "movie")
        .eq("is_published", false)
        .not("video_url", "is", null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Title[];
    },
  });

  const { data: termuxMovies = [], isLoading: termuxLoading, error: termuxError } = useQuery({
    queryKey: ["admin", "termux-unimported-movies"],
    queryFn: () => listTermux(),
    retry: 1,
    refetchInterval: 30000,
  });
  const allMovies = [...movies, ...termuxMovies];

  const patch = (id: string, value: ItemState) =>
    setStates((current) => ({ ...current, [id]: value }));

  async function importMovie(movie: Title) {
    patch(movie.id, { status: "importing", progress: 0 });
    try {
      if (!movie.video_url) throw new Error("This movie has no video link to import.");
      const input = importUrlSchema.parse({ url: movie.video_url, rightsConfirmed: true });
      const transfer = await start({ data: input });
      let offset = 0;
      let permanentUrl: string | null = null;
      while (offset < transfer.size) {
        const result = await copy({ data: transfer });
        offset = result.offset;
        patch(movie.id, {
          status: "importing",
          progress: transfer.size ? Math.min(100, Math.floor((offset / transfer.size) * 100)) : 0,
        });
        if (result.complete && result.mediaUrl) {
          permanentUrl = result.mediaUrl;
          break;
        }
      }
      if (!permanentUrl) throw new Error("The transfer ended without a permanent video URL.");
      const sourceType = await detect(permanentUrl);
      if (movie.id.startsWith("termux-")) {
        const { error } = await supabase.from("titles").insert({
          title: movie.title,
          description: movie.description,
          category: "movie",
          genres: movie.genres,
          release_year: movie.release_year,
          poster_url: movie.poster_url,
          backdrop_url: movie.backdrop_url,
          video_url: permanentUrl,
          source_type: sourceType,
          is_published: true,
          is_african: movie.is_african,
          is_featured: false,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.from("titles").update({
          video_url: permanentUrl,
          source_type: sourceType,
          is_published: true,
        }).eq("id", movie.id);
        if (error) throw error;
      }
      setStates((current) => {
        const next = { ...current };
        delete next[movie.id];
        return next;
      });
      toast.success(`${movie.title} imported successfully.`);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin", "unimported-movies"] }),
        qc.invalidateQueries({ queryKey: ["admin", "termux-unimported-movies"] }),
        qc.invalidateQueries({ queryKey: ["admin", "titles"] }),
        qc.invalidateQueries({ queryKey: ["home"] }),
        qc.invalidateQueries({ queryKey: ["title"] }),
      ]);
    } catch (error) {
      patch(movie.id, {
        status: "failed",
        progress: 0,
        error: error instanceof Error ? error.message : "Import failed.",
      });
      toast.error(`Could not import ${movie.title}.`);
    } finally {
      activeRef.current -= 1;
      queuedRef.current.delete(movie.id);
      pumpQueue();
    }
  }

  function pumpQueue() {
    while (activeRef.current < MAX_PARALLEL_IMPORTS && queueRef.current.length) {
      const next = queueRef.current.shift()!;
      activeRef.current += 1;
      void importMovie(next);
    }
  }

  function enqueue(items: Title[]) {
    if (!rights) {
      toast.error("Confirm that you have permission to copy and stream these videos.");
      return;
    }
    const fresh = items.filter((movie) => !queuedRef.current.has(movie.id));
    if (!fresh.length) return;
    fresh.forEach((movie) => {
      queuedRef.current.add(movie.id);
      patch(movie.id, { status: "queued", progress: 0 });
      queueRef.current.push(movie);
    });
    pumpQueue();
  }

  const selectable = allMovies.filter((movie) => !queuedRef.current.has(movie.id));
  const allSelected = selectable.length > 0 && selectable.every((movie) => selected.includes(movie.id));

  return (
    <section className="mt-7 space-y-4 rounded-2xl border border-amber-500/25 bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-start gap-3">
        <div className="rounded-xl bg-amber-500/15 p-3 text-amber-300"><Film className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold">Unimported Movies</h2>
          <p className="text-sm text-muted-foreground">Movies saved in your catalogue that are still waiting to be copied into permanent PLUM TV storage.</p>
          <p className="mt-1 text-xs text-muted-foreground">{allMovies.length} waiting · Up to {MAX_PARALLEL_IMPORTS} imports run at once</p>
        </div>
        <Button type="button" size="sm" onClick={() => enqueue(allMovies)} disabled={!allMovies.length || !rights}>
          <Upload className="h-4 w-4" /> Import all
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/40 p-3">
        <div className="flex items-center gap-2">
          <Checkbox
            id="select-all-unimported"
            checked={allSelected}
            onCheckedChange={(checked) => setSelected(checked === true ? selectable.map((movie) => movie.id) : [])}
          />
          <Label htmlFor="select-all-unimported" className="text-sm">Select all available</Label>
          <span className="text-xs text-muted-foreground">{selected.length} selected</span>
        </div>
        <Button type="button" size="sm" variant="secondary" onClick={() => enqueue(allMovies.filter((movie) => selected.includes(movie.id)))} disabled={!selected.length || !rights}>
          <Upload className="h-4 w-4" /> Import selected
        </Button>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-background/40 p-3">
        <Checkbox id="unimported-rights" checked={rights} onCheckedChange={(checked) => setRights(checked === true)} />
        <Label htmlFor="unimported-rights" className="text-sm leading-5">I have permission to copy and stream these videos.</Label>
      </div>

      {(isLoading || termuxLoading) && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading unimported movies…</div>}
      {termuxError && <p className="text-sm text-destructive">Termux catalogue could not be loaded: {(termuxError as Error).message}</p>}
      {!termuxError && <p className="text-xs text-muted-foreground">Connected Termux catalogue: {termuxMovies.length} additional movies waiting.</p>}
      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
      {!isLoading && !termuxLoading && !error && !allMovies.length && (
        <div className="rounded-lg border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
          <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-emerald-500" />
          All saved movies have been imported.
        </div>
      )}

      <ul className="divide-y divide-border rounded-lg border border-border">
        {allMovies.map((movie) => {
          const state = states[movie.id];
          const isQueued = state?.status === "queued";
          const isImporting = state?.status === "importing";
          const isFailed = state?.status === "failed";
          return (
            <li key={movie.id} className="flex flex-wrap items-center gap-3 p-3">
              <Checkbox
                checked={selected.includes(movie.id)}
                disabled={queuedRef.current.has(movie.id)}
                onCheckedChange={(checked) => setSelected((current) => checked === true ? [...current, movie.id] : current.filter((id) => id !== movie.id))}
                aria-label={`Select ${movie.title}`}
              />
              <div className="relative h-16 w-11 shrink-0 overflow-hidden rounded">
                <Img src={movie.poster_url ?? movie.backdrop_url} alt={movie.title} className="absolute inset-0 h-full w-full" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{movie.title}</p>
                <p className="text-xs text-muted-foreground">{movie.release_year ?? "Year unknown"} · {isQueued ? "Waiting in queue" : isImporting ? `Importing · ${state.progress}%` : isFailed ? "Import failed" : "Not imported"}</p>
                {isImporting && <Progress value={state.progress} className="mt-2" />}
                {state?.error && <p className="mt-1 break-words text-xs text-destructive">{state.error}</p>}
              </div>
              {isImporting ? <Loader2 className="h-5 w-5 animate-spin text-primary" /> : isQueued ? <span className="text-xs text-muted-foreground">Queued</span> : (
                <Button type="button" size="sm" variant="secondary" onClick={() => enqueue([movie])} disabled={!rights}>
                  {isFailed ? <><RotateCcw className="h-4 w-4" /> Retry</> : <><Upload className="h-4 w-4" /> Import</>}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
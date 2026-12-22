import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Search, Star, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Img, Spinner } from "@/components/plum/Media";
import { CATEGORIES, CATEGORY_LABEL, type Category, type Title } from "@/lib/plum/types";
import { cn } from "@/lib/utils";
import { BulkMediaImport } from "@/components/plum/admin/BulkMediaImport";
import { BulkEpisodeImport } from "@/components/plum/admin/BulkEpisodeImport";
import { UnimportedMovies } from "@/components/plum/admin/UnimportedMovies";
import { ExternalSourceImport } from "@/components/plum/admin/ExternalSourceImport";
import { METADATA_OVERRIDES } from "@/lib/plum/metadata-overrides";
import { lookupTitleMetadata } from "@/lib/plum/metadata-lookup.functions";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({ meta: [
    { title: "Content library — PLUM TV Admin" },
    { name: "description", content: "Manage the PLUM TV catalogue and view counts." },
    { property: "og:title", content: "PLUM TV content library" },
    { property: "og:description", content: "Private PLUM TV catalogue management." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ContentList,
});

const adminTitlesKey = ["admin", "titles"] as const;


type PublicMetadata = {
  name?: string;
  title?: string;
  releaseInfo?: string;
  year?: number;
  poster?: string;
  background?: string;
  description?: string;
  genres?: string[];
};

function ContentList() {
  const qc = useQueryClient();
  const lookupMetadata = useServerFn(lookupTitleMetadata);
  const { data, isLoading, error } = useQuery({
    queryKey: adminTitlesKey,
    queryFn: async () => {
      const { data, error } = await supabase.from("titles").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const repairStarted = useRef(false);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    const priority = (title: string) => {
      const value = title.trim().toLowerCase();
      if (value.startsWith("uzalo")) return 0;
      if (value.startsWith("generations")) return 1;
      if (value.startsWith("skeem saam") || value.startsWith("skeem sa")) return 2;
      return 3;
    };
    return (data ?? []).filter(
      (t) =>
        (!term || t.title.toLowerCase().includes(term) || t.genres.some((g) => g.toLowerCase().includes(term))) &&
        (cat === "all" || (cat === "african" ? t.is_african : t.category === cat)) &&
        (status === "all" ||
          (status === "published" && t.is_published) ||
          (status === "draft" && !t.is_published) ||
          (status === "featured" && t.is_featured)),
    ).sort((a, b) => priority(a.title) - priority(b.title) || b.created_at.localeCompare(a.created_at));
  }, [data, q, cat, status]);

  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Title> }) => {
      const { error } = await supabase.from("titles").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: adminTitlesKey });
      qc.invalidateQueries({ queryKey: ["home"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const repairMetadata = useMutation({
    mutationFn: async () => {
      const { data: rows, error } = await supabase
        .from("titles")
        .select("id,title,category,description,release_year,genres,poster_url,backdrop_url");
      if (error) throw error;
      let updated = 0;
      let lookedUp = 0;
      let unmatched = 0;
      for (let index = 0; index < (rows ?? []).length; index += 4) {
        const batch = (rows ?? []).slice(index, index + 4);
        const outcomes = await Promise.all(batch.map(async (row) => {
          const override = METADATA_OVERRIDES[row.id];
          const patch: Partial<Title> = {};
          if (override) {
            if (override.title && row.title !== override.title) patch.title = override.title;
            if ((override.forceDescription || !row.description?.trim() || /^watch .+ on plum tv\.?$/i.test(row.description.trim())) && override.description) patch.description = override.description;
            if (row.release_year === null && override.release_year !== undefined && override.release_year !== null) patch.release_year = override.release_year;
            const mergedGenres = [...new Set([...(row.genres ?? []), ...(override.genres ?? [])])];
            if (mergedGenres.length !== (row.genres ?? []).length) patch.genres = mergedGenres;
            if ((!row.poster_url?.trim() || override.forcePoster) && override.poster_url) patch.poster_url = override.poster_url;
            if ((!row.backdrop_url?.trim() || override.forcePoster) && override.backdrop_url) patch.backdrop_url = override.backdrop_url;
          }
          const needsLookup = !row.release_year || !row.genres?.length || !row.poster_url?.trim() || !row.backdrop_url?.trim() ||
            !row.description?.trim() || /^watch .+ on plum tv\.?$/i.test(row.description.trim());
          let matched = false;
          if (needsLookup && !override) {
            const lookupResult = await lookupMetadata({ data: { url: `https://www.imdb.com/find/?q=${encodeURIComponent(row.title)}` } });
            const candidate = lookupResult.meta as PublicMetadata | null;
            if (candidate) {
              matched = true;
              const candidateYear = Number(String(candidate.releaseInfo || candidate.year || "").match(/\d{4}/)?.[0] || 0);
              if (!row.release_year && candidateYear) patch.release_year = candidateYear;
              if ((!row.description?.trim() || /^watch .+ on plum tv\.?$/i.test(row.description.trim())) && candidate.description) patch.description = candidate.description;
              if (!row.genres?.length && candidate.genres?.length) patch.genres = candidate.genres;
              if (!row.poster_url?.trim() && candidate.poster) patch.poster_url = candidate.poster;
              if (!row.backdrop_url?.trim() && candidate.background) patch.backdrop_url = candidate.background;
            }
          }
          return { id: row.id, patch, needsLookup, matched };
        }));
        for (const outcome of outcomes) {
          if (outcome.needsLookup) lookedUp += 1;
          if (outcome.needsLookup && !outcome.matched && Object.keys(outcome.patch).length === 0) unmatched += 1;
          if (Object.keys(outcome.patch).length === 0) continue;
          const { error: updateError } = await supabase.from("titles").update(outcome.patch).eq("id", outcome.id);
          if (updateError) throw updateError;
          updated += 1;
        }
      }
      return { updated, checked: rows?.length ?? 0, lookedUp, unmatched };
    },
    onSuccess: ({ updated, checked, lookedUp, unmatched }) => {
      toast.success(`Metadata repair complete: ${updated} titles updated; ${lookedUp} checked against the metadata catalogue.`);
      if (unmatched) console.info(`PLUM metadata: ${unmatched} titles need a manual/alternate-source match.`);
      qc.invalidateQueries({ queryKey: adminTitlesKey });
      qc.invalidateQueries({ queryKey: ["home"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  useEffect(() => {
    if (!data || repairStarted.current) return;
    repairStarted.current = true;
    repairMetadata.mutate();
  }, [data, repairMetadata.mutate]);

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("titles").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: adminTitlesKey });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl">Content</h1>
          <p className="text-sm text-muted-foreground">{data?.length ?? 0} titles in the library</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => repairMetadata.mutate()}
            disabled={repairMetadata.isPending}
          >
            {repairMetadata.isPending ? "Repairing metadata…" : "Repair missing metadata"}
          </Button>
          <Button asChild>
            <Link to="/admin/titles/$id" params={{ id: "new" }}>
              <Plus className="h-4 w-4" /> Add title
            </Link>
          </Button>
        </div>
      </div>

      <UnimportedMovies />

      <ExternalSourceImport />

      <BulkEpisodeImport />

      <BulkMediaImport />

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search titles or genres" className="pl-9" aria-label="Search content" />
        </div>
        <Select value={cat} onValueChange={setCat}>
          <SelectTrigger className="sm:w-44" aria-label="Category filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </SelectItem>
            ))}
            <SelectItem value="african">African</SelectItem>
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="sm:w-40" aria-label="Status filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any status</SelectItem>
            <SelectItem value="published">Published</SelectItem>
            <SelectItem value="draft">Unpublished</SelectItem>
            <SelectItem value="featured">Featured</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="mt-6">
        {isLoading && <Spinner className="mx-auto" />}
        {error && <p className="text-destructive">{(error as Error).message}</p>}
        {!isLoading && !list.length && (
          <div className="rounded-lg border border-dashed border-border py-16 text-center text-muted-foreground">
            {data?.length ? "No titles match these filters." : "No titles yet. Add your first movie or series."}
          </div>
        )}
        <ul className="divide-y divide-border rounded-lg border border-border">
          {list.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="relative h-16 w-11 shrink-0 overflow-hidden rounded">
                <Img src={t.poster_url ?? t.backdrop_url} alt={t.title} className="absolute inset-0 h-full w-full" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{t.title}</p>
                <p className="text-xs text-muted-foreground">
                  {CATEGORY_LABEL[t.category as Category]}
                  {t.is_african ? " · African" : ""}
                  {t.release_year ? ` · ${t.release_year}` : ""} · {t.views} views
                  {!t.video_url && t.category !== "series" ? " · no video" : ""}
                </p>
              </div>
              <button
                onClick={() => update.mutate({ id: t.id, patch: { is_featured: !t.is_featured } })}
                className={cn("rounded p-2", t.is_featured ? "text-foreground" : "text-muted-foreground/50 hover:text-foreground")}
                aria-label={t.is_featured ? "Remove from homepage banner" : "Feature on homepage banner"}
                title="Feature on homepage"
              >
                <Star className={cn("h-5 w-5", t.is_featured && "fill-current")} />
              </button>
              <div className="flex flex-col items-end gap-1">
                {!t.is_published && t.description?.startsWith("Recorded from ") && (
                  <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-600">Recording · pending approval</span>
                )}
                {!t.is_published && t.description?.startsWith("Recorded from ") ? (
                  <Button size="sm" onClick={() => update.mutate({ id: t.id, patch: { is_published: true } })} disabled={update.isPending}>
                    Approve & publish
                  </Button>
                ) : (
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Switch checked={t.is_published} onCheckedChange={(v) => update.mutate({ id: t.id, patch: { is_published: v } })} aria-label="Published" />
                    {t.is_published ? "Published" : "Hidden"}
                  </label>
                )}
              </div>
              <Button variant="ghost" size="icon" asChild>
                <Link to="/admin/titles/$id" params={{ id: t.id }} aria-label={`Edit ${t.title}`}>
                  <Pencil className="h-4 w-4" />
                </Link>
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label={`Delete ${t.title}`}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete "{t.title}"?</AlertDialogTitle>
                    <AlertDialogDescription>This removes the title and all its episodes from PLUM TV. It can't be undone.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => remove.mutate(t.id)}>Delete</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
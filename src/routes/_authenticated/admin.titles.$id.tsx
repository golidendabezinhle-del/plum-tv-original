import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/plum/Media";
import { MediaField, useDetectSourceType } from "@/components/plum/admin/MediaField";
import { CATEGORIES, CATEGORY_LABEL, type Episode, type Title } from "@/lib/plum/types";

export const Route = createFileRoute("/_authenticated/admin/titles/$id")({
  head: () => ({ meta: [
    { title: "Edit content — PLUM TV" },
    { name: "description", content: "Manage PLUM TV movies, series, episodes and stored videos." },
    { property: "og:title", content: "PLUM TV content editor" },
    { property: "og:description", content: "Manage the PLUM TV video library." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: TitleEditor,
});

type Form = {
  title: string;
  description: string;
  category: string;
  genres: string;
  release_year: string;
  poster_url: string;
  backdrop_url: string;
  video_url: string;
  subtitle_url: string;
  is_african: boolean;
  is_featured: boolean;
  is_published: boolean;
};

const EMPTY: Form = {
  title: "",
  description: "",
  category: "movie",
  genres: "",
  release_year: "",
  poster_url: "",
  backdrop_url: "",
  video_url: "",
  subtitle_url: "",
  is_african: false,
  is_featured: false,
  is_published: true,
};

function toForm(t: Title): Form {
  return {
    title: t.title,
    description: t.description,
    category: t.category,
    genres: t.genres.join(", "),
    release_year: t.release_year ? String(t.release_year) : "",
    poster_url: t.poster_url ?? "",
    backdrop_url: t.backdrop_url ?? "",
    video_url: t.video_url ?? "",
    subtitle_url: t.subtitle_url ?? "",
    is_african: t.is_african,
    is_featured: t.is_featured,
    is_published: t.is_published,
  };
}

function TitleEditor() {
  const { id } = Route.useParams();
  const isNew = id === "new";
  const navigate = useNavigate();
  const qc = useQueryClient();
  const detect = useDetectSourceType();

  const { data: existing, isLoading } = useQuery({
    queryKey: ["admin", "title", id],
    enabled: !isNew,
    queryFn: async () => {
      const { data, error } = await supabase.from("titles").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [form, setForm] = useState<Form>(EMPTY);
  const [importBusy, setImportBusy] = useState(false);
  useEffect(() => {
    if (existing) setForm(toForm(existing));
  }, [existing]);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = useMutation({
    mutationFn: async () => {
      if (importBusy) throw new Error("Finish or cancel the video import before saving.");
      if (!form.title.trim()) throw new Error("Add a title.");
      const year = form.release_year ? parseInt(form.release_year, 10) : null;
      if (year !== null && (isNaN(year) || year < 1880 || year > 2100)) throw new Error("Release year looks wrong.");
      const video = form.video_url.trim();
      const changedVideo = !existing || existing.video_url !== video;
      const row = {
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        genres: form.genres
          .split(",")
          .map((g) => g.trim())
          .filter(Boolean),
        release_year: year,
        poster_url: form.poster_url.trim() || null,
        backdrop_url: form.backdrop_url.trim() || null,
        video_url: video || null,
        subtitle_url: form.subtitle_url.trim() || null,
        is_african: form.is_african,
        is_featured: form.is_featured,
        is_published: form.is_published,
        ...(changedVideo ? { source_type: video ? await detect(video) : null } : {}),
      };
      if (isNew) {
        const { data, error } = await supabase.from("titles").insert(row).select("id").single();
        if (error) throw error;
        return data.id;
      }
      const { error } = await supabase.from("titles").update(row).eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: (newId) => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["admin"] });
      qc.invalidateQueries({ queryKey: ["home"] });
      qc.invalidateQueries({ queryKey: ["title", newId] });
      if (isNew) navigate({ to: "/admin/titles/$id", params: { id: newId }, replace: true });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (!isNew && isLoading) return <Spinner className="mx-auto mt-20" />;
  if (!isNew && !existing) return <p className="text-muted-foreground">This title no longer exists.</p>;
  const isSeries = form.category === "series";

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> All content
      </Link>
      <h1 className="mt-2 font-display text-4xl">{isNew ? "Add title" : `Edit: ${existing?.title}`}</h1>

      <form
        className="mt-6 space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <section className="space-y-4 rounded-lg border border-border bg-card p-5">
          <div className="space-y-2">
            <Label htmlFor="t-title">Title</Label>
            <Input id="t-title" required value={form.title} onChange={(e) => set("title", e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="t-desc">Description</Label>
            <Textarea id="t-desc" rows={4} value={form.description} onChange={(e) => set("description", e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={form.category} onValueChange={(v) => set("category", v)}>
                <SelectTrigger aria-label="Category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {CATEGORY_LABEL[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="t-year">Release year</Label>
              <Input id="t-year" inputMode="numeric" value={form.release_year} onChange={(e) => set("release_year", e.target.value.replace(/\D/g, "").slice(0, 4))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="t-genres">Genres</Label>
              <Input id="t-genres" placeholder="Action, Comedy" value={form.genres} onChange={(e) => set("genres", e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap gap-6 pt-1">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={form.is_african} onCheckedChange={(v) => set("is_african", v)} /> African title
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={form.is_featured} onCheckedChange={(v) => set("is_featured", v)} /> Feature on homepage
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={form.is_published} onCheckedChange={(v) => set("is_published", v)} /> Published
            </label>
          </div>
        </section>

        <section className="space-y-4 rounded-lg border border-border bg-card p-5">
          <h2 className="font-display text-2xl">Artwork</h2>
          <MediaField id="t-poster" label="Poster (portrait)" kind="image" value={form.poster_url} onChange={(v) => set("poster_url", v)} />
          <MediaField id="t-backdrop" label="Banner / thumbnail (landscape)" kind="image" value={form.backdrop_url} onChange={(v) => set("backdrop_url", v)} hint="Used on the homepage banner and wide rows." />
        </section>

        {!isSeries && (
          <section className="space-y-4 rounded-lg border border-border bg-card p-5">
            <h2 className="font-display text-2xl">Video</h2>
            <MediaField
              id="t-video"
              label="Video link or file"
              kind="video"
              onBusyChange={setImportBusy}
              value={form.video_url}
              onChange={(v) => set("video_url", v)}
              hint="MP4, Cloudflare R2 links, HLS (.m3u8), YouTube/Vimeo, PLUM TV /live/... links, or upload from your device."
            />
            <MediaField id="t-subs" label="Subtitles (optional)" kind="subtitle" value={form.subtitle_url} onChange={(v) => set("subtitle_url", v)} hint=".vtt or .srt" />
          </section>
        )}

        <div className="flex gap-3">
          <Button type="submit" disabled={save.isPending || importBusy}>
            {save.isPending ? "Saving…" : isNew ? "Create title" : "Save changes"}
          </Button>
          {!isNew && (
            <Button variant="secondary" asChild>
              <Link to="/title/$id" params={{ id }}>
                View on site
              </Link>
            </Button>
          )}
        </div>
      </form>

      {isSeries && (isNew ? <p className="mt-8 text-sm text-muted-foreground">Create the series first, then add episodes here.</p> : <EpisodesManager titleId={id} />)}
    </div>
  );
}

type EpForm = { id?: string; season: string; episode_number: string; name: string; description: string; video_url: string; thumbnail_url: string; subtitle_url: string };

function EpisodesManager({ titleId }: { titleId: string }) {
  const qc = useQueryClient();
  const detect = useDetectSourceType();
  const key = ["admin", "episodes", titleId];
  const { data: episodes, isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.from("episodes").select("*").eq("title_id", titleId).order("season").order("episode_number");
      if (error) throw error;
      return data;
    },
  });
  const [edit, setEdit] = useState<EpForm | null>(null);
  const [importBusy, setImportBusy] = useState(false);

  const openNew = () => {
    const last = episodes?.[episodes.length - 1];
    setEdit({
      season: String(last?.season ?? 1),
      episode_number: String((last?.episode_number ?? 0) + 1),
      name: "",
      description: "",
      video_url: "",
      thumbnail_url: "",
      subtitle_url: "",
    });
  };
  const openEdit = (e: Episode) =>
    setEdit({
      id: e.id,
      season: String(e.season),
      episode_number: String(e.episode_number),
      name: e.name,
      description: e.description,
      video_url: e.video_url,
      thumbnail_url: e.thumbnail_url ?? "",
      subtitle_url: e.subtitle_url ?? "",
    });

  const save = useMutation({
    mutationFn: async (f: EpForm) => {
      if (importBusy) throw new Error("Finish or cancel the video import before saving.");
      if (!f.video_url.trim()) throw new Error("Add a video link or upload a file.");
      const prev = episodes?.find((e) => e.id === f.id);
      const video = f.video_url.trim();
      const row = {
        title_id: titleId,
        season: Math.max(1, parseInt(f.season, 10) || 1),
        episode_number: Math.max(1, parseInt(f.episode_number, 10) || 1),
        name: f.name.trim(),
        description: f.description.trim(),
        video_url: video,
        thumbnail_url: f.thumbnail_url.trim() || null,
        subtitle_url: f.subtitle_url.trim() || null,
        ...(prev?.video_url !== video ? { source_type: await detect(video) } : {}),
      };
      const { error } = f.id ? await supabase.from("episodes").update(row).eq("id", f.id) : await supabase.from("episodes").insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Episode saved");
      setEdit(null);
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: ["title", titleId] });
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("episodes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <section className="mt-8 rounded-lg border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl">Episodes</h2>
        <Button size="sm" onClick={openNew}>
          <Plus className="h-4 w-4" /> Add episode
        </Button>
      </div>
      {isLoading ? (
        <Spinner className="mx-auto mt-6" />
      ) : episodes?.length ? (
        <ul className="mt-4 divide-y divide-border">
          {episodes.map((e) => (
            <li key={e.id} className="flex items-center gap-3 py-2">
              <span className="w-16 text-xs font-semibold text-muted-foreground">
                S{e.season} E{e.episode_number}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm">{e.name || `Episode ${e.episode_number}`}</span>
              <Button variant="ghost" size="icon" onClick={() => openEdit(e)} aria-label="Edit episode">
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Delete episode"
                onClick={() => {
                  if (confirm(`Delete S${e.season} E${e.episode_number}?`)) remove.mutate(e.id);
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">No episodes yet.</p>
      )}

      <Dialog open={!!edit} onOpenChange={(o) => { if (!o && !importBusy) setEdit(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{edit?.id ? "Edit episode" : "Add episode"}</DialogTitle>
          </DialogHeader>
          {edit && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate(edit);
              }}
            >
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="ep-season">Season</Label>
                  <Input id="ep-season" inputMode="numeric" value={edit.season} onChange={(e) => setEdit({ ...edit, season: e.target.value.replace(/\D/g, "") })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ep-num">Episode</Label>
                  <Input id="ep-num" inputMode="numeric" value={edit.episode_number} onChange={(e) => setEdit({ ...edit, episode_number: e.target.value.replace(/\D/g, "") })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="ep-name">Episode title</Label>
                <Input id="ep-name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ep-desc">Description</Label>
                <Textarea id="ep-desc" rows={3} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
              </div>
              <MediaField id="ep-video" label="Video link or file" kind="video" onBusyChange={setImportBusy} value={edit.video_url} onChange={(v) => setEdit((f) => (f ? { ...f, video_url: v } : f))} />
              <MediaField id="ep-thumb" label="Thumbnail (optional)" kind="image" value={edit.thumbnail_url} onChange={(v) => setEdit((f) => (f ? { ...f, thumbnail_url: v } : f))} />
              <MediaField id="ep-subs" label="Subtitles (optional)" kind="subtitle" value={edit.subtitle_url} onChange={(v) => setEdit((f) => (f ? { ...f, subtitle_url: v } : f))} />
              <DialogFooter>
                <Button type="button" variant="secondary" disabled={importBusy} onClick={() => setEdit(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={save.isPending || importBusy}>
                  {save.isPending ? "Saving…" : "Save episode"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
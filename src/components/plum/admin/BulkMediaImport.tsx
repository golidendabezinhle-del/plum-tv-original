import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Upload, Loader2, HardDriveDownload, Film, ListVideo, X, CheckCircle2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { startVideoImport, copyVideoImportPart } from "@/lib/plum/import.functions";
import { importUrlSchema } from "@/lib/plum/import-policy";
import { useDetectSourceType } from "@/components/plum/admin/MediaField";
import { uploadMedia } from "@/lib/plum/upload";

type Mode = "movies" | "episodes";
type Draft = { key: string; title: string; description: string; url: string };
type SavedItem = {
  id: string;
  title: string;
  description: string;
  url: string;
  recordType: Mode;
  status: "saved" | "queued" | "importing" | "complete" | "failed";
  progress: number;
  error?: string | undefined;
};

const newDraft = (): Draft => ({ key: crypto.randomUUID(), title: "", description: "", url: "" });
const MAX_PARALLEL_IMPORTS = 5;

export function BulkMediaImport() {
  const qc = useQueryClient();
  const detect = useDetectSourceType();
  const start = useServerFn(startVideoImport);
  const copy = useServerFn(copyVideoImportPart);
  const [mode, setMode] = useState<Mode>("movies");
  const [seriesId, setSeriesId] = useState("");
  const [season, setSeason] = useState("1");
  const [drafts, setDrafts] = useState<Draft[]>([newDraft()]);
  const [files, setFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [savedItems, setSavedItems] = useState<SavedItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [rights, setRights] = useState(false);
  const pendingRef = useRef<SavedItem[]>([]);
  const runningRef = useRef(new Set<string>());

  const { data: series = [] } = useQuery({
    queryKey: ["admin", "series-for-bulk-import"],
    queryFn: async () => {
      const { data, error } = await supabase.from("titles").select("id,title").eq("category", "series").order("title");
      if (error) throw error;
      return data;
    },
  });

  const patchItem = (id: string, patch: Partial<SavedItem>) => {
    setSavedItems((items) => items.map((item) => item.id === id ? { ...item, ...patch } : item));
  };

  async function runImport(item: SavedItem): Promise<void> {
    runningRef.current.add(item.id);
    patchItem(item.id, { status: "importing", progress: 0, error: undefined });
    try {
      const input = importUrlSchema.parse({ url: item.url, rightsConfirmed: true });
      const transfer = await start({ data: input });
      let offset = 0;
      let permanentUrl: string | null = null;

      while (offset < transfer.size) {
        const result = await copy({ data: transfer });
        offset = result.offset;
        patchItem(item.id, {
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
      if (item.recordType === "movies") {
        const { error } = await supabase.from("titles").update({
          video_url: permanentUrl,
          source_type: sourceType,
          is_published: true,
        }).eq("id", item.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("episodes").update({
          video_url: permanentUrl,
          source_type: sourceType,
        }).eq("id", item.id);
        if (error) throw error;
      }
      patchItem(item.id, { status: "complete", progress: 100 });
      void Promise.all([
        qc.invalidateQueries({ queryKey: ["admin"] }),
        qc.invalidateQueries({ queryKey: ["home"] }),
        qc.invalidateQueries({ queryKey: ["title"] }),
      ]);
      toast.success(`${item.title} is now in permanent PLUM TV storage.`);
    } catch (error) {
      patchItem(item.id, { status: "failed", error: error instanceof Error ? error.message : "Import failed." });
      toast.error(`Could not import ${item.title}.`);
    } finally {
      runningRef.current.delete(item.id);
      const next = pendingRef.current.shift();
      if (next) void runImport(next);
    }
  }

  const queueImport = (item: SavedItem) => {
    if (!rights) {
      toast.error("Confirm that you have permission to copy and stream these videos.");
      return;
    }
    if (item.status === "complete" || item.status === "importing" || item.status === "queued") return;
    patchItem(item.id, { status: "queued", error: undefined });
    if (runningRef.current.size < MAX_PARALLEL_IMPORTS) {
      void runImport(item);
    } else {
      pendingRef.current.push(item);
    }
  };

  const saveEntries = async () => {
    const rows = drafts.filter((row) => row.title.trim() || row.url.trim() || row.description.trim());
    if (!rows.length && !files.length) {
      toast.error("Add a title and video link, or choose video files.");
      return;
    }
    if (rows.some((row) => !row.title.trim() || !row.url.trim())) {
      toast.error("Every link entry needs a title and a video link.");
      return;
    }
    if (rows.some((row) => {
      try { return new URL(row.url.trim()).protocol !== "https:"; }
      catch { return true; }
    })) {
      toast.error("Each video link must be a valid public HTTPS URL.");
      return;
    }
    if (mode === "episodes" && !seriesId) {
      toast.error("Choose the series for these episodes.");
      return;
    }

    setSaving(true);
    try {
      const uploadedFiles: Array<{ title: string; description: string; url: string; sourceType: string | null }> = await Promise.all(
        files.map(async (file) => {
          const url = await uploadMedia("videos", file);
          const title = file.name.replace(/\\.[^.]+$/, "").replace(/[._-]+/g, " ").trim() || file.name;
          return { title, description: "", url, sourceType: await detect(url) };
        }),
      );

      const saved: SavedItem[] = [];
      if (mode === "movies") {
        const entries = [
          ...rows.map((row) => ({ title: row.title.trim(), description: row.description.trim(), url: row.url.trim(), sourceType: null as string | null })),
          ...uploadedFiles,
        ];
        const titleRows = entries.map((row) => ({
          title: row.title,
          description: row.description,
          category: "movie",
          genres: [],
          release_year: null,
          video_url: row.url,
          source_type: row.sourceType,
          is_african: false,
          is_featured: false,
          is_published: uploadedFiles.some((file) => file.url === row.url),
        }));
        const { data, error } = await supabase.from("titles").insert(titleRows).select("id,title,description,video_url,is_published");
        if (error) throw error;
        for (const row of data ?? []) {
          const alreadyPermanent = row.is_published;
          saved.push({
            id: row.id, title: row.title, description: row.description, url: row.video_url ?? "",
            recordType: "movies", status: alreadyPermanent ? "complete" : "saved", progress: alreadyPermanent ? 100 : 0,
          });
        }
      } else {
        const seasonNumber = Math.max(1, Number.parseInt(season, 10) || 1);
        const { data: previousEpisodes, error: episodeLookupError } = await supabase
          .from("episodes")
          .select("episode_number")
          .eq("title_id", seriesId)
          .eq("season", seasonNumber)
          .order("episode_number", { ascending: false })
          .limit(1);
        if (episodeLookupError) throw episodeLookupError;
        const firstEpisode = (previousEpisodes?.[0]?.episode_number ?? 0) + 1;
        const entries = [
          ...rows.map((row) => ({ title: row.title.trim(), description: row.description.trim(), url: row.url.trim(), sourceType: null as string | null })),
          ...uploadedFiles,
        ];
        const episodeRows = entries.map((row, index) => ({
          title_id: seriesId,
          season: seasonNumber,
          episode_number: firstEpisode + index,
          name: row.title,
          description: row.description,
          video_url: row.url,
          source_type: row.sourceType,
        }));
        const { data, error } = await supabase.from("episodes").insert(episodeRows).select("id,name,description,video_url,source_type");
        if (error) throw error;
        for (const row of data ?? []) {
          const alreadyPermanent = uploadedFiles.some((file) => file.url === row.video_url);
          saved.push({
            id: row.id, title: row.name, description: row.description, url: row.video_url,
            recordType: "episodes", status: alreadyPermanent ? "complete" : "saved", progress: alreadyPermanent ? 100 : 0,
          });
        }
      }

      setSavedItems((items) => [...saved, ...items]);
      setDrafts([newDraft()]);
      setFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast.success(`Saved ${saved.length} catalogue entr${saved.length === 1 ? "y" : "ies"}. You can import each video whenever you are ready.`);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin"] }),
        qc.invalidateQueries({ queryKey: ["home"] }),
        qc.invalidateQueries({ queryKey: ["title", seriesId] }),
      ]);
    } catch (error) {
      toast.error("Could not save entries: " + (error instanceof Error ? error.message : "Unknown error"));
    } finally {
      setSaving(false);
    }
  };

  const importAll = () => {
    if (!rights) {
      toast.error("Confirm that you have permission to copy and stream these videos.");
      return;
    }
    savedItems.filter((item) => item.status === "saved" || item.status === "failed").forEach(queueImport);
  };

  return (
    <section className="mt-7 space-y-5 rounded-2xl border border-purple-500/25 bg-gradient-to-br from-purple-950/35 via-card to-card p-4 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-purple-500/15 p-3 text-purple-300"><HardDriveDownload className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold">Permanent video import queue</h2>
          <p className="text-sm text-muted-foreground">Save movie or episode details first, then import each video to permanent storage. Up to five transfers run at the same time, so you can keep adding titles while imports continue.</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Content type</Label>
          <Select value={mode} onValueChange={(value) => setMode(value as Mode)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="movies"><span className="flex items-center gap-2"><Film className="h-4 w-4" /> Movies</span></SelectItem>
              <SelectItem value="episodes"><span className="flex items-center gap-2"><ListVideo className="h-4 w-4" /> Series episodes</span></SelectItem>
            </SelectContent>
          </Select>
        </div>
        {mode === "episodes" && (
          <>
            <div className="space-y-2">
              <Label>Series</Label>
              <Select value={seriesId} onValueChange={setSeriesId}>
                <SelectTrigger><SelectValue placeholder="Choose a series" /></SelectTrigger>
                <SelectContent>{series.map((item) => <SelectItem key={item.id} value={item.id}>{item.title}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Season number</Label>
              <Input inputMode="numeric" value={season} onChange={(event) => setSeason(event.target.value.replace(/\D/g, "").slice(0, 3))} />
            </div>
          </>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Label>Add titles and video links</Label>
          <Button type="button" size="sm" variant="outline" onClick={() => setDrafts((items) => [...items, newDraft()])}>
            <Plus className="h-4 w-4" /> Add another
          </Button>
        </div>
        {drafts.map((row, index) => (
          <div key={row.key} className="space-y-3 rounded-xl border border-border/70 bg-background/45 p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">{mode === "movies" ? "Movie" : "Episode"} {index + 1}</p>
              {drafts.length > 1 && <Button type="button" size="icon" variant="ghost" aria-label="Remove entry" onClick={() => setDrafts((items) => items.filter((item) => item.key !== row.key))}><X className="h-4 w-4" /></Button>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`entry-title-${row.key}`}>{mode === "movies" ? "Movie title" : "Episode title"}</Label>
              <Input id={`entry-title-${row.key}`} value={row.title} placeholder="Enter title" onChange={(event) => setDrafts((items) => items.map((item) => item.key === row.key ? { ...item, title: event.target.value } : item))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`entry-description-${row.key}`}>Details / description</Label>
              <Textarea id={`entry-description-${row.key}`} rows={2} value={row.description} placeholder="Add a short description (optional)" onChange={(event) => setDrafts((items) => items.map((item) => item.key === row.key ? { ...item, description: event.target.value } : item))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`entry-url-${row.key}`}>Video link</Label>
              <Input id={`entry-url-${row.key}`} type="url" inputMode="url" value={row.url} placeholder="https://…/video.mp4" onChange={(event) => setDrafts((items) => items.map((item) => item.key === row.key ? { ...item, url: event.target.value } : item))} />
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-2 rounded-xl border border-border/70 bg-background/35 p-3">
        <Label htmlFor="bulk-video-files">Or upload video files directly</Label>
        <Input ref={fileInputRef} id="bulk-video-files" type="file" accept="video/*,.mkv,.mov,.m4v" multiple disabled={saving} onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />
        {files.length > 0 && <p className="text-xs text-muted-foreground">{files.length} file(s) selected. These upload directly to permanent storage.</p>}
      </div>

      <Button type="button" onClick={() => void saveEntries()} disabled={saving || (mode === "episodes" && !seriesId)}>
        {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving entries…</> : <><CheckCircle2 className="h-4 w-4" /> Save entries to catalogue</>}
      </Button>

      {savedItems.length > 0 && (
        <div className="space-y-3 border-t border-border/70 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h3 className="font-semibold">Saved videos</h3><p className="text-xs text-muted-foreground">You can start another import without waiting for the previous one.</p></div>
            <Button type="button" size="sm" variant="secondary" onClick={importAll} disabled={!savedItems.some((item) => item.status === "saved" || item.status === "failed")}>
              <Upload className="h-4 w-4" /> Import all waiting
            </Button>
          </div>
          <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-background/50 p-3">
            <Checkbox id="permanent-import-rights" checked={rights} onCheckedChange={(checked) => setRights(checked === true)} />
            <Label htmlFor="permanent-import-rights" className="text-sm leading-5">I have permission to copy and stream these videos.</Label>
          </div>
          <div className="space-y-2">
            {savedItems.map((item) => (
              <div key={item.id} className="space-y-2 rounded-lg border border-border/70 bg-background/40 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{item.title}</p><p className="text-xs text-muted-foreground">{item.recordType === "movies" ? "Movie" : "Episode"} · {item.status === "saved" ? "Saved — not imported" : item.status === "queued" ? "Waiting in queue" : item.status === "importing" ? `Importing · ${item.progress}%` : item.status === "complete" ? "Permanent video ready" : "Import failed"}</p></div>
                  {item.status === "complete" ? <CheckCircle2 className="h-5 w-5 text-emerald-500" /> : item.status === "importing" ? <Loader2 className="h-5 w-5 animate-spin text-primary" /> : <Button type="button" size="sm" variant="secondary" disabled={item.status === "queued"} onClick={() => queueImport(item)}>{item.status === "failed" ? <><RotateCcw className="h-4 w-4" /> Retry</> : <><Upload className="h-4 w-4" /> Import to permanent</>}</Button>}
                </div>
                {item.status === "importing" && <Progress value={item.progress} />}
                {item.error && <p className="break-words text-xs text-destructive">{item.error}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Imports accept direct downloadable MP4, WebM and MKV files up to 5 GB. The import queue continues while PLUM TV stays open; closing the browser or app can stop an active transfer.</p>
    </section>
  );
}
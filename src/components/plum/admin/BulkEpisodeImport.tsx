import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Film, Loader2, PlusCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDetectSourceType } from "@/components/plum/admin/MediaField";

const MAX_EPISODES_PER_IMPORT = 100;

type EpisodeDraft = { url: string; name: string; episode: number };

function episodeNameFromUrl(raw: string, fallback: number) {
  try {
    const url = new URL(raw);
    const filename = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() || "");
    const cleaned = filename
      .replace(/\.(mp4|mkv|webm|m3u8|mov|avi|m4v)$/i, "")
      .replace(/[._+]+/g, " ")
      .replace(/\b(480p|720p|1080p|2160p|x264|x265|webrip|web dl)\b/gi, " ")
      .replace(/\s+/g, " ").trim();
    return cleaned || `Episode ${fallback}`;
  } catch {
    return `Episode ${fallback}`;
  }
}

function parseEpisodeLines(raw: string, firstEpisode: number): EpisodeDraft[] {
  const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) throw new Error("Paste at least one episode link.");
  if (lines.length > MAX_EPISODES_PER_IMPORT) throw new Error(`You can add up to ${MAX_EPISODES_PER_IMPORT} episodes at once.`);
  const seen = new Set<string>();
  return lines.map((line, index) => {
    const [rawUrl, ...nameParts] = line.split("|");
    let url: URL;
    try { url = new URL((rawUrl ?? "").trim()); } catch { throw new Error(`Invalid link on line ${index + 1}.`); }
    
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.href.length > 8000) {
      throw new Error(`Line ${index + 1} must be a public HTTP or HTTPS link (maximum 8 KB).`);
    }
    if (seen.has(url.href)) throw new Error(`The same episode link appears more than once: line ${index + 1}.`);
    seen.add(url.href);
    const episode = firstEpisode + index;
    return { url: url.href, name: nameParts.join("|").trim() || episodeNameFromUrl(url.href, episode), episode };
  });
}

export function BulkEpisodeImport() {
  const qc = useQueryClient();
  const detectSourceType = useDetectSourceType();
  const [titleId, setTitleId] = useState("");
  const [season, setSeason] = useState("1");
  const [bulkText, setBulkText] = useState("");
  const [saving, setSaving] = useState(false);

  const { data: series = [], isLoading: seriesLoading } = useQuery({
    queryKey: ["admin", "series-for-episode-import"],
    queryFn: async () => {
      const { data, error } = await supabase.from("titles").select("id,title,release_year").eq("category", "series").order("title");
      if (error) throw error;
      return data;
    },
  });

  const { data: existingEpisodes = [] } = useQuery({
    queryKey: ["admin", "episodes-for-bulk-import", titleId],
    enabled: !!titleId,
    queryFn: async () => {
      const { data, error } = await supabase.from("episodes").select("season,episode_number,video_url").eq("title_id", titleId);
      if (error) throw error;
      return data;
    },
  });

  const seasonNumber = Math.max(1, Number.parseInt(season, 10) || 1);
  const firstEpisode = useMemo(() => existingEpisodes
    .filter((episode) => episode.season === seasonNumber)
    .reduce((max, episode) => Math.max(max, episode.episode_number), 0) + 1, [existingEpisodes, seasonNumber]);

  let drafts: EpisodeDraft[] = [];
  let parseError = "";
  try { if (bulkText.trim()) drafts = parseEpisodeLines(bulkText, firstEpisode); }
  catch (error) { parseError = error instanceof Error ? error.message : "Check the episode links."; }

  const saveAll = async () => {
    if (!titleId) { toast.error("Choose the series first."); return; }
    if (parseError || !drafts.length) { toast.error(parseError || "Paste episode links first."); return; }
    const existingUrls = new Set(existingEpisodes.map((episode) => episode.video_url));
    const duplicate = drafts.find((draft) => existingUrls.has(draft.url));
    if (duplicate) { toast.error(`This episode link is already saved: ${duplicate.name}`); return; }

    setSaving(true);
    try {
      const rows = [];
      for (let index = 0; index < drafts.length; index += 4) {
        const batch = drafts.slice(index, index + 4);
        const prepared = await Promise.all(batch.map(async (draft) => ({
          title_id: titleId,
          season: seasonNumber,
          episode_number: draft.episode,
          name: draft.name,
          description: "",
          video_url: draft.url,
          thumbnail_url: null,
          subtitle_url: null,
          source_type: await detectSourceType(draft.url),
        })));
        rows.push(...prepared);
      }
      const { data: savedEpisodes, error } = await supabase
        .from("episodes")
        .insert(rows)
        .select("id");
      if (error) throw error;
      if (!savedEpisodes || savedEpisodes.length !== rows.length) {
        throw new Error(`Only ${savedEpisodes?.length ?? 0} of ${rows.length} episodes were confirmed as saved. Refresh the series before retrying.`);
      }
      toast.success(`${savedEpisodes.length} episodes permanently saved to the series.`);
      setBulkText("");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin", "episodes-for-bulk-import", titleId] }),
        qc.invalidateQueries({ queryKey: ["admin", "episodes", titleId] }),
        qc.invalidateQueries({ queryKey: ["title", titleId] }),
      ]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save these episodes.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mt-5 space-y-4 rounded-2xl border border-primary/25 bg-card p-4 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-primary/15 p-3 text-primary"><Film className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold">Series Episodes Bulk Import</h2>
          <p className="text-sm text-muted-foreground">Choose a series, paste up to {MAX_EPISODES_PER_IMPORT} episode links, and add them to the selected season in one save.</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Series</Label>
          <Select value={titleId} onValueChange={setTitleId} disabled={seriesLoading || saving}>
            <SelectTrigger><SelectValue placeholder={seriesLoading ? "Loading series…" : "Choose a series"} /></SelectTrigger>
            <SelectContent>
              {series.map((item) => <SelectItem key={item.id} value={item.id}>{item.title}{item.release_year ? ` (${item.release_year})` : ""}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="bulk-episode-season">Season number</Label>
          <Input id="bulk-episode-season" inputMode="numeric" value={season} disabled={saving} onChange={(event) => setSeason(event.target.value.replace(/\D/g, "").slice(0, 3) || "1")} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="bulk-episode-links">Episode links — one per line</Label>
        <Textarea
          id="bulk-episode-links"
          rows={7}
          value={bulkText}
          disabled={saving}
          onChange={(event) => setBulkText(event.target.value)}
          placeholder={"https://cdn.example.com/series/s01e01.mp4\nhttps://cdn.example.com/series/s01e02.mp4\nhttps://cdn.example.com/series/s01e03.mp4"}
          className="font-mono text-xs"
        />
        <p className="text-xs text-muted-foreground">Optional: add a custom episode title after a vertical bar, for example: https://example.com/ep01.mp4 | The Beginning. Signed links are kept exactly as pasted.</p>
      </div>

      {bulkText.trim() && (
        <div className="space-y-2 rounded-xl border border-border p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">Import preview</p>
            <span className="text-xs text-muted-foreground">{drafts.length} episode{drafts.length === 1 ? "" : "s"}</span>
          </div>
          {parseError ? <p className="text-sm text-destructive">{parseError}</p> : drafts.slice(0, 8).map((draft) => (
            <div key={draft.url} className="flex items-center gap-2 text-sm">
              <span className="w-16 shrink-0 text-xs font-semibold text-muted-foreground">S{seasonNumber} E{draft.episode}</span>
              <span className="min-w-0 flex-1 truncate">{draft.name}</span>
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
            </div>
          ))}
          {!parseError && drafts.length > 8 && <p className="text-xs text-muted-foreground">And {drafts.length - 8} more episodes…</p>}
          {!parseError && <p className="text-xs text-muted-foreground">Numbering starts at episode {firstEpisode} for this season.</p>}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">Episodes are added to the chosen series, not listed as separate movies.</p>
        <Button type="button" onClick={() => void saveAll()} disabled={saving || !titleId || !drafts.length || !!parseError}>
          {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving episodes…</> : <><PlusCircle className="h-4 w-4" /> Save all episodes</>}
        </Button>
      </div>
    </section>
  );
      }
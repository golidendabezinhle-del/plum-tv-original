import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PhonePosterUpload } from "@/components/plum/admin/PhonePosterUpload";
import { addExternalSeriesToCatalog, scanGoogleDriveSeriesFolder } from "@/lib/plum/import.functions";

type FolderEpisode = { id: string; name: string; episodeNumber: number; videoUrl: string };

export function DriveSeriesFolderUpload() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [year, setYear] = useState("");
  const [poster, setPoster] = useState("");
  const [posterUrl, setPosterUrl] = useState("");
  const [folderUrl, setFolderUrl] = useState("");
  const [episodes, setEpisodes] = useState<FolderEpisode[]>([]);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);

  const scanFolder = async () => {
    if (!title.trim()) { toast.error("Enter the series title first."); return; }
    if (!/^https?:\/\//i.test(folderUrl.trim())) { toast.error("Paste a Google Drive folder link."); return; }
    setScanning(true);
    setEpisodes([]);
    try {
      const files = await scanGoogleDriveSeriesFolder({ data: { folderUrl: folderUrl.trim() } });
      setEpisodes(files);
      toast.success(`Found ${files.length} video episode(s). Check the order before saving.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not scan this Google Drive folder.");
    } finally { setScanning(false); }
  };

  const saveSeries = async () => {
    if (!title.trim()) { toast.error("Enter the series title."); return; }
    if (!episodes.length) { toast.error("Scan the Drive folder and check the episodes first."); return; }
    if (year && (!Number.isInteger(Number(year)) || Number(year) < 1880 || Number(year) > 2200)) { toast.error("Enter a valid release year."); return; }
    setSaving(true);
    try {
      const result = await addExternalSeriesToCatalog({ data: {
        title: title.trim(), description, releaseYear: year ? Number(year) : null,
        posterUrl: poster || posterUrl.trim() || null, backdropUrl: poster || posterUrl.trim() || null,
        genres: [], episodes: episodes.map((episode) => ({
          name: episode.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || `Episode ${episode.episodeNumber}`,
          videoUrl: episode.videoUrl,
        })),
      } });
      toast.success(`Series saved. ${result.episodesAdded} episode(s) added; ${result.episodesSkipped} duplicate(s) skipped.`);
      setEpisodes([]);
      setFolderUrl("");
      void queryClient.invalidateQueries();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the series.");
    } finally { setSaving(false); }
  };

  return (
    <section className="space-y-5 rounded-xl border border-border p-4 sm:p-6">
      <div>
        <h2 className="text-xl font-semibold">Upload a complete series folder</h2>
        <p className="mt-1 text-sm text-muted-foreground">Create one series, scan a shared Google Drive folder, review the episode order, then add every video as an episode under that series.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2"><Label>Series title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Enter series title" /></div>
        <div className="space-y-1"><Label>Release year</Label><Input type="number" min="1880" max="2200" value={year} onChange={(e) => setYear(e.target.value)} placeholder="2026" /></div>
        <div className="space-y-1 sm:col-span-2"><Label>Description</Label><Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Series description" /></div>
        <div className="space-y-2 sm:col-span-2"><Label>Series poster from your phone</Label><PhonePosterUpload value={poster} onChange={setPoster} id="plum-drive-series-folder-poster" /></div>
        <div className="space-y-1 sm:col-span-2"><Label>Or poster image URL</Label><Input value={posterUrl} onChange={(e) => setPosterUrl(e.target.value)} placeholder="https://example.com/poster.jpg" /></div>
        <div className="space-y-1 sm:col-span-2"><Label>Google Drive folder link</Label><Input value={folderUrl} onChange={(e) => { setFolderUrl(e.target.value); setEpisodes([]); }} placeholder="https://drive.google.com/drive/folders/..." /></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => void scanFolder()} disabled={scanning || saving}>{scanning ? "Scanning folder…" : "Scan folder and find episodes"}</Button>
        <p className="self-center text-xs text-muted-foreground">Share the folder as “Anyone with the link · Viewer”. Video files should be directly inside the folder.</p>
      </div>
      {episodes.length > 0 && (
        <div className="space-y-3 rounded-lg border border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">Episodes found</h3><span className="text-sm text-muted-foreground">{episodes.length} videos · Season 1</span></div>
          <ol className="max-h-64 space-y-2 overflow-y-auto text-sm">
            {episodes.map((episode) => <li key={episode.id} className="flex items-start gap-3"><span className="w-8 shrink-0 text-muted-foreground">E{String(episode.episodeNumber).padStart(2, "0")}</span><span className="break-all">{episode.name}</span></li>)}
          </ol>
          <p className="text-xs text-muted-foreground">Files are sorted by filename (natural number order). Each one will be saved as an episode, not as a movie.</p>
          <Button type="button" onClick={() => void saveSeries()} disabled={saving}>{saving ? "Adding series and episodes…" : `Create series and add ${episodes.length} episodes`}</Button>
        </div>
      )}
    </section>
  );
}

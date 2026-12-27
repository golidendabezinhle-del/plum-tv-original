import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addAdminEpisode, listAdminTitles } from "@/lib/plum/admin-catalog.functions";
import { addExternalVideoToCatalog } from "@/lib/plum/import.functions";
import { uploadFileToTermuxCloud } from "@/lib/plum/termux-cloud-upload";
import type { Title } from "@/lib/plum/types";

type UploadRow = { name: string; status: "waiting" | "uploading" | "saved" | "failed"; progress: number; error?: string };

function cleanName(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "").replace(/[._-]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Direct phone-file uploads go to Cloudzet 2.0 SD storage, never VCDN. */
export function UploadCentre() {
  const qc = useQueryClient();
  const addMovie = useServerFn(addExternalVideoToCatalog);
  const addEpisode = useServerFn(addAdminEpisode);
  const { data: titles = [] } = useQuery({ queryKey: ["admin", "titles"], queryFn: () => listAdminTitles() });
  const series = useMemo(() => (titles as Title[]).filter((title) => title.category === "series"), [titles]);
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<"movies" | "episodes">("movies");
  const [seriesId, setSeriesId] = useState("");
  const [season, setSeason] = useState("1");
  const [firstEpisode, setFirstEpisode] = useState("1");
  const [storage, setStorage] = useState<"internal" | "sd-card">("sd-card");
  const [cloudUrl, setCloudUrl] = useState("http://127.0.0.1:4173");
  const [rows, setRows] = useState<UploadRow[]>([]);
  const [busy, setBusy] = useState(false);

  const upload = async (): Promise<void> => {
    if (!files.length) { toast.error("Choose one or more videos from your phone first."); return; }
    if (mode === "episodes" && !seriesId) { toast.error("Choose the series these episodes belong to."); return; }
    const seasonNumber = Number(season);
    const episodeStart = Number(firstEpisode);
    if (mode === "episodes" && (!Number.isInteger(seasonNumber) || seasonNumber < 1 || !Number.isInteger(episodeStart) || episodeStart < 1 || episodeStart + files.length - 1 > 1000)) {
      toast.error("Enter a valid season and episode number range."); return;
    }
    const orderedFiles = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
    setBusy(true);
    setRows(orderedFiles.map((file) => ({ name: file.name, status: "waiting", progress: 0 })));
    try {
      let saved = 0;
      for (let index = 0; index < orderedFiles.length; index++) {
        const file = orderedFiles[index];
        if (!file) continue;
        const title = cleanName(file.name) || `Upload ${index + 1}`;
        setRows((current) => current.map((row, i) => i === index ? { ...row, status: "uploading", progress: 0 } : row));
        try {
          const uploaded = await uploadFileToTermuxCloud(file, {
            baseUrl: cloudUrl,
            storage,
            title,
            contentKind: mode === "movies" ? "movie" : "episode",
            onProgress: (percent) => setRows((current) => current.map((row, i) => i === index ? { ...row, progress: percent } : row)),
          });
          if (mode === "movies") {
            await addMovie({ data: { title, description: "", category: "movie", videoUrl: uploaded.playbackUrl, sourceType: "cloudzet" } });
          } else {
            await addEpisode({ data: { titleId: seriesId, season: seasonNumber, episodeNumber: episodeStart + index, name: title, videoUrl: uploaded.playbackUrl, sourceType: "termux" } });
          }
          saved++;
          setRows((current) => current.map((row, i) => i === index ? { ...row, status: "saved", progress: 100 } : row));
        } catch (error) {
          const message = error instanceof Error ? error.message : "Upload failed.";
          setRows((current) => current.map((row, i) => i === index ? { ...row, status: "failed", error: message } : row));
        }
      }
      void qc.invalidateQueries();
      if (saved) toast.success(`${saved} video(s) saved to Cloudzet ${storage === "internal" ? "internal storage" : "SD card"} and added to PLUM.`);
      if (saved < orderedFiles.length) toast.error(`${orderedFiles.length - saved} file(s) failed. See the list for details.`);
      if (saved === orderedFiles.length) setFiles([]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not start the bulk upload.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-primary/30 p-4 space-y-4">
      <div>
        <h3 className="font-semibold">PLUM Upload Centre</h3>
        <p className="mt-1 text-sm text-muted-foreground">Upload videos from Gallery, internal phone storage or external SD card. Cloudzet 2.0 saves the original files directly to the selected device folder. Neon stores catalogue details only; VCDN is used for external links only.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="plum-phone-bulk-mode">Upload type</Label>
          <select id="plum-phone-bulk-mode" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={mode} disabled={busy} onChange={(event) => setMode(event.target.value as "movies" | "episodes")}>
            <option value="movies">Multiple movies</option>
            <option value="episodes">Series episodes</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="plum-phone-storage">Save to</Label>
          <select id="plum-phone-storage" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={storage} disabled={busy} onChange={(event) => setStorage(event.target.value as "internal" | "sd-card")}>
            <option value="internal">Cloudzet 2.0 · Internal phone storage</option>
            <option value="sd-card">Cloudzet 2.0 · External SD card</option>
          </select>
          <p className="text-xs text-muted-foreground">Choose the matching destination folder in Cloudzet 2.0 before uploading.</p>
        </div>
        {mode === "episodes" && <>
          <div className="space-y-1">
            <Label htmlFor="plum-phone-series">Series</Label>
            <select id="plum-phone-series" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={seriesId} disabled={busy} onChange={(event) => setSeriesId(event.target.value)}>
              <option value="">Choose a series</option>
              {series.map((title) => <option key={title.id} value={title.id}>{title.title}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="plum-phone-season">Season number</Label>
            <Input id="plum-phone-season" type="number" min="1" max="100" value={season} disabled={busy} onChange={(event) => setSeason(event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="plum-phone-episode">Starting episode number</Label>
            <Input id="plum-phone-episode" type="number" min="1" max="1000" value={firstEpisode} disabled={busy} onChange={(event) => setFirstEpisode(event.target.value)} />
          </div>
        </>}
      </div>
      <div className="space-y-1">
        <Label htmlFor="plum-phone-cloud-url">Cloudzet Upload Centre address</Label>
        <Input id="plum-phone-cloud-url" value={cloudUrl} disabled={busy} onChange={(event) => setCloudUrl(event.target.value)} placeholder="http://127.0.0.1:4173" />
        <p className="text-xs text-muted-foreground">Default is Cloudzet 2.0 running on this phone. Open Cloudzet 2.0 and keep it running during uploads.</p>
      </div>
      <div className="space-y-1">
        <Label htmlFor="plum-phone-files">Choose videos · multiple files allowed</Label>
        <Input id="plum-phone-files" type="file" accept="video/*,.mkv,.m4v" multiple disabled={busy} onChange={(event) => { setFiles(Array.from(event.target.files ?? [])); setRows([]); }} />
        <p className="text-xs text-muted-foreground">{files.length ? `${files.length} video(s) selected` : "Choose files from Gallery, internal storage or SD card."} Files are sorted by filename before upload.</p>
      </div>
      <Button type="button" onClick={upload} disabled={busy || !files.length}>{busy ? "Uploading to phone storage…" : `Upload ${files.length || ""} video(s) to PLUM`}</Button>
      {rows.length > 0 && <div className="space-y-2" aria-live="polite">
        <h4 className="text-sm font-semibold">Batch progress</h4>
        {rows.map((row, index) => <div key={row.name + index} className="rounded-lg border border-border p-3">
          <div className="flex items-center justify-between gap-2 text-sm"><span className="min-w-0 truncate">{row.name}</span><span className="shrink-0 text-xs text-muted-foreground">{row.status === "saved" ? "Saved" : row.status === "failed" ? "Failed" : row.status === "uploading" ? (row.progress >= 99 ? "Saving to catalogue…" : `${row.progress}%`) : "Waiting"}</span></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${row.progress}%` }} /></div>
          {row.error && <p className="mt-1 text-xs text-destructive">{row.error}</p>}
        </div>)}
      </div>}
      <p className="text-xs text-muted-foreground">The original video file is saved by Cloudzet 2.0 on this phone's selected internal storage or SD card. Cloudzet saves the file details in its Neon catalogue, and PLUM saves its own catalogue record in Neon. Phone-file uploads do not run metadata scraping. Local playback links work on this phone while Cloudzet's Upload Centre is running; they are not public links for other devices.</p>
    </section>
  );
}

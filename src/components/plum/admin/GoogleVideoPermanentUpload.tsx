import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { addExternalSeriesToCatalog, listExternalSeriesForUpload } from "@/lib/plum/import.functions";

type ImportRow = { key: string; sourceUrl: string; title: string; status: "ready" | "uploading" | "uploaded" | "saved" | "failed"; driveUrl?: string | undefined; episodeNumber?: number | undefined; error?: string | undefined };

export function GoogleVideoPermanentUpload() {
  const queryClient = useQueryClient();
  const [links, setLinks] = useState("");
  const [seriesTitle, setSeriesTitle] = useState("");
  const [seriesId, setSeriesId] = useState("");
  const [seriesOptions, setSeriesOptions] = useState<Array<{ id: string; title: string; nextEpisodeNumber: number }>>([]);
  const [nextEpisodeNumber, setNextEpisodeNumber] = useState(1);
  const [description, setDescription] = useState("");
  const [year, setYear] = useState("");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [centreReady, setCentreReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([
      listExternalSeriesForUpload({ data: {} }),
      fetch("http://127.0.0.1:4173/api/health").then(response => response.json()),
    ]).then(([series, health]) => {
      if (!active) return;
      setSeriesOptions(series);
      setCentreReady(health?.status === "running" && health?.integrations?.googleDrive === true);
    }).catch(() => { if (active) setCentreReady(false); }).finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, []);

  const prepare = () => {
    const urls = [...new Set(links.split(/\r?\n/).map(value => value.trim()).filter(Boolean))];
    if (!urls.length) { toast.error("Paste at least one Google Video link."); return; }
    if (urls.length > 100) { toast.error("A batch can contain up to 100 links."); return; }
    const invalid = urls.find(value => {
      try { const url = new URL(value); return url.protocol !== "https:" || !url.hostname.toLowerCase().endsWith(".googlevideo.com") || url.pathname !== "/videoplayback"; }
      catch { return true; }
    });
    if (invalid) { toast.error("Every link must be a Google Video /videoplayback URL."); return; }
    if (!seriesTitle.trim()) { toast.error("Choose an existing series or enter a new series title."); return; }
    setRows(urls.map((sourceUrl, index) => ({ key: String(index) + "-" + sourceUrl.slice(0, 32), sourceUrl, title: "", status: "ready" })));
    toast.success(urls.length + " link(s) ready. PLUM will assign the next episode numbers automatically.");
  };

  const updateRow = (key: string, patch: Partial<ImportRow>) => setRows(current => current.map(row => row.key === key ? { ...row, ...patch } : row));

  const importBatch = async () => {
    if (!centreReady) { toast.error("Start the PLUM Upload Centre in Termux and confirm Google Drive is connected."); return; }
    if (!seriesTitle.trim()) { toast.error("Choose an existing series or enter a series title."); return; }
    if (year && (!Number.isInteger(Number(year)) || Number(year) < 1880 || Number(year) > 2200)) { toast.error("Enter a valid release year."); return; }
    const pending = rows.filter(row => row.status === "ready" || row.status === "uploaded" || row.status === "failed");
    if (!pending.length) { toast.error("There are no remaining episodes to import."); return; }
    setRunning(true);
    let saved = 0; let failed = 0;
    for (const row of pending) {
      updateRow(row.key, { status: "uploading", error: undefined });
      let uploadedDriveUrl = row.driveUrl;
      try {
        let driveUrl = uploadedDriveUrl;
        if (!driveUrl) {
          const response = await fetch("http://127.0.0.1:4173/api/import-googlevideo", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: row.sourceUrl, title: row.title }),
          });
          const result = await response.json();
          if (!response.ok || !result.success || !result.driveUrl) throw new Error(result.message || "Could not transfer this video to Google Drive.");
          driveUrl = result.driveUrl;
          uploadedDriveUrl = driveUrl;
          updateRow(row.key, { status: "uploaded", driveUrl });
        }
        const result = await addExternalSeriesToCatalog({ data: {
          title: seriesTitle.trim(),
          existingSeriesId: seriesId || undefined,
          description,
          releaseYear: year ? Number(year) : null,
          posterUrl: null,
          backdropUrl: null,
          genres: [],
          episodes: [{ name: row.title.trim() || undefined, videoUrl: driveUrl }],
        } });
        if (result.episodesAdded > 0) {
          updateRow(row.key, { status: "saved", driveUrl, episodeNumber: result.addedEpisodeNumbers?.[0] });
          saved++;
        } else {
          updateRow(row.key, { status: "saved", driveUrl });
          saved++;
        }
      } catch (error) {
        updateRow(row.key, { status: uploadedDriveUrl ? "uploaded" : "failed", driveUrl: uploadedDriveUrl, error: error instanceof Error ? error.message : "Import failed." });
        failed++;
      }
    }
    setRunning(false);
    void queryClient.invalidateQueries();
    toast.success(saved + " episode(s) saved; " + failed + " need attention. Other links continued processing.");
  };

  return (
    <section className="space-y-4 rounded-xl border border-primary/30 p-4 sm:p-6">
      <div>
        <h2 className="text-xl font-semibold">Google Video link → permanent Google Drive upload</h2>
        <p className="mt-1 text-sm text-muted-foreground">Select an existing series, paste episode links, and PLUM automatically continues its episode numbering (for example, after Episode 5 it creates Episode 6). PLUM transfers each video to Google Drive and saves a permanent playback link.</p>
      </div>
      <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span>PLUM phone Upload Centre</span>
          <span className={centreReady ? "text-green-600" : "text-amber-600"}>{checking ? "Checking…" : centreReady ? "Connected · Google Drive ready" : "Not connected"}</span>
        </div>
        {!centreReady && !checking && <p className="mt-1 text-xs text-muted-foreground">Open the PLUM Upload Centre in Termux on this phone. It must show Google Drive remote gdrive: as connected.</p>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <Label>Choose an existing series or drama</Label>
          <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={seriesId} onChange={event => {
            const id = event.target.value; setSeriesId(id);
            const selected = seriesOptions.find(item => item.id === id);
            if (selected) { setSeriesTitle(selected.title); setNextEpisodeNumber(selected.nextEpisodeNumber); }
            else { setSeriesTitle(""); setNextEpisodeNumber(1); }
          }}>
            <option value="">Create a new series</option>
            {seriesOptions.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </div>
        <div className="space-y-1 sm:col-span-2"><Label>Series title</Label><Input value={seriesTitle} onChange={event => setSeriesTitle(event.target.value)} placeholder="Enter the new series or drama title" /></div>
        <div className="space-y-1"><Label>Release year (optional)</Label><Input type="number" min="1880" max="2200" value={year} onChange={event => setYear(event.target.value)} placeholder="2026" /></div>
        <div className="space-y-1"><Label>Series description (optional)</Label><Input value={description} onChange={event => setDescription(event.target.value)} placeholder="Series description" /></div>
        <div className="space-y-1 sm:col-span-2"><Label>Temporary Google Video links · one per line · maximum 100</Label><Textarea rows={6} value={links} onChange={event => setLinks(event.target.value)} placeholder={"https://rr5---sn-....googlevideo.com/videoplayback?...\nhttps://rr5---sn-....googlevideo.com/videoplayback?..."} /></div>
        <div className="sm:col-span-2"><Button type="button" onClick={prepare} disabled={running}>Prepare episode batch</Button></div>
      </div>
      {rows.length > 0 && <div className="space-y-3 border-t border-border pt-4">
        <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Episodes to upload ({rows.length})</h3><Button type="button" onClick={() => void importBatch()} disabled={running || !rows.some(row => row.status !== "saved")}>{running ? "Transferring and saving…" : "Upload and save episodes"}</Button></div>
        {rows.map((row, index) => <div key={row.key} className="space-y-2 rounded-lg border border-border p-3">
          <div className="flex items-center justify-between gap-2 text-sm"><span className="font-medium">Episode {row.episodeNumber ?? (nextEpisodeNumber + index)}</span><span className="text-xs text-muted-foreground">{row.status === "saved" ? "Saved to PLUM" : row.status === "uploaded" ? "In Drive · catalogue save pending" : row.status === "uploading" ? "Transferring…" : row.status === "failed" ? "Failed" : "Ready"}</span></div>
          <Label>Episode name (optional)</Label><Input value={row.title} disabled={row.status === "saved" || row.status === "uploading"} onChange={event => updateRow(row.key, { title: event.target.value })} placeholder="Leave blank — PLUM will name it Episode 6, Episode 7, etc." />
          <p className="break-all text-xs text-muted-foreground">{row.sourceUrl}</p>
          {row.driveUrl && <p className="break-all text-xs text-green-700">Permanent Drive file: {row.driveUrl}</p>}
          {row.error && <p className="text-xs text-destructive">{row.error}</p>}
        </div>)}
      </div>}
      <p className="text-xs text-muted-foreground">The source link must still be valid when its transfer starts. The uploaded Drive file remains available after the temporary Google Video URL expires. Uploads run one at a time; failed items do not stop the rest.</p>
    </section>
  );
}

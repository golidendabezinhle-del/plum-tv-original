import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addAdminEpisode, listAdminTitles } from "@/lib/plum/admin-catalog.functions";
import { addExternalVideoToCatalog, getVcdnPublicToken } from "@/lib/plum/import.functions";
import type { Title } from "@/lib/plum/types";

type UploadRow = { name: string; status: "waiting" | "uploading" | "saved" | "failed"; progress: number; error?: string };

function cleanName(fileName: string) {
  return fileName.replace(/\\.[^.]+$/, "").replace(/[._-]+/g, " ").replace(/\\s+/g, " ").trim();
}

/** Adds a separate multi-file phone uploader without changing the existing VCDN or link importers. */
export function PhoneBulkUpload() {
  const qc = useQueryClient();
  const getToken = useServerFn(getVcdnPublicToken);
  const addMovie = useServerFn(addExternalVideoToCatalog);
  const addEpisode = useServerFn(addAdminEpisode);
  const { data: titles = [] } = useQuery({ queryKey: ["admin", "titles"], queryFn: () => listAdminTitles() });
  const series = useMemo(() => (titles as Title[]).filter((title) => title.category === "series"), [titles]);
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<"movies" | "episodes">("movies");
  const [seriesId, setSeriesId] = useState("");
  const [season, setSeason] = useState("1");
  const [firstEpisode, setFirstEpisode] = useState("1");
  const [rows, setRows] = useState<UploadRow[]>([]);
  const [busy, setBusy] = useState(false);

  const upload = async () => {
    if (!files.length) return toast.error("Choose one or more videos from your phone first.");
    if (mode === "episodes" && !seriesId) return toast.error("Choose the series these episodes belong to.");
    const seasonNumber = Number(season);
    const episodeStart = Number(firstEpisode);
    if (mode === "episodes" && (!Number.isInteger(seasonNumber) || seasonNumber < 1 || !Number.isInteger(episodeStart) || episodeStart < 1 || episodeStart + files.length - 1 > 1000)) {
      return toast.error("Enter a valid season and episode number range.");
    }
    setBusy(true);
    setRows(files.map((file) => ({ name: file.name, status: "waiting", progress: 0 })));
    try {
      const { token } = await getToken({ data: {} });
      if (!token?.startsWith("vcdn_pk_")) throw new Error("PLUM could not get a valid VCDN browser upload token. Check VCDN_PUBLIC_TOKEN in Render.");
      const { VcdnUploader } = await import("@vcdn/browser");
      const uploader = new VcdnUploader({ token });
      let saved = 0;
      for (let index = 0; index < files.length; index++) {
        const file = files[index];
        setRows((current) => current.map((row, i) => i === index ? { ...row, status: "uploading", progress: 0 } : row));
        try {
          const uploaded = await uploader.upload(file, {
            onProgress: (percent: number) => setRows((current) => current.map((row, i) => i === index ? { ...row, progress: Math.max(0, Math.min(100, Math.round(percent))) } : row)),
          });
          const embedUrl = uploaded.embedUrl;
          if (!embedUrl || !/^https:\/\/embed\\.vcdn\\.me\//i.test(embedUrl)) throw new Error("VCDN did not return a valid player link.");
          const title = cleanName(file.name) || `Upload ${index + 1}`;
          if (mode === "movies") {
            await addMovie({ data: { title, description: "", category: "movie", videoUrl: embedUrl, sourceType: "vcdn" } });
          } else {
            await addEpisode({ data: { titleId: seriesId, season: seasonNumber, episodeNumber: episodeStart + index, name: title, videoUrl: embedUrl, sourceType: "vcdn" } });
          }
          saved++;
          setRows((current) => current.map((row, i) => i === index ? { ...row, status: "saved", progress: 100 } : row));
        } catch (error) {
          const message = error instanceof Error ? error.message : "Upload failed.";
          setRows((current) => current.map((row, i) => i === index ? { ...row, status: "failed", error: message } : row));
        }
      }
      void qc.invalidateQueries();
      if (saved) toast.success(`${saved} video(s) uploaded and saved to PLUM.`);
      if (saved < files.length) toast.error(`${files.length - saved} file(s) failed. See the list for details.`);
      if (saved === files.length) setFiles([]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not start the bulk upload.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-primary/30 p-4 space-y-4">
      <div>
        <h3 className="font-semibold">Bulk upload from phone</h3>
        <p className="mt-1 text-sm text-muted-foreground">Select multiple videos from your Gallery or Files app. PLUM uploads each video to the existing VCDN storage and adds it to the current catalogue.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="plum-phone-bulk-mode">Upload type</Label>
          <select id="plum-phone-bulk-mode" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={mode} disabled={busy} onChange={(event) => setMode(event.target.value as "movies" | "episodes")}>
            <option value="movies">Multiple movies</option>
            <option value="episodes">Series episodes</option>
          </select>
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
        <Label htmlFor="plum-phone-files">Choose videos · multiple files allowed</Label>
        <Input id="plum-phone-files" type="file" accept="video/*,.mkv,.m4v" multiple disabled={busy} onChange={(event) => { setFiles(Array.from(event.target.files ?? [])); setRows([]); }} />
        <p className="text-xs text-muted-foreground">{files.length ? `${files.length} video(s) selected` : "Choose files from your phone gallery or external storage."} Episode names are taken from the file names; episode numbers follow the selected starting number.</p>
      </div>
      <Button type="button" onClick={upload} disabled={busy || !files.length}>{busy ? "Uploading batch…" : `Upload ${files.length || ""} video(s) to PLUM`}</Button>
      {rows.length > 0 && <div className="space-y-2" aria-live="polite">
        <h4 className="text-sm font-semibold">Batch progress</h4>
        {rows.map((row, index) => <div key={row.name + index} className="rounded-lg border border-border p-3">
          <div className="flex items-center justify-between gap-2 text-sm"><span className="min-w-0 truncate">{row.name}</span><span className="shrink-0 text-xs text-muted-foreground">{row.status === "saved" ? "Saved" : row.status === "failed" ? "Failed" : row.status === "uploading" ? `${row.progress}%` : "Waiting"}</span></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${row.progress}%` }} /></div>
          {row.error && <p className="mt-1 text-xs text-destructive">{row.error}</p>}
        </div>)}
      </div>}
      <p className="text-xs text-muted-foreground">This is an additional option. The original single-video uploader and link importer remain available below. Poster images continue using the existing poster/metadata method; this uploader handles video files.</p>
    </section>
  );
}

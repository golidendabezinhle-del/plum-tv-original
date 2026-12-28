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

type Row = {
  fileKey: string;
  name: string;
  status: "waiting" | "uploading" | "saved" | "failed";
  progress: number;
  videoUrl?: string;
  error?: string;
};

const MAX_BATCH = 100;

function cleanName(name: string) {
  return name.replace(/\.[^.]+$/, "").replace(/[._-]+/g, " ").replace(/\s+/g, " ").trim() || "Untitled video";
}

export function VcdnUploadCentre() {
  const qc = useQueryClient();
  const getUploadConfig = useServerFn(getVcdnPublicToken);
  const addMovie = useServerFn(addExternalVideoToCatalog);
  const addEpisode = useServerFn(addAdminEpisode);
  const { data: titles = [] } = useQuery({ queryKey: ["admin", "titles"], queryFn: () => listAdminTitles() });
  const series = useMemo(() => (titles as Title[]).filter((title) => title.category === "series"), [titles]);

  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<"movies" | "episodes">("movies");
  const [seriesId, setSeriesId] = useState("");
  const [season, setSeason] = useState("1");
  const [firstEpisode, setFirstEpisode] = useState("1");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);

  const upload = async () => {
    if (!files.length) return toast.error("Choose one or more videos from your phone Gallery.");
    if (files.length > MAX_BATCH) return toast.error("Upload up to 100 videos per batch.");
    if (mode === "episodes" && !seriesId) return toast.error("Choose the series first.");

    const seasonNo = Number(season);
    const episodeNo = Number(firstEpisode);
    if (mode === "episodes" && (!Number.isInteger(seasonNo) || seasonNo < 1 || !Number.isInteger(episodeNo) || episodeNo < 1 || episodeNo + files.length - 1 > 1000)) {
      return toast.error("Enter a valid season and episode number range.");
    }

    const ordered = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
    const fileKeys = ordered.map((file, index) => `${file.name}:${file.size}:${file.lastModified}:${index}`);
    const previousRows = new Map(rows.map((row) => [row.fileKey, row]));

    setBusy(true);
    setRows(fileKeys.map((fileKey, index) => {
      const previous = previousRows.get(fileKey);
      const file = ordered[index]!;
      if (previous?.status === "saved") return previous;
      if (previous?.videoUrl) {
        return { ...previous, name: file.name, status: "failed", error: "Upload completed; tap upload again to retry saving this video to PLUM." };
      }
      return { fileKey, name: file.name, status: "waiting", progress: 0 };
    }));

    try {
      const config = await getUploadConfig({ data: {} });
      const { VcdnUploader } = await import("@vcdn/browser");
      const uploader = new VcdnUploader({ token: config.token });
      let saved = 0;

      for (let index = 0; index < ordered.length; index++) {
        const file = ordered[index];
        const fileKey = fileKeys[index];
        if (!file || !fileKey) continue;
        const previous = previousRows.get(fileKey);
        const title = cleanName(file.name);

        if (previous?.status === "saved") {
          saved++;
          continue;
        }

        let videoUrl = previous?.videoUrl;
        setRows((current) => current.map((row) => row.fileKey === fileKey ? { ...row, name: file.name, status: "uploading", error: undefined } : row));

        try {
          if (!videoUrl) {
            const result = await uploader.upload(file, {
              onProgress: (percent: number) => {
                const progress = Math.max(0, Math.min(99, Math.floor(percent)));
                setRows((current) => current.map((row) => row.fileKey === fileKey ? { ...row, progress } : row));
              },
            });

            // The documented Browser SDK response exposes embedUrl.
            const embedUrl = typeof result.embedUrl === "string" ? result.embedUrl : "";
            if (!embedUrl) throw new Error("VCDN finished the upload but did not return a hosted-player URL.");

            const parsedEmbedUrl = new URL(embedUrl);
            if (parsedEmbedUrl.protocol !== "https:" || parsedEmbedUrl.hostname !== "embed.vcdn.me" || parsedEmbedUrl.username || parsedEmbedUrl.password) {
              throw new Error("VCDN returned an invalid hosted-player URL.");
            }

            videoUrl = parsedEmbedUrl.toString();
            setRows((current) => current.map((row) => row.fileKey === fileKey ? { ...row, videoUrl, progress: 100 } : row));
          }

          if (mode === "movies") {
            await addMovie({ data: { title, description: "", category: "movie", videoUrl, sourceType: "vcdn" } });
          } else {
            await addEpisode({ data: { titleId: seriesId, season: seasonNo, episodeNumber: episodeNo + index, name: title, videoUrl, sourceType: "vcdn" } });
          }

          saved++;
          setRows((current) => current.map((row) => row.fileKey === fileKey ? { ...row, status: "saved", progress: 100, videoUrl, error: undefined } : row));
        } catch (error) {
          setRows((current) => current.map((row) => row.fileKey === fileKey ? {
            ...row,
            status: "failed",
            videoUrl,
            error: error instanceof Error ? error.message : "VCDN upload failed.",
          } : row));
        }
      }

      void qc.invalidateQueries();
      if (saved) toast.success(`${saved} video(s) uploaded to VCDN and saved in PLUM.`);
      if (saved < ordered.length) toast.error(`${ordered.length - saved} item(s) need attention. Failed uploads are listed below.`);
      if (saved === ordered.length) setFiles([]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not start the VCDN uploader. Check the VCDN upload token in Render.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 rounded-xl border border-primary/30 p-4">
      <div>
        <h2 className="font-semibold">PLUM · VCDN Gallery Upload Centre</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Select videos from your phone Gallery or SD card. VCDN receives the video, generates its hosted-player address, and PLUM saves that address in Neon automatically. Bulk upload supports up to 100 videos per batch.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label>Upload type</Label>
          <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={mode} disabled={busy} onChange={(event) => setMode(event.target.value as "movies" | "episodes")}>
            <option value="movies">Bulk movies</option>
            <option value="episodes">Series episodes</option>
          </select>
        </div>
        {mode === "episodes" && (
          <>
            <div className="space-y-1">
              <Label>Series</Label>
              <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={seriesId} disabled={busy} onChange={(event) => setSeriesId(event.target.value)}>
                <option value="">Choose a series</option>
                {series.map((title) => <option key={title.id} value={title.id}>{title.title}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Season number</Label>
              <Input type="number" min="1" max="100" value={season} disabled={busy} onChange={(event) => setSeason(event.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Starting episode number</Label>
              <Input type="number" min="1" max="1000" value={firstEpisode} disabled={busy} onChange={(event) => setFirstEpisode(event.target.value)} />
            </div>
          </>
        )}
      </div>

      <div className="space-y-1">
        <Label htmlFor="plum-vcdn-gallery-files">Choose videos from phone Gallery / SD card</Label>
        <Input
          id="plum-vcdn-gallery-files"
          type="file"
          accept="video/*,.mkv,.m4v"
          multiple
          disabled={busy}
          onChange={(event) => {
            const selected = Array.from(event.target.files ?? []);
            setFiles(selected);
            setRows([]);
          }}
        />
        <p className="text-xs text-muted-foreground">
          {files.length ? `${files.length} video(s) selected` : "Select one or many video files. Files are uploaded in filename order."}
        </p>
      </div>

      <Button type="button" onClick={upload} disabled={busy || !files.length}>
        {busy ? "Uploading to VCDN…" : `Upload ${files.length || ""} video(s) to VCDN`}
      </Button>

      {rows.length > 0 && (
        <div className="space-y-2" aria-live="polite">
          <h3 className="text-sm font-semibold">Bulk upload progress</h3>
          {rows.map((row) => (
            <div key={row.fileKey} className="rounded-lg border p-3">
              <div className="flex justify-between gap-2 text-sm">
                <span className="truncate">{row.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {row.status === "saved" ? "Saved to PLUM" : row.status === "failed" ? "Needs attention" : row.status === "uploading" ? `${row.progress}%` : "Waiting"}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary transition-all" style={{ width: `${row.progress}%` }} />
              </div>
              {row.videoUrl && <p className="mt-1 break-all text-xs text-muted-foreground">VCDN player: {row.videoUrl}</p>}
              {row.error && <p className="mt-1 text-xs text-destructive">{row.error}</p>}
            </div>
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Gallery uploads do not run metadata searches. The filename is used as the initial title. VCDN handles video hosting and playback; Neon stores the PLUM catalogue record and generated player URL. If saving to Neon fails after a successful upload, upload again to retry saving without sending the same video to VCDN twice.
      </p>
    </section>
  );
}

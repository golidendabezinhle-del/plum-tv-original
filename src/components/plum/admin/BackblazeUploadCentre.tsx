import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addAdminEpisode, listAdminTitles } from "@/lib/plum/admin-catalog.functions";
import { addExternalVideoToCatalog } from "@/lib/plum/import.functions";
import type { Title } from "@/lib/plum/types";

type Row = { name: string; status: "waiting" | "uploading" | "saved" | "failed"; progress: number; error?: string };
const PART_SIZE = 16 * 1024 * 1024;
async function post(action: string, data: Record<string, unknown>) {
  const response = await fetch("/api/backblaze-upload", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...data }) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || `Backblaze request failed (HTTP ${response.status}).`);
  return result;
}
function cleanName(name: string) { return name.replace(/\.[^.]+$/, "").replace(/[._-]+/g, " ").replace(/\s+/g, " ").trim() || "Untitled video"; }
function putPart(url: string, blob: Blob, onProgress: (loaded: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest(); xhr.open("PUT", url);
    xhr.upload.onprogress = event => { if (event.lengthComputable) onProgress(event.loaded); };
    xhr.onerror = () => reject(new Error("Connection dropped while uploading to Backblaze."));
    xhr.onload = () => { if (xhr.status < 200 || xhr.status >= 300) return reject(new Error(`Backblaze rejected a video part (HTTP ${xhr.status}). Check the bucket CORS settings.`)); const etag = xhr.getResponseHeader("ETag"); if (!etag) return reject(new Error("Backblaze did not return an ETag. Enable ETag in the bucket CORS exposeHeaders setting.")); resolve(etag); };
    xhr.send(blob);
  });
}
async function uploadToB2(file: File, onProgress: (pct: number) => void) {
  const init = await post("init", { filename: file.name, size: file.size, contentType: file.type || "application/octet-stream" });
  const parts: Array<{ partNumber: number; etag: string }> = [];
  let sent = 0;
  try {
    const total = Math.ceil(file.size / PART_SIZE);
    for (let number = 1; number <= total; number++) {
      const start = (number - 1) * PART_SIZE, blob = file.slice(start, Math.min(start + PART_SIZE, file.size));
      const signed = await post("sign-part", { key: init.key, uploadId: init.uploadId, partNumber: number });
      const etag = await putPart(signed.url, blob, loaded => onProgress(Math.min(99, Math.floor(((sent + loaded) / file.size) * 99))));
      parts.push({ partNumber: number, etag }); sent += blob.size; onProgress(Math.min(99, Math.floor((sent / file.size) * 99)));
    }
    const completed = await post("complete", { key: init.key, uploadId: init.uploadId, parts });
    onProgress(100); return String(completed.playbackUrl);
  } catch (error) { await post("abort", { key: init.key, uploadId: init.uploadId }).catch(() => undefined); throw error; }
}
export function BackblazeUploadCentre() {
  const qc = useQueryClient(); const addMovie = useServerFn(addExternalVideoToCatalog); const addEpisode = useServerFn(addAdminEpisode);
  const { data: titles = [] } = useQuery({ queryKey: ["admin", "titles"], queryFn: () => listAdminTitles() });
  const series = useMemo(() => (titles as Title[]).filter(title => title.category === "series"), [titles]);
  const [files, setFiles] = useState<File[]>([]); const [mode, setMode] = useState<"movies"|"episodes">("movies"); const [seriesId, setSeriesId] = useState(""); const [season, setSeason] = useState("1"); const [firstEpisode, setFirstEpisode] = useState("1"); const [rows, setRows] = useState<Row[]>([]); const [busy, setBusy] = useState(false);
  const upload = async () => {
    if (!files.length) return toast.error("Choose one or more videos from your Gallery.");
    if (mode === "episodes" && !seriesId) return toast.error("Choose the series first.");
    const seasonNo = Number(season), episodeNo = Number(firstEpisode);
    if (mode === "episodes" && (!Number.isInteger(seasonNo) || seasonNo < 1 || !Number.isInteger(episodeNo) || episodeNo < 1 || episodeNo + files.length - 1 > 1000)) return toast.error("Enter a valid season and episode number range.");
    const ordered = [...files].sort((a,b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
    setBusy(true); setRows(ordered.map(file => ({ name: file.name, status: "waiting", progress: 0 })));
    try {
      let saved = 0;
      for (let i=0;i<ordered.length;i++) {
        const file = ordered[i]; if (!file) continue; const title = cleanName(file.name);
        setRows(current => current.map((row,index) => index===i ? {...row,status:"uploading"} : row));
        try {
          const videoUrl = await uploadToB2(file, progress => setRows(current => current.map((row,index) => index===i ? {...row,progress} : row)));
          if (mode === "movies") await addMovie({ data: { title, description: "", category: "movie", videoUrl, sourceType: "backblaze" } });
          else await addEpisode({ data: { titleId: seriesId, season: seasonNo, episodeNumber: episodeNo+i, name: title, videoUrl, sourceType: "backblaze" } });
          saved++; setRows(current => current.map((row,index) => index===i ? {...row,status:"saved",progress:100} : row));
        } catch (error) { setRows(current => current.map((row,index) => index===i ? {...row,status:"failed",error:error instanceof Error?error.message:"Upload failed"} : row)); }
      }
      void qc.invalidateQueries(); if(saved) toast.success(`${saved} video(s) uploaded to Backblaze B2 and added to PLUM.`); if(saved<ordered.length) toast.error(`${ordered.length-saved} upload(s) failed. See the progress list.`); if(saved===ordered.length) setFiles([]);
    } finally { setBusy(false); }
  };
  return <section className="space-y-4 rounded-xl border border-primary/30 p-4">
    <div><h2 className="font-semibold">PLUM · Backblaze B2 Upload Centre</h2><p className="mt-1 text-sm text-muted-foreground">Upload videos directly from your phone Gallery to Backblaze cloud storage. Files are stored online for streaming on all devices; Neon stores the PLUM catalogue record. Bulk upload supports multiple movies or series episodes.</p></div>
    <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label>Upload type</Label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={mode} disabled={busy} onChange={e=>setMode(e.target.value as "movies"|"episodes")}><option value="movies">Bulk movies</option><option value="episodes">Series episodes</option></select></div>
    {mode==="episodes"&&<><div className="space-y-1"><Label>Series</Label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={seriesId} disabled={busy} onChange={e=>setSeriesId(e.target.value)}><option value="">Choose a series</option>{series.map(title=><option key={title.id} value={title.id}>{title.title}</option>)}</select></div><div className="space-y-1"><Label>Season number</Label><Input type="number" min="1" max="100" value={season} disabled={busy} onChange={e=>setSeason(e.target.value)}/></div><div className="space-y-1"><Label>Starting episode number</Label><Input type="number" min="1" max="1000" value={firstEpisode} disabled={busy} onChange={e=>setFirstEpisode(e.target.value)}/></div></>}</div>
    <div className="space-y-1"><Label htmlFor="plum-b2-gallery-files">Choose videos from phone Gallery</Label><Input id="plum-b2-gallery-files" type="file" accept="video/*,.mkv,.m4v" multiple disabled={busy} onChange={e=>{setFiles(Array.from(e.target.files??[]));setRows([]);}}/><p className="text-xs text-muted-foreground">{files.length?files.length+" video(s) selected":"Select one or many video files. Files are sorted by filename before upload."}</p></div>
    <Button type="button" onClick={upload} disabled={busy||!files.length}>{busy?"Uploading to Backblaze…":`Upload ${files.length||""} video(s) to Backblaze`}</Button>
    {rows.length>0&&<div className="space-y-2" aria-live="polite"><h3 className="text-sm font-semibold">Bulk upload progress</h3>{rows.map((row,index)=><div key={row.name+index} className="rounded-lg border p-3"><div className="flex justify-between gap-2 text-sm"><span className="truncate">{row.name}</span><span className="shrink-0 text-xs text-muted-foreground">{row.status==="saved"?"Saved":row.status==="failed"?"Failed":row.status==="uploading"?row.progress+"%":"Waiting"}</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{width:row.progress+"%"}}/></div>{row.error&&<p className="mt-1 text-xs text-destructive">{row.error}</p>}</div>)}</div>}
    <p className="text-xs text-muted-foreground">Phone uploads do not run metadata searches. Video files go to Backblaze B2, not the phone, Neon, VCDN or Cloudzet. Configure the B2 bucket for public playback and multipart CORS (allow PUT; expose ETag).</p>
  </section>;
}

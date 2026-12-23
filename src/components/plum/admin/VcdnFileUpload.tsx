import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { addExternalVideoToCatalog, getVcdnPublicToken } from "@/lib/plum/import.functions";
import { CATEGORY_LABEL, CATEGORIES, type Category } from "@/lib/plum/types";

/** Admin-only direct browser upload to VCDN; the secret API key never reaches the browser. */
export function VcdnFileUpload() {
  const queryClient = useQueryClient();
  const getToken = useServerFn(getVcdnPublicToken);
  const addToCatalog = useServerFn(addExternalVideoToCatalog);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<Category>("movie");
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);

  const upload = async () => {
    if (!file) {
      toast.error("Choose a video file first.");
      return;
    }
    const cleanTitle = title.trim() || file.name.replace(/\.[^.]+$/, "").replace(/[._-]+/g, " ");
    setBusy(true);
    setProgress(0);
    try {
      const { token } = await getToken({ data: {} });
      // @vcdn/browser@0.1.4 exports VcdnBrowserClient (not VcdnUploader).
      // Its API accepts apiKey/baseUrl and reports byte-based progress.
      const { VcdnBrowserClient } = await import("@vcdn/browser");
      const client = new VcdnBrowserClient({
        apiKey: token,
        baseUrl: "https://cdn.vcdn.me",
      });
      const uploaded = await client.uploadFile(file, {
        resume: true,
        init: {
          title: cleanTitle,
          quality: "1080p",
          ladderProfile: "full",
        },
        onProgress: ({ loaded, total }) => {
          setProgress(total > 0 ? Math.max(0, Math.min(100, Math.round((loaded / total) * 100))) : 0);
        },
      });
      if (!uploaded.videoId) {
        throw new Error("VCDN finished the upload but did not return a video ID. No catalogue entry was created.");
      }
      // The 0.1.4 SDK completion type returns videoId/status, not embedUrl.
      const embedUrl = `https://embed.vcdn.me/${encodeURIComponent(uploaded.videoId)}`;
      await addToCatalog({
        data: {
          title: cleanTitle,
          description,
          category,
          videoUrl: embedUrl,
          sourceType: "vcdn",
        },
      });
      setProgress(100);
      setFile(null);
      setTitle("");
      setDescription("");
      toast.success("Video uploaded to VCDN and added to the PLUM catalogue.");
      void queryClient.invalidateQueries();
    } catch (error) {
      const message = error instanceof Error ? error.message : "VCDN upload failed. No catalogue entry was created.";
      toast.error(message);
      void queryClient.invalidateQueries();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-border p-4">
      <div>
        <h3 className="font-semibold">Upload video to VCDN</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Select a video from your phone. PLUM uploads it directly to VCDN, then saves its hosted player in the Neon catalogue.
        </p>
      </div>
      <div className="mt-4 grid gap-3">
        <div className="space-y-1">
          <Label htmlFor="plum-vcdn-file">Video file</Label>
          <Input
            id="plum-vcdn-file"
            type="file"
            accept="video/*,.mkv,.m4v"
            disabled={busy}
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          {file && <p className="text-xs text-muted-foreground">{file.name} · {(file.size / (1024 * 1024)).toFixed(1)} MB</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="plum-vcdn-title">Title</Label>
          <Input id="plum-vcdn-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Movie or episode title" disabled={busy} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="plum-vcdn-category">Category</Label>
          <select id="plum-vcdn-category" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={category} onChange={(event) => setCategory(event.target.value as Category)} disabled={busy}>
            {CATEGORIES.map((item) => <option key={item} value={item}>{CATEGORY_LABEL[item]}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="plum-vcdn-description">Description (optional)</Label>
          <Textarea id="plum-vcdn-description" rows={2} value={description} onChange={(event) => setDescription(event.target.value)} disabled={busy} />
        </div>
        {busy && (
          <div className="space-y-1" aria-live="polite">
            <div className="flex justify-between text-xs"><span>Uploading to VCDN</span><span>{progress}%</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} /></div>
          </div>
        )}
        <Button type="button" onClick={upload} disabled={busy || !file}>
          {busy ? "Uploading video…" : "Upload and add to PLUM"}
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">The public upload token is only returned to signed-in administrators. The VCDN secret API key stays on the server.</p>
    </section>
  );
}

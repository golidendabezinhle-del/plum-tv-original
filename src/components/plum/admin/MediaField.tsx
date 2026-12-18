import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Link2, Loader2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { uploadMedia } from "@/lib/plum/upload";
import { probeVideoUrl } from "@/lib/plum/admin.functions";
import { classifySource, SOURCE_LABEL } from "@/lib/plum/source";
import { VideoImport } from "./VideoImport";


function readLocalVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    const cleanup = (value: number | null) => {
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(objectUrl);
      resolve(value);
    };
    video.preload = "metadata";
    video.onloadedmetadata = () => cleanup(Number.isFinite(video.duration) && video.duration > 0 ? Math.round(video.duration) : null);
    video.onerror = () => cleanup(null);
    video.src = objectUrl;
  });
}

type Kind = "image" | "video" | "subtitle";

const ACCEPT: Record<Kind, string> = {
  image: "image/*",
  video: "video/*,.mkv,.mov,.m4v",
  subtitle: ".vtt,.srt,text/vtt",
};

export function MediaField({
  label,
  kind,
  value,
  onChange,
  hint,
  id,
  onBusyChange,
  onDurationDetected,
}: {
  label: string;
  kind: Kind;
  value: string;
  onChange: (v: string) => void;
  hint?: string | undefined;
  id: string;
  onBusyChange?: (busy: boolean) => void;
  onDurationDetected?: (seconds: number | null) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [check, setCheck] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const probe = useServerFn(probeVideoUrl);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setPct(0);
    if (kind === "video" && onDurationDetected) void readLocalVideoDuration(f).then(onDurationDetected);
    try {
      const url = await uploadMedia(kind === "image" ? "posters" : "videos", f, setPct);
      onChange(url);
      setCheck(kind === "video" ? "Uploaded – plays in the PLUM TV player." : null);
      toast.success(`${f.name} uploaded`);
    } catch (e) {
      toast.error(`Upload failed: ${(e as Error).message}`);
    } finally {
      setPct(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const runCheck = async () => {
    if (!value) return;
    const local = classifySource(value, window.location.origin);
    if (local.type !== "unknown") {
      setCheck(local.type === "embed" ? "Facebook / external video player recognised. Playback requires a public, embeddable video." : SOURCE_LABEL[local.type]);
      if (local.type === "embed" || !/^https?:/.test(value)) return;
    }
    setChecking(true);
    try {
      const r = await probe({ data: { url: value } });
      setCheck(r.message);
    } catch (e) {
      setCheck((e as Error).message);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Link2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id={id}
            disabled={importBusy || pct !== null}
            value={value}
            placeholder={kind === "image" ? "https://…/poster.jpg" : kind === "video" ? "https://…/movie.mp4 or .m3u8" : "https://…/subs.vtt"}
            onChange={(e) => {
              onChange(e.target.value);
              setCheck(null);
            }}
            className="pl-9"
          />
        </div>
        <div className="flex gap-2">
          {kind === "video" && (
            <Button type="button" variant="secondary" onClick={runCheck} disabled={!value || checking || importBusy || pct !== null}>
              {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Check
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()} disabled={pct !== null || importBusy}>
            <Upload className="h-4 w-4" /> Upload
          </Button>
        </div>
        <input ref={fileRef} type="file" accept={ACCEPT[kind]} className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      </div>
      {kind === "video" && <VideoImport id={id} url={value} disabled={pct !== null || checking}
        onBusyChange={(busy) => { setImportBusy(busy); onBusyChange?.(busy); }}
        onComplete={(url) => { onChange(url); setCheck("Video copied to PLUM TV storage."); }} />}
      {pct !== null && (
        <div className="flex items-center gap-3">
          <Progress value={pct} className="h-2" />
          <span className="w-10 text-xs tabular-nums text-muted-foreground">{pct}%</span>
        </div>
      )}
      {check && <p className="text-xs text-muted-foreground">{check}</p>}
      {hint && !check && <p className="text-xs text-muted-foreground">{hint}</p>}
      {kind === "image" && value && (
        <img src={value} alt="" className="h-28 rounded border border-border object-cover" onError={(e) => (e.currentTarget.style.display = "none")} />
      )}
    </div>
  );
}

/** Work out how a saved video link should play; asks the server when the link shape is ambiguous. */
export function useDetectSourceType() {
  const probe = useServerFn(probeVideoUrl);
  return async (url: string): Promise<string | null> => {
    if (!url) return null;
    const local = classifySource(url, window.location.origin);
    if (local.type !== "unknown") return local.type;
    try {
      const r = await probe({ data: { url } });
      return r.type === "invalid" ? null : r.type;
    } catch {
      return null;
    }
  };
}
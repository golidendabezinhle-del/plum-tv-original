import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Download, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  hasOfflineVideo,
  isDownloadableVideo,
  offlineKey,
  saveOfflineVideo,
} from "@/lib/plum/offline";

declare global {
  interface Window {
    PlumNative?: {
      downloadVideo: (url: string, title: string, subtitle: string) => string;
      getDownloads: () => string;
      playDownload: (id: number) => void;
      removeDownload: (id: number) => void;
    };
  }
}

type NativeDownload = { id: number; status: number };

type Props = {
  titleId: string;
  episodeId?: string | null;
  title: string;
  subtitle?: string;
  url: string | null | undefined;
  className?: string;
};

export function DownloadButton({
  titleId,
  episodeId,
  title,
  subtitle = "",
  url,
  className = "",
}: Props) {
  const navigate = useNavigate();
  const key = offlineKey(titleId, episodeId);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nativeId, setNativeId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    hasOfflineVideo(key)
      .then((value) => {
        if (active) setSaved(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [key]);

  // Do not label an Android download as complete until DownloadManager confirms it.
  useEffect(() => {
    if (nativeId === null || !window.PlumNative) return;

    const check = () => {
      try {
        const native = window.PlumNative;
        if (!native) return;
        const downloads = JSON.parse(native.getDownloads()) as NativeDownload[];
        const item = downloads.find((entry) => entry.id === nativeId);
        if (!item) return;
        if (item.status === 8) {
          setSaved(true);
          setBusy(false);
          setNativeId(null);
          toast.success("Saved for offline viewing");
        } else if (item.status === 16) {
          setBusy(false);
          setNativeId(null);
          toast.error("Download failed. Check your connection and try again.");
        }
      } catch {
        // Keep checking while Android's download service is starting.
      }
    };

    check();
    const timer = window.setInterval(check, 1200);
    return () => window.clearInterval(timer);
  }, [nativeId]);

  if (!isDownloadableVideo(url)) return null;

  const download = async () => {
    if (busy || saved || !url) return;
    setBusy(true);
    let waitingForNative = false;

    try {
      const { data, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!data.user) {
        toast.info("Create a free PLUM TV account to download and watch offline.");
        navigate({ to: "/join", search: { ref: undefined } });
        return;
      }
      if (window.PlumNative?.downloadVideo) {
        const rawId = window.PlumNative.downloadVideo(
          new URL(url, window.location.origin).href,
          title,
          subtitle,
        );
        const id = Number(rawId);
        if (!Number.isSafeInteger(id) || id <= 0) {
          throw new Error("Android could not start this download.");
        }
        waitingForNative = true;
        setNativeId(id);
        toast.success("Download started. My Downloads will show its progress.");
      } else {
        await saveOfflineVideo({
          key,
          titleId,
          episodeId: episodeId ?? null,
          title,
          subtitle,
          url,
        });
        setSaved(true);
        toast.success("Saved for offline viewing");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Download failed");
    } finally {
      if (!waitingForNative) setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void download();
      }}
      disabled={busy || saved}
      className={`inline-flex items-center gap-2 rounded border border-border bg-background/80 px-4 py-3 text-sm font-semibold hover:bg-accent disabled:opacity-70 ${className}`}
    >
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : saved ? (
        <Check className="h-4 w-4" />
      ) : (
        <Download className="h-4 w-4" />
      )}
      {busy ? "Downloading…" : saved ? "Downloaded" : "Download"}
    </button>
  );
}
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { canAccessPlumTitle } from "@/lib/plum/subscription.functions";

function downloadableUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    if (host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtu.be") return null;
    if (host === "drive.google.com") {
      const filePath = parsed.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
      const fileId = filePath?.[1] ?? parsed.searchParams.get("id");
      if (fileId) return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
    }
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function DownloadButton({
  titleId,
  episodeId,
  title,
  subtitle,
  url,
  requiresAccount = false,
}: {
  titleId: string;
  episodeId?: string;
  title: string;
  subtitle: string;
  url?: string | null;
  requiresAccount?: boolean;
}) {
  const start = async () => {
    if (!url) {
      toast.error("No downloadable video is available.");
      return;
    }
    const target = downloadableUrl(url);
    if (!target) {
      toast.error("YouTube links cannot be downloaded by PLUM TV. Use an authorised downloadable video file, such as a Drive file.");
      return;
    }
    try {
      if (requiresAccount) {
        const allowed = await canAccessPlumTitle({ data: { titleId } });
        if (!allowed) {
          toast.error("Create a free PLUM TV account or sign in before downloading this movie.");
          return;
        }
      }
      if (window.PlumNative?.downloadVideo) {
        window.PlumNative.downloadVideo(target, title, subtitle);
        return;
      }
      const a = document.createElement("a");
      a.href = target;
      a.download = "";
      a.rel = "noopener";
      a.click();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not verify download access.");
    }
  };

  return (
    <Button type="button" variant="outline" onClick={() => void start()} disabled={!url}>
      <Download className="h-4 w-4" /> Download
    </Button>
  );
}

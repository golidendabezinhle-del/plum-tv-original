import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Radio, CircleStop, ExternalLink, RadioTower } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/plum/Media";
import { saveStudioStream, stopStudioStream } from "@/lib/plum/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/studio")({
  head: () => ({ meta: [
    { title: "Broadcast studio — PLUM TV Admin" },
    { name: "description", content: "Manage your PLUM TV live broadcast." },
    { property: "og:title", content: "PLUM TV broadcast studio" },
    { property: "og:description", content: "Private live broadcast controls for PLUM TV." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Studio,
});

type StudioData = {
  channelId: string;
  channelName: string;
  item: { id: string; video_url: string; title: string } | null;
};

function Studio() {
  const qc = useQueryClient();
  const [streamUrl, setStreamUrl] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["prumsport-studio"],
    queryFn: async (): Promise<StudioData | null> => {
      const { data: channel, error: channelError } = await supabase
        .from("channels")
        .select("id,name")
        .eq("slug", "prumsport-exclusive")
        .maybeSingle();
      if (channelError) throw channelError;
      if (!channel) return null;

      const { data: item, error: itemError } = await supabase
        .from("channel_items")
        .select("id,video_url,title")
        .eq("channel_id", channel.id)
        .order("position")
        .limit(1)
        .maybeSingle();
      if (itemError) throw itemError;
      return { channelId: channel.id, channelName: channel.name, item };
    },
  });

  useEffect(() => {
    if (data?.item?.video_url) setStreamUrl(data.item.video_url);
  }, [data?.item?.video_url]);

  const save = useMutation({
    mutationFn: async () => {
      const trimmed = streamUrl.trim();
      let parsed: URL;
      try {
        parsed = new URL(trimmed);
      } catch {
        throw new Error("Enter a valid HLS playlist URL.");
      }
      if (!["https:", "http:"].includes(parsed.protocol) || !parsed.pathname.toLowerCase().endsWith(".m3u8")) {
        throw new Error("Use an HTTP(S) HLS .m3u8 playlist URL.");
      }

      await saveStudioStream({ data: { url: trimmed } });
    },
    onSuccess: async () => {
      toast.success("prumSport Exclusive is connected to this HLS stream.");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["prumsport-studio"] }),
        qc.invalidateQueries({ queryKey: ["channel"] }),
        qc.invalidateQueries({ queryKey: ["channels"] }),
        qc.invalidateQueries({ queryKey: ["home"] }),
      ]);
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const takeOffAir = useMutation({
    mutationFn: async () => {
      await stopStudioStream();
    },
    onSuccess: async () => {
      setStreamUrl("");
      toast.success("prumSport Exclusive is now off air for viewers.");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["prumsport-studio"] }),
        qc.invalidateQueries({ queryKey: ["channel"] }),
      ]);
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const isOnAir = !!data?.item?.video_url;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">PLUM TV Control Room</p>
          <h1 className="mt-1 font-display text-4xl">Studio</h1>
          <p className="mt-2 text-sm text-muted-foreground">Connect your authorised broadcaster's HLS output to the PLUM TV live player.</p>
        </div>
        <div className={`flex items-center gap-2 rounded-full border px-3 py-2 text-sm ${isOnAir ? "border-red-500/40 text-red-500" : "border-border text-muted-foreground"}`}>
          <span className={`h-2.5 w-2.5 rounded-full ${isOnAir ? "animate-pulse bg-red-500" : "bg-muted-foreground"}`} />
          {isOnAir ? "ON AIR" : "OFF AIR"}
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-4">
          <RadioTower className="h-6 w-6 text-primary" />
          <p className="mt-3 font-semibold">Broadcast source</p>
          <p className="mt-1 text-sm text-muted-foreground">The PLUM TV Android app publishes H.264 to the local Termux RTMP listener. Termux FFmpeg turns that feed into a separate HLS playlist for viewers.</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <Radio className="h-6 w-6 text-primary" />
          <p className="mt-3 font-semibold">prumSport Exclusive playback</p>
          <p className="mt-1 text-sm text-muted-foreground">Saving the playlist connects it to the public prumSport Exclusive channel at /live/prumsport-exclusive.</p>
        </div>
      </div>

      <section className="mt-6 space-y-4 rounded-xl border border-border bg-card p-5">
        <div>
          <h2 className="text-xl font-semibold">Live stream connection</h2>
          <p className="mt-1 text-sm text-muted-foreground">Start the PLUM screen ingest in Termux, then paste its public HLS address here. Use your current Cloudflare tunnel hostname followed by /plum-screen/live.m3u8; Quick Tunnel hostnames can change after a restart.</p>
        </div>
        {isLoading ? <Spinner className="mx-auto" /> : null}
        {error ? <p className="text-sm text-destructive">{(error as Error).message}</p> : null}
        <div className="space-y-2">
          <Label htmlFor="studio-stream-url">HLS playlist URL (.m3u8)</Label>
          <Input
            id="studio-stream-url"
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder="https://your-current-tunnel.trycloudflare.com/plum-screen/live.m3u8"
            value={streamUrl}
            onChange={(event) => setStreamUrl(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => save.mutate()} disabled={save.isPending || isLoading || !streamUrl.trim()}>
            {save.isPending ? "Connecting…" : isOnAir ? "Update live stream" : "Connect & publish"}
          </Button>
          {isOnAir ? (
            <Button variant="destructive" onClick={() => takeOffAir.mutate()} disabled={takeOffAir.isPending}>
              <CircleStop className="h-4 w-4" /> {takeOffAir.isPending ? "Taking off air…" : "Take PLUM TV off air"}
            </Button>
          ) : null}
          <Button variant="outline" asChild>
            <Link to="/live/$slug" params={{ slug: "prumsport-exclusive" }}>
              <ExternalLink className="h-4 w-4" /> Open viewer
            </Link>
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Studio checks that the HLS playlist can be reached before publishing. Taking PLUM TV off air removes the viewer's stream link; stop Android capture separately on the capture device.
        </p>
      </section>

      <section className="mt-6 rounded-xl border border-border p-5">
        <h2 className="font-semibold">Broadcast workflow</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          <li>Start <code>termux/start-plum-screen-ingest.sh</code> in Termux and leave it running.</li>
          <li>Open PLUM TV Studio on Android, tap Start broadcast, and approve screen capture.</li>
          <li>Use the active Cloudflare tunnel URL with <code>/plum-screen/live.m3u8</code> as the HLS playback address. Prism Live can publish to <code>rtmp://127.0.0.1:1935/live/plumtv</code> when it is on this same phone.</li>
          <li>Paste it above and choose Connect & publish.</li>
          <li>Open prumSport Exclusive to check the viewer playback.</li>
        </ol>
      </section>
    </div>
  );
}
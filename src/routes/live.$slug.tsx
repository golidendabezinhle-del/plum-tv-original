import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Calendar, ChevronRight, ListVideo, Radio, Share2, Tv, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getChannel } from "@/lib/plum/catalog.functions";
import { resolvePrumSportPlaybackUrl } from "@/lib/plum/source";
import { VideoPlayer } from "@/components/plum/VideoPlayer";
import { onAirAt, upcoming } from "@/lib/plum/schedule";
import { useBack } from "@/lib/plum/use-back";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { beginPlaybackTracking } from "@/lib/plum/playback-tracking";
import { GuestPlaybackGate } from "@/components/plum/GuestPlaybackGate";

const channelQuery = (slug: string) =>
  queryOptions({ queryKey: ["channel", slug.toLowerCase()], queryFn: () => getChannel({ data: { slug } }) });

export const Route = createFileRoute("/live/$slug")({
  loader: async ({ context, params }) => {
    if (params.slug.toLowerCase() === "glowstream") {
      return {
        name: "GLOWSTREAM LIVE",
        description: "Watch the continuous GLOWSTREAM movie channel.",
        glowstream: true,
      };
    }
    const d = await context.queryClient.ensureQueryData(channelQuery(params.slug));
    if (!d) throw notFound();
    return { name: d.channel.name, description: d.channel.description, glowstream: false };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.name} — PLUM TV Live` : "Channel — PLUM TV" },
      { name: "description", content: loaderData?.description || "Watch this PLUM TV channel." },
      { property: "og:title", content: loaderData ? `${loaderData.name} on PLUM TV` : "PLUM TV channel" },
      { property: "og:description", content: loaderData?.description || "Non-stop TV on PLUM TV." },
      { property: "og:type", content: "video.other" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  notFoundComponent: () => (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background">
      <p className="font-display text-4xl">Channel not found</p>
      <Link to="/live" className="underline">
        See all channels
      </Link>
    </div>
  ),
  component: ChannelPage,
});

function usePlumAdmin() {
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    let active = true;
    const checkRole = async (userId?: string) => {
      const id = userId ?? (await supabase.auth.getUser()).data.user?.id;
      if (!id) {
        if (active) setIsAdmin(false);
        return;
      }
      const { data, error } = await supabase.rpc("has_role", { _user_id: id, _role: "admin" });
      if (active) setIsAdmin(!error && data === true);
    };
    void checkRole();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { void checkRole(session?.user.id); });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);
  return isAdmin;
}

function formatClock(ms: number) {
  return new Intl.DateTimeFormat([], { hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
}

const FALLBACK_GLOWSTREAM_URL = "https://nonprofit-amanda-game-terry.trycloudflare.com/onair/live/live.m3u8";
const GLOWSTREAM_CONFIG_ID = import.meta.env["VITE_GLOWSTREAM_CONFIG_ID"];
const GLOWSTREAM_CONFIG_READ_TOKEN = import.meta.env["VITE_GLOWSTREAM_CONFIG_READ_TOKEN"];


function ChannelPage() {
  const loaderData = Route.useLoaderData();
  const { slug } = Route.useParams();
  return (
    <GuestPlaybackGate redirectTo={`/live/${slug}`}>
      {loaderData.glowstream ? <GlowstreamLivePage /> : <ScheduledChannelPage />}
    </GuestPlaybackGate>
  );
}

function GlowstreamLivePage() {
  const navigate = useNavigate();
  const recordingAdmin = usePlumAdmin();
  const playbackStop = useRef<(() => void) | null>(null);
  useEffect(() => () => playbackStop.current?.(), []);
  const onPlayStart = useCallback(() => {
    playbackStop.current?.();
    playbackStop.current = beginPlaybackTracking("live", "glowstream");
  }, []);
  const goBack = useCallback(() => navigate({ to: "/live" }), [navigate]);
  const [streamUrl, setStreamUrl] = useState(FALLBACK_GLOWSTREAM_URL);
  const { data: studioChannel } = useQuery({
    queryKey: ["glowstream-studio-viewer"],
    queryFn: () => getChannel({ data: { slug: "glowstream" } }),
    refetchInterval: 15_000,
  });
  const studioItem = studioChannel?.items?.[0];

  useEffect(() => {
    if (!GLOWSTREAM_CONFIG_ID || !GLOWSTREAM_CONFIG_READ_TOKEN) return;
    let active = true;

    const refreshStreamAddress = async () => {
      try {
        const endpoint = `https://edge-config.vercel.com/${encodeURIComponent(GLOWSTREAM_CONFIG_ID)}/item/glowstream_url`;
        const response = await fetch(endpoint, {
          cache: "no-store",
          headers: { Authorization: `Bearer ${GLOWSTREAM_CONFIG_READ_TOKEN}` },
        });
        if (!response.ok) throw new Error(`Stream address lookup failed (${response.status})`);
        const value: unknown = await response.json();
        if (
          active &&
          typeof value === "string" &&
          /^https:\/\/[a-z0-9-]+\.trycloudflare\.com\/onair\/live\/live\.m3u8$/i.test(value)
        ) {
          setStreamUrl((current) => (current === value ? current : value));
        }
      } catch (error) {
        console.warn("[Glowstream] Could not refresh the live address; keeping the last known address.", error);
      }
    };

    void refreshStreamAddress();
    const interval = window.setInterval(() => void refreshStreamAddress(), 5 * 60_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  if (studioChannel && !studioItem) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center">
        <p className="font-display text-4xl">PLUM TV Live is off air</p>
        <p className="text-sm text-muted-foreground">The administrator has not connected an active broadcast yet.</p>
        <Link to="/live" className="underline">See all channels</Link>
      </div>
    );
  }

  return (
    <VideoPlayer
      src={studioItem?.video_url || streamUrl}
      storedType="hls"
      title="GLOWSTREAM LIVE"
      subtitle="Continuous movie channel · Join the live broadcast"
      realtime
      onPlayStart={onPlayStart}
      recordingAdmin={recordingAdmin}
      recordingChannel="GLOWSTREAM LIVE"
      recordingProgram={studioItem?.title || "Live programme"}
      onBack={goBack}
    />
  );
}

function ScheduledChannelPage() {
  const { slug } = Route.useParams();
  const recordingAdmin = usePlumAdmin();
  const playbackStop = useRef<(() => void) | null>(null);
  useEffect(() => () => playbackStop.current?.(), []);
  const onPlayStart = useCallback(() => {
    playbackStop.current?.();
    playbackStop.current = beginPlaybackTracking("live", slug.toLowerCase());
  }, [slug]);
  const navigate = useNavigate();
  const { data } = useSuspenseQuery(channelQuery(slug));
  const { channel, items, others } = data!;

  // PRISM LIVE publishes to the dedicated MediaMTX path for prumSport Exclusive.
  // The current phone-hosted HLS endpoint is exposed through the active Cloudflare tunnel.
  const isPrumSport = slug.toLowerCase() === "prumsport-exclusive";
  const prumSportStreamUrl = "https://playback-develops-techno-everywhere.trycloudflare.com/live/prumsport-exclusive/index.m3u8";

  const anchorMs = useMemo(() => {
    const t = Date.parse((channel as any).schedule_started_at || channel.created_at || "2026-01-01T00:00:00Z");
    return Number.isFinite(t) ? t : 0;
  }, [channel]);

  // Compute live broadcast state from the wall clock
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [panel, setPanel] = useState(false);
  const [cycle, setCycle] = useState(0);

  const initialAir = useMemo(() => {
    if (channel.is_realtime || !items.length) return null;
    return onAirAt(items, anchorMs, Date.now());
  }, [channel.is_realtime, items, anchorMs]);

  const [currentIndex, setCurrentIndex] = useState<number>(() => initialAir?.index ?? 0);
  const [startOffset, setStartOffset] = useState<number>(() => initialAir?.offset ?? 0);

  // Sync to clock continuously: advance to next program automatically when the current one finishes
  useEffect(() => {
    if (channel.is_realtime || !items.length) return;
    const interval = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      const air = onAirAt(items, anchorMs, now);
      if (air && air.index !== currentIndex) {
        setCurrentIndex(air.index);
        setStartOffset(air.offset);
        setCycle((c) => c + 1);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [channel.is_realtime, items, anchorMs, currentIndex]);

  const back = useBack(useCallback(() => navigate({ to: "/live" }), [navigate]));
  const onInternal = useCallback(
    (s: string) => {
      if (s.toLowerCase() !== slug.toLowerCase()) navigate({ to: "/live/$slug", params: { slug: s } });
    },
    [navigate, slug],
  );

  const getLiveOffset = useCallback(() => {
    if (channel.is_realtime || !items.length) return 0;
    const air = onAirAt(items, anchorMs, Date.now());
    return air?.offset ?? 0;
  }, [channel.is_realtime, items, anchorMs]);

  const prumSportDatabaseUrl = items.find((item) => Boolean(item.video_url))?.video_url || "";
  const prumSportPlaybackUrl = resolvePrumSportPlaybackUrl(prumSportStreamUrl, prumSportDatabaseUrl);

  if (isPrumSport && prumSportPlaybackUrl) {
    const channelShareUrl = `https://plum.aclclouds.online/live/${slug}`;
    const shareChannel = async () => {
      const shareText = "Watch prumSport Exclusive on PLUM TV";
      try {
        if (navigator.share) {
          await navigator.share({ title: "prumSport Exclusive — PLUM TV", text: shareText, url: channelShareUrl });
        } else {
          await navigator.clipboard.writeText(channelShareUrl);
          // Clipboard fallback for browsers without the native share sheet.
        }
      } catch (error) {
        if (error instanceof Error && error.name !== "AbortError") console.error("Could not share PLUM TV channel", error);
      }
    };
    return (
      <>
        <VideoPlayer
          src={prumSportPlaybackUrl}
          storedType="hls"
          title="prumSport Exclusive"
          shareUrl={channelShareUrl}
          subtitle="PLUM TV exclusive live sports broadcast"
          poster={channel.logo_url}
          realtime
          onPlayStart={onPlayStart}
          recordingAdmin={recordingAdmin}
          recordingChannel={channel.name}
          recordingProgram="Live programme"
          onBack={back}
          onInternal={onInternal}
        />
        <button
          type="button"
          onClick={shareChannel}
          aria-label="Share PLUM TV Exclusive channel"
          className="fixed right-4 top-4 z-[100] flex items-center gap-2 rounded-full border border-white/20 bg-black/85 px-4 py-3 text-sm font-semibold text-white shadow-xl backdrop-blur hover:bg-black"
        >
          <Share2 className="h-5 w-5" />
          <span>Share channel</span>
        </button>
      </>
    );
  }

  if (isPrumSport && !prumSportDatabaseUrl && !prumSportStreamUrl) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center">
        <p className="font-display text-4xl">prumSport Exclusive is off air</p>
        <p className="text-sm text-muted-foreground">The PLUM LIVE STUDIO broadcaster has not published a reachable HLS stream yet.</p>
        <Link to="/live" className="underline">Other channels</Link>
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center">
        <p className="font-display text-4xl">{channel.name} is off air</p>
        <p className="text-sm text-muted-foreground">No videos have been scheduled on this channel yet.</p>
        <Link to="/live" className="underline">
          Other channels
        </Link>
      </div>
    );
  }

  const currentItem = items[currentIndex] ?? items[0]!;
  const guide = !channel.is_realtime ? upcoming(items, anchorMs, nowMs, 6) : [];

  const badge = (
    <div className="flex items-center gap-2">
      <span
        className={cn(
          "flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-white",
          channel.is_realtime ? "bg-red-600" : "bg-red-600 shadow-sm",
        )}
      >
        <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
        LIVE TV
      </span>
      <button
        className="flex items-center gap-1.5 rounded-full bg-secondary/80 px-3 py-1.5 text-xs font-semibold text-secondary-foreground hover:bg-secondary"
        onClick={() => setPanel((v) => !v)}
        aria-label="Show TV guide and channels"
      >
        <Calendar className="h-3.5 w-3.5" />
        <span>TV Guide</span>
      </button>
    </div>
  );

  const sidePanel = panel ? (
    <aside className="absolute inset-y-0 right-0 z-30 flex w-88 max-w-[85vw] flex-col border-l border-border bg-popover md:static" aria-label="TV Guide">
      <div className="flex items-center justify-between border-b border-border p-4">
        <div>
          <p className="font-display text-2xl">{channel.name}</p>
          <p className="text-xs text-muted-foreground">24/7 Linear Broadcast</p>
        </div>
        <button onClick={() => setPanel(false)} className="rounded p-1 hover:bg-accent" aria-label="Close guide">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* On Air Now */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
            <p className="text-xs font-bold uppercase tracking-wider text-red-500">On Air Now</p>
          </div>
          <div className="rounded-lg border border-red-500/30 bg-red-950/20 p-3">
            <p className="font-semibold text-sm">{currentItem.title || `Feature ${currentIndex + 1}`}</p>
            {!channel.is_realtime && guide[0] && (
              <p className="mt-1 text-xs text-muted-foreground">
                {formatClock(guide[0].startsAt)} – {formatClock(guide[0].endsAt)}
              </p>
            )}
          </div>
        </div>

        {/* Up Next / TV Guide */}
        {guide.length > 1 && (
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">Up Next</p>
            <div className="divide-y divide-border rounded-lg border border-border bg-background">
              {guide.slice(1).map((g, idx) => {
                const prog = items[g.index];
                if (!prog) return null;
                return (
                  <div key={`${g.index}-${g.startsAt}`} className="p-3">
                    <p className="text-xs font-mono font-semibold text-primary">{formatClock(g.startsAt)}</p>
                    <p className="mt-0.5 text-sm font-medium line-clamp-1">{prog.title || `Feature ${g.index + 1}`}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Channel Flipper (Remote Control) */}
        {others && others.length > 0 && (
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">Switch Channel</p>
            <div className="space-y-1">
              {others.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => onInternal(ch.slug)}
                  className="flex w-full items-center justify-between rounded-lg p-2.5 text-left text-sm hover:bg-accent transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Tv className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">{ch.name}</span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  ) : null;

  return (
    <VideoPlayer
      key={`${currentItem.id}-${currentIndex}-${cycle}`}
      src={currentItem.video_url}
      storedType={currentItem.source_type}
      title={channel.name}
      subtitle={channel.is_realtime ? "Live broadcast" : `On Air: ${currentItem.title || `Feature ${currentIndex + 1}`}`}
      poster={channel.logo_url}
      startAt={startOffset}
      realtime={channel.is_realtime}
      livePosition={channel.is_realtime ? undefined : getLiveOffset}
      badge={badge}
      onBack={back}
      onInternal={onInternal}
      sidePanel={sidePanel}
      onPlayStart={onPlayStart}
      recordingAdmin={recordingAdmin}
      recordingChannel={channel.name}
      recordingProgram={currentItem.title || `Feature ${currentIndex + 1}`}
    />
  );
                }
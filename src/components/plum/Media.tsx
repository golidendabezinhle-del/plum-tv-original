import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Play, Radio } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Channel, Title } from "@/lib/plum/types";
import { PlumMark } from "@/components/plum/Logo";
import { ViewCount } from "@/components/plum/ViewCount";
import { CATEGORY_LABEL, type Category } from "@/lib/plum/types";
import channelArtwork from "@/assets/plum-tree-channel.webp.asset.json";

export function Img({ src, alt, className }: { src?: string | null | undefined; alt: string; className?: string | undefined }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={cn("flex items-end bg-gradient-to-br from-accent to-charcoal p-3", className)} aria-label={alt}>
        <span className="font-display text-xl leading-tight text-foreground/80">{alt}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={cn("object-cover", className)}
    />
  );
}

export function PosterCard({ title }: { title: Title }) {
  const img = title.poster_url ?? title.backdrop_url;
  return (
    <Link
      to="/title/$id"
      params={{ id: title.id }}
      className="group relative block w-32 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-card shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-purple-400/50 hover:shadow-[0_14px_38px_rgba(91,33,182,0.24)] focus-visible:-translate-y-1 focus-visible:border-purple-400/60 sm:w-40 lg:w-48"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden">
        <Img src={img} alt={title.title} className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-0 bg-fade-bottom opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
        <Play className="absolute bottom-3 left-3 h-8 w-8 rounded-full bg-primary p-2 text-primary-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
      </div>
      <div className="min-w-0 p-3">
        <p className="truncate text-sm font-semibold">{title.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {CATEGORY_LABEL[title.category as Category] ?? title.category}
          {title.release_year ? ` · ${title.release_year}` : ""}
        </p>
        <ViewCount titleId={title.id} />
      </div>
    </Link>
  );
}

export function ChannelCard({ channel }: { channel: Channel }) {
  const posterPositions: Record<string, string> = {
    "amc-thrillers": "left top",
    "sportsgrid-live": "right top",
    "red-bull-tv": "left bottom",
    "bein-sports-xtra": "right bottom",
  };
  const posterPosition = posterPositions[channel.slug];
  return (
    <Link
      to="/live/$slug"
      params={{ slug: channel.slug }}
      className="plum-live-poster group relative flex w-60 shrink-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-card shadow-[0_10px_30px_rgba(0,0,0,0.22)] transition-all duration-300 hover:-translate-y-1 hover:border-purple-400/50 hover:shadow-[0_14px_38px_rgba(91,33,182,0.2)] focus-visible:-translate-y-1 sm:w-72"
    >
      <div className="relative aspect-video overflow-hidden bg-charcoal">
        {posterPosition ? (
          <div
            role="img"
            aria-label={`${channel.name} channel poster`}
            className="absolute inset-0"
            style={{ backgroundImage: "url('/channel-posters.svg')", backgroundSize: "200% 200%", backgroundPosition: posterPosition }}
          />
        ) : (
          <img src={channelArtwork.url} alt="Plum tree in a sunlit orchard" loading="lazy" decoding="async" className="plum-poster-art absolute inset-0 h-full w-full object-cover" />
        )}
        <div className="absolute inset-0 bg-fade-bottom" />
        {channel.logo_url && !posterPosition ? (
          <img src={channel.logo_url} alt={channel.name} loading="lazy" decoding="async" className="absolute bottom-3 left-3 h-12 w-16 object-contain" />
        ) : !posterPosition ? (
          <PlumMark className="absolute bottom-3 left-3 h-8 w-8 text-foreground" />
        ) : null}
        <span
          className={cn(
            "absolute left-3 top-3 flex items-center gap-1 rounded px-2 py-1 text-[10px] font-bold uppercase",
            channel.is_realtime ? "bg-live text-live-foreground" : "bg-secondary text-secondary-foreground",
          )}
        >
          <Radio className="h-3 w-3" /> {channel.is_realtime ? "Live" : "Playlist"}
        </span>
        <div aria-hidden="true" className="pointer-events-none absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full border border-foreground/30 bg-background/60 text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
          <Play className="h-4 w-4 fill-current" />
        </div>
      </div>
      <div className="p-3">
        <p className="truncate text-sm font-semibold">{channel.name}</p>
        <p className="truncate text-xs text-muted-foreground">{channel.description || "Watch now"}</p>
      </div>
    </Link>
  );
}


const GLOWSTREAM_PREVIEW_FALLBACK = "https://nonprofit-amanda-game-terry.trycloudflare.com/onair/live/live.m3u8";
const GLOWSTREAM_PREVIEW_CONFIG_ID = import.meta.env["VITE_GLOWSTREAM_CONFIG_ID"];
const GLOWSTREAM_PREVIEW_READ_TOKEN = import.meta.env["VITE_GLOWSTREAM_CONFIG_READ_TOKEN"];

export function GlowstreamPreviewCard() {
  const [streamUrl, setStreamUrl] = useState(GLOWSTREAM_PREVIEW_FALLBACK);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!GLOWSTREAM_PREVIEW_CONFIG_ID || !GLOWSTREAM_PREVIEW_READ_TOKEN) return;
    let active = true;
    const refresh = async () => {
      try {
        const endpoint = `https://edge-config.vercel.com/${encodeURIComponent(GLOWSTREAM_PREVIEW_CONFIG_ID)}/item/glowstream_url`;
        const response = await fetch(endpoint, {
          cache: "no-store",
          headers: { Authorization: `Bearer ${GLOWSTREAM_PREVIEW_READ_TOKEN}` },
        });
        if (!response.ok) return;
        const value: unknown = await response.json();
        if (active && typeof value === "string" &&
          /^https:\/\/[a-z0-9-]+\.trycloudflare\.com\/onair\/live\/live\.m3u8$/i.test(value)) {
          setStreamUrl(value);
        }
      } catch {
        // Keep the last known preview address; the full player reports playback errors.
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5 * 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    const network = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    // The silent home-page preview is optional; never fetch it on constrained data.
    if (network?.saveData || /^(slow-2g|2g|3g)$/i.test(network?.effectiveType ?? "")) return;
    const video = videoRef.current;
    if (!video) return;
    let hls: { destroy: () => void } | null = null;
    let cancelled = false;
    const start = async () => {
      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = streamUrl;
        void video.play().catch(() => {});
        return;
      }
      try {
        const { default: Hls } = await import("hls.js");
        if (cancelled || !Hls.isSupported()) return;
        const player = new Hls({ enableWorker: true, maxBufferLength: 8, backBufferLength: 0 });
        hls = player;
        player.loadSource(streamUrl);
        player.attachMedia(video);
        player.on(Hls.Events.MANIFEST_PARSED, () => {
          if (!cancelled) void video.play().catch(() => {});
        });
      } catch {
        // The card remains a branded live tile if preview playback is unsupported.
      }
    };
    void start();
    return () => {
      cancelled = true;
      hls?.destroy();
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [streamUrl]);

  return (
    <Link
      to="/live/$slug"
      params={{ slug: "glowstream" }}
      aria-label="Open GLOWSTREAM LIVE with sound"
      className="plum-live-feature group relative block w-[min(88vw,560px)] shrink-0 overflow-hidden rounded-2xl border border-purple-400/40 bg-[#100719] shadow-[0_0_34px_rgba(147,51,234,0.22)] transition-all hover:-translate-y-1 hover:border-purple-300/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-300"
    >
      <div className="relative aspect-video overflow-hidden bg-black">
        <video
          ref={videoRef}
          muted
          autoPlay
          playsInline
          preload="none"
          aria-label="Silent live channel preview"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-black/25" />
        <span className="absolute left-3 top-3 flex items-center gap-2 rounded-md bg-red-600 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-white">
          <span className="h-2 w-2 animate-pulse rounded-full bg-white" /> Live now
        </span>
        <span className="absolute right-3 top-3 rounded-md bg-black/65 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/90">Preview · muted</span>
        <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3 text-white">
          <div>
            <p className="font-display text-2xl tracking-wide sm:text-3xl">GLOWSTREAM LIVE</p>
            <p className="text-xs text-white/75">Tap to watch with sound</p>
          </div>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-purple-600 text-white shadow-lg transition-transform group-hover:scale-110">
            <Play className="h-5 w-5 fill-current" />
          </span>
        </div>
      </div>
    </Link>
  );
}

export function GlowstreamChannelCard() {
  return (
    <a
      href="/live/glowstream"
      className="group relative flex w-60 shrink-0 flex-col overflow-hidden rounded-lg border border-primary/40 bg-card shadow-[0_0_24px_rgba(147,51,234,0.16)] transition-transform duration-200 hover:-translate-y-1 focus-visible:-translate-y-1 sm:w-72"
    >
      <div className="relative aspect-video overflow-hidden bg-[#100719]">
        <img src={channelArtwork.url} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover opacity-35" />
        <div className="absolute inset-0 bg-gradient-to-br from-purple-950/70 via-[#170b25]/80 to-black/90" />
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-3xl tracking-[0.12em] text-white drop-shadow-lg">GLOWSTREAM</span>
          <span className="font-display text-xl tracking-[0.35em] text-purple-300">LIVE</span>
        </div>
        <span className="absolute left-3 top-3 flex items-center gap-1 rounded bg-red-600 px-2 py-1 text-[10px] font-bold uppercase text-white">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> Live now
        </span>
        <div aria-hidden="true" className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-black/50 text-white transition-colors group-hover:bg-primary">
          <Play className="h-4 w-4 fill-current" />
        </div>
      </div>
      <div className="p-3">
        <p className="truncate text-sm font-semibold">GLOWSTREAM LIVE</p>
        <p className="truncate text-xs text-muted-foreground">Non-stop movies · Join the live broadcast</p>
      </div>
    </a>
  );
}

export function Row({
  heading,
  children,
  action,
}: {
  heading: string;
  children: ReactNode;
  action?: ReactNode | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section className="group/row relative mt-8 overflow-hidden rounded-2xl border border-purple-400/20 bg-gradient-to-br from-[#1b0b2a] via-[#100817] to-[#08050b] py-5 shadow-[0_18px_55px_rgba(91,33,182,0.12)]" aria-label={heading}>
      <div className="mb-3 flex items-end justify-between px-4 md:px-8">
        <h2 className="font-display text-2xl tracking-wide md:text-3xl">{heading}</h2>
        {action}
      </div>
      <div className="relative">
        <div ref={ref} className="scrollbar-none flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-5 pt-2 md:px-8">
          {children}
        </div>
        <button
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => scroll(-1)}
          className="absolute inset-y-0 left-0 hidden w-10 items-center justify-center bg-background/60 opacity-0 transition-opacity group-hover/row:opacity-100 md:flex"
        >
          <ChevronLeft className="h-7 w-7" />
        </button>
        <button
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => scroll(1)}
          className="absolute inset-y-0 right-0 hidden w-10 items-center justify-center bg-background/60 opacity-0 transition-opacity group-hover/row:opacity-100 md:flex"
        >
          <ChevronRight className="h-7 w-7" />
        </button>
      </div>
    </section>
  );
}

export function TitleGrid({ titles }: { titles: Title[] }) {
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
      {titles.map((t) => (
        <Link
          key={t.id}
          to="/title/$id"
          params={{ id: t.id }}
          className="group block overflow-hidden rounded-md bg-card transition-transform hover:scale-[1.03] focus-visible:scale-[1.03]"
        >
          <div className="relative aspect-[2/3]">
            <Img src={t.poster_url ?? t.backdrop_url} alt={t.title} className="absolute inset-0 h-full w-full" />
          </div>
          <p className="truncate px-2 py-1.5 text-xs font-medium text-muted-foreground group-hover:text-foreground">
            {t.title}
          </p>
        </Link>
      ))}
    </div>
  );
}

export function Spinner({ className }: { className?: string | undefined }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn("h-10 w-10 animate-spin rounded-full border-2 border-foreground/20 border-t-foreground", className)}
    />
  );
}

export function EmptyState({ title, body }: { title: string; body?: string | undefined }) {
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <p className="font-display text-3xl">{title}</p>
      {body && <p className="mt-2 text-sm text-muted-foreground">{body}</p>}
    </div>
  );
}

export function SABCPlusChannelCard({ name, number }: { name: string; number: string }) {
  return (
    <div
      aria-disabled="true"
      aria-label={`${name} is not available for in-app playback yet`}
      className="relative flex w-60 shrink-0 flex-col overflow-hidden rounded-lg border border-border bg-card opacity-90 sm:w-72"
    >
      <div className="relative flex aspect-video items-center justify-center overflow-hidden bg-gradient-to-br from-[#173b68] via-[#126b83] to-[#14233d]">
        <div className="text-center text-white">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-white/75">PLUM TV</p>
          <p className="mt-1 font-display text-4xl font-bold">{number}</p>
          <p className="text-sm font-semibold">{name}</p>
        </div>
        <span className="absolute left-3 top-3 rounded bg-black/30 px-2 py-1 text-[10px] font-bold uppercase text-white">Not connected</span>
        <div aria-hidden="true" className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-black/50 text-white">
          <Play className="h-4 w-4 fill-current" />
        </div>
      </div>
    </div>
  );
}
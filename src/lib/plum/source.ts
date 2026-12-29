// Decides how a video link should be played. Pure so it can be unit-tested.
export type SourceType = "video" | "hls" | "embed" | "internal" | "dash" | "unknown" | "invalid";

export type SourceInfo = {
  type: SourceType;
  url: string;
  /** Live channel slug when type === "internal". */
  slug?: string | undefined;
};

const VIDEO_EXT = /\.(mp4|m4v|webm|mov|ogv|ogg|mkv)$/i;
const HLS_EXT = /\.m3u8$/i;
const DASH_EXT = /\.mpd$/i;

function googleDriveEmbed(u: URL): string | null {
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== "drive.google.com" && host !== "docs.google.com") return null;

  const filePath = u.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]{10,})(?:\/|$)/);
  const id = filePath?.[1] ?? u.searchParams.get("id");
  if (!id || !/^[A-Za-z0-9_-]{10,}$/.test(id)) return null;

  const preview = new URL(`https://drive.google.com/file/d/${id}/preview`);
  const resourceKey = u.searchParams.get("resourcekey");
  if (resourceKey) preview.searchParams.set("resourcekey", resourceKey);
  return preview.href;
}

function googleDriveDirect(u: URL): string | null {
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== "drive.google.com" && host !== "docs.google.com") return null;
  const filePath = u.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]{10,})(?:\/|$)/);
  const id = filePath?.[1] ?? u.searchParams.get("id");
  if (!id || !/^[A-Za-z0-9_-]{10,}$/.test(id)) return null;
  const direct = new URL("https://drive.google.com/uc");
  direct.searchParams.set("export", "download");
  direct.searchParams.set("id", id);
  const resourceKey = u.searchParams.get("resourcekey");
  if (resourceKey) direct.searchParams.set("resourcekey", resourceKey);
  return direct.href;
}

function youtubeEmbed(u: URL): string | null {
  const host = u.hostname.replace(/^www\.|^m\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1);
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else if (u.pathname.startsWith("/embed/") || u.pathname.startsWith("/shorts/") || u.pathname.startsWith("/live/"))
      id = u.pathname.split("/")[2] ?? null;
  }
  return id ? `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1` : null;
}

function vimeoEmbed(u: URL): string | null {
  const host = u.hostname.replace(/^www\./, "");
  if (host !== "vimeo.com" && host !== "player.vimeo.com") return null;
  const id = u.pathname.split("/").filter(Boolean).find((p) => /^\d+$/.test(p));
  return id ? `https://player.vimeo.com/video/${id}?autoplay=1` : null;
}

function facebookEmbed(u: URL): string | null {
  const host = u.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
  if (host !== "fb.watch" && host !== "facebook.com" && !host.endsWith(".facebook.com")) return null;
  return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(u.href)}&show_text=0&width=1280`;
}

/**
 * Classify a link by its shape. `storedType` (detected by the admin probe when the
 * link was saved) wins over guesses, except for links we can resolve ourselves.
 */
export function classifySource(raw: string | null | undefined, appOrigin: string, storedType?: string | null | undefined): SourceInfo {
  const url = (raw ?? "").trim();
  if (!url) return { type: "invalid", url };

  // Files uploaded to PLUM TV storage
  if (url.startsWith("/media/")) return { type: HLS_EXT.test(url) ? "hls" : "video", url };

  let parsed: URL;
  try {
    parsed = new URL(url, appOrigin);
  } catch {
    return { type: "invalid", url };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return { type: "invalid", url };

  // Try Google's direct-download endpoint in PLUM's HTML5 player first.
  // If Drive blocks direct playback, VideoPlayer falls back to Google's preview.
  const driveDirect = googleDriveDirect(parsed);
  if (driveDirect) return { type: "video", url: driveDirect };

  // VCDN's hosted player is an iframe, not a raw video file.
  if (parsed.hostname === "embed.vcdn.me" && parsed.pathname.split("/").filter(Boolean).length >= 1) {
    return { type: "embed", url: parsed.href };
  }

  const sameOrigin = parsed.origin === new URL(appOrigin).origin;
  const live = parsed.pathname.match(/^\/live\/([^/]+)\/?$/);
  if (sameOrigin && live?.[1]) return { type: "internal", url, slug: decodeURIComponent(live[1]) };

  const yt = youtubeEmbed(parsed);
  if (yt) return { type: "embed", url: yt };
  const vm = vimeoEmbed(parsed);
  if (vm) return { type: "embed", url: vm };
  const fb = facebookEmbed(parsed);
  if (fb) return { type: "embed", url: fb };

  if (HLS_EXT.test(parsed.pathname)) return { type: "hls", url: parsed.href };
  if (VIDEO_EXT.test(parsed.pathname)) return { type: "video", url: parsed.href };
  if (DASH_EXT.test(parsed.pathname)) return { type: "dash", url: parsed.href };

  if (storedType === "video" || storedType === "hls" || storedType === "embed") {
    return { type: storedType, url: parsed.href };
  }
  return { type: "unknown", url: parsed.href };
}

/** Map an HTTP content-type (from the admin link check) to a source type. */
export function typeFromContentType(contentType: string | null | undefined): SourceType {
  const ct = (contentType ?? "").toLowerCase();
  if (!ct) return "unknown";
  if (ct.includes("mpegurl")) return "hls";
  if (ct.includes("dash+xml")) return "dash";
  if (ct.startsWith("video/") || ct.startsWith("audio/") || ct === "application/mp4" || ct === "application/x-mp4") return "video";
  if (ct.includes("text/html")) return "embed";
  if (ct.includes("octet-stream") || ct.includes("binary/")) return "video";
  return "unknown";
}

export const SOURCE_LABEL: Record<SourceType, string> = {
  video: "Direct video file",
  hls: "HLS stream",
  embed: "Web page / external player",
  internal: "PLUM TV live channel",
  dash: "DASH stream (not supported)",
  unknown: "Unknown – will try to play",
  invalid: "Invalid link",
};

/** Prefer the current PLUM screen-broadcast URL over an older saved stream address. */
export function resolvePrumSportPlaybackUrl(dynamicUrl: string, databaseUrl: string): string {
  if (dynamicUrl && /^https:\/\//i.test(dynamicUrl)) return dynamicUrl;
  if (!databaseUrl) return "";
  try {
    const saved = new URL(databaseUrl);
    if (
      /^(?:[a-z0-9-]+\.trycloudflare\.com|[a-z0-9-]+\.app\.lhr\.life)$/i.test(saved.hostname) &&
      saved.pathname === "/plum-screen/live.m3u8"
    ) {
      return "https://plum-rtmp-hls-ingest-production.up.railway.app/hls/live/plumtv/index.m3u8";
    }
    return saved.href;
  } catch {
    return databaseUrl;
  }
}

/** Identify a media file from a small byte-range response when servers mislabel MIME types. */
export function sniffMediaSignature(bytes: Uint8Array): SourceType {
  if (bytes.length >= 8) {
    const signature = String.fromCharCode(...bytes.slice(4, 8));
    if (signature === "ftyp") return "video";
  }
  const prefix = new TextDecoder().decode(bytes.slice(0, 256)).replace(/^\uFEFF/, "").trimStart().toLowerCase();
  if (prefix.startsWith("#extm3u")) return "hls";
  if (prefix.startsWith("<!doctype html") || prefix.startsWith("<html")) return "embed";
  return "unknown";
}

/** RTMP is a publishing protocol, not a browser playback URL. */
export function isBrowserPlayableSourceUrl(value: string | null | undefined): boolean {
  const url = String(value ?? "").trim();
  if (!url) return false;
  return !/^(?:rtmp|rtmps):\/\//i.test(url) && !/^\/live(?:\/|$)/i.test(url);
}
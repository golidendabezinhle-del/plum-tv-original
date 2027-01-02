import {
  ArrowLeft,
  Captions,
  ExternalLink,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Share2,
  Settings,
  SkipForward,
  Smartphone,
  Sun,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type HlsType from "hls.js";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { saveRecordedProgram } from "@/lib/plum/recording.functions";
import { uploadMedia } from "@/lib/plum/upload";
import { classifySource, type SourceType } from "@/lib/plum/source";
import { formatTime } from "@/lib/plum/format";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type NextItem = { label: string; go: () => void } | null;

type Props = {
  src: string;
  storedType?: string | null | undefined;
  subtitleUrl?: string | null | undefined;
  title: string;
  shareUrl?: string | undefined;
  subtitle?: string | undefined;
  poster?: string | null | undefined;
  startAt?: number | undefined;
  /** Genuine real-time stream: no timeline or seeking. */
  realtime?: boolean | undefined;
  /** TV-channel mode: join at `startAt` silently and jump back to the live point after a pause. */
  livePosition?: (() => number) | undefined;
  badge?: React.ReactNode | undefined;
  next?: NextItem | undefined;
  /** "countdown" for episodes, "immediate" for channel playlists. */
  nextMode?: "countdown" | "immediate" | undefined;
  autoNext?: boolean | undefined;
  onAutoNextChange?: ((v: boolean) => void) | undefined;
  onProgress?: ((position: number, duration: number) => void) | undefined;
  /** Called once when playback genuinely starts for this player instance. */
  onPlayStart?: (() => void) | undefined;
  onEnded?: (() => void) | undefined;
  onBack: () => void;
  onInternal?: ((slug: string) => void) | undefined;
  sidePanel?: React.ReactNode | undefined;
  /** Only set after the live-channel route confirms the signed-in user has the admin role. */
  recordingAdmin?: boolean | undefined;
  recordingChannel?: string | undefined;
  recordingProgram?: string | undefined;
};

type Level = { index: number; label: string; height: number };
const QUALITY_PRESETS = [360, 480, 750, 1008] as const;
function closestQualityLevel(levels: Level[], target: number): Level | undefined {
  if (!levels.length) return undefined;
  return levels.reduce((best, item) => Math.abs(item.height - target) < Math.abs(best.height - target) ? item : best);
}
type Track = { index: number; label: string };

const PREFS = "plumtv.player.v1";
function readPrefs(): { volume: number; muted: boolean; brightness: number } {
  try {
    return { volume: 1, muted: false, brightness: 1, ...JSON.parse(localStorage.getItem(PREFS) ?? "{}") };
  } catch {
    return { volume: 1, muted: false, brightness: 1 };
  }
}

function mediaErrorMessage(code: number | undefined, type: SourceType) {
  switch (code) {
    case 2:
      return "Network problem while loading the video. Check your connection and try again.";
    case 3:
      return "This video file is damaged or uses a format your device can't decode.";
    case 4:
      return type === "hls"
        ? "This stream can't be played. The server may block playback from other sites (CORS) or the stream is offline."
        : "This link can't be played here. It may be a web page instead of a video file, or the server blocks playback from other sites.";
    default:
      return "Playback failed. Try again in a moment.";
  }
}

async function toVttBlob(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    let text = await res.text();
    if (!text.trimStart().startsWith("WEBVTT")) {
      text = "WEBVTT\n\n" + text.replace(/\r/g, "").replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g, "$1.$2");
    }
    return URL.createObjectURL(new Blob([text], { type: "text/vtt" }));
  } catch {
    return null;
  }
}

export function VideoPlayer(props: Props) {
  const { src, storedType, subtitleUrl, title, shareUrl, subtitle, poster, startAt = 0, realtime, livePosition, badge, next, nextMode = "countdown", autoNext = true, onAutoNextChange, onProgress, onPlayStart, onEnded, onBack, onInternal, sidePanel, recordingAdmin = false, recordingChannel, recordingProgram } = props;

  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<HlsType | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tapRef = useRef<{ t: number; timer?: ReturnType<typeof setTimeout> | undefined }>({ t: 0 });
  const lastSaved = useRef(0);
  const playCounted = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunks = useRef<Blob[]>([]);
  const [recordingState, setRecordingState] = useState<"idle" | "recording" | "paused" | "saving">("idle");
  const [recordingProgress, setRecordingProgress] = useState<number | null>(null);
  useEffect(() => () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try { recorder.stop(); } catch { /* already stopping */ }
    }
  }, []);

  const [origin, setOrigin] = useState("https://plum.tv");
  useEffect(() => setOrigin(window.location.origin), []);
  const [resolvedVcdnSrc, setResolvedVcdnSrc] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setResolvedVcdnSrc(null);
    let parsed: URL | null = null;
    try { parsed = new URL(src); } catch { /* not an absolute URL */ }
    if (parsed?.hostname === "embed.vcdn.me") {
      void fetch(`/api/vcdn-playback?url=${encodeURIComponent(src)}`, { credentials: "same-origin", cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) return null;
          const data = await response.json() as { playbackUrl?: string };
          return typeof data.playbackUrl === "string" ? data.playbackUrl : null;
        })
        .then((url) => { if (active && url) setResolvedVcdnSrc(url); })
        .catch(() => { /* keep the VCDN embed as a fallback if direct playback is unavailable */ });
    }
    return () => { active = false; };
  }, [src]);
  const playableSrc = resolvedVcdnSrc ?? src;
  const nativeBridgeAvailable =
    typeof window !== "undefined" &&
    typeof (window as Window & { PlumNative?: { playStream?: (url: string, title: string, startAtSeconds: number) => void } }).PlumNative?.playStream === "function";
  const info = useMemo(() => {
    const classified = classifySource(playableSrc, origin, resolvedVcdnSrc ? "hls" : storedType);
    // In the Android APK, Google Drive must stay inside its own preview player.
    // Do not pass Drive's download endpoint to the native Media3 player.
    if (!nativeBridgeAvailable) return classified;
    try {
      const parsed = new URL(playableSrc, origin);
      const host = parsed.hostname.toLowerCase().replace(/^www[.]/, "");
      if (host !== "drive.google.com" && host !== "docs.google.com") return classified;
      const pathParts = parsed.pathname.split("/").filter(Boolean);
      const id = pathParts[0] === "file" && pathParts[1] === "d"
        ? pathParts[2]
        : parsed.searchParams.get("id");
      if (!id || !/^[A-Za-z0-9_-]{10,}$/.test(id)) return classified;
      const preview = new URL(`https://drive.google.com/file/d/${id}/preview`);
      const resourceKey = parsed.searchParams.get("resourcekey");
      if (resourceKey) preview.searchParams.set("resourcekey", resourceKey);
      return { type: "embed" as const, url: preview.href };
    } catch {
      return classified;
    }
  }, [playableSrc, origin, storedType, resolvedVcdnSrc, nativeBridgeAvailable]);
  const [forceEmbed, setForceEmbed] = useState(false);
  const mode: SourceType = forceEmbed ? "embed" : info.type;
  const broadcast = !!livePosition;
  // External players can't be seeked from here; ask them to start at the live point instead.
  const embedUrl = useMemo(() => {
    let base = info.url;
    try {
      const parsed = new URL(info.url);
      if (parsed.hostname === "drive.google.com" && parsed.pathname === "/uc") {
        const id = parsed.searchParams.get("id");
        if (id) {
          const preview = new URL(`https://drive.google.com/file/d/\${id}/preview`);
          const resourceKey = parsed.searchParams.get("resourcekey");
          if (resourceKey) preview.searchParams.set("resourcekey", resourceKey);
          base = preview.href;
        }
      }
    } catch { /* keep the original embed URL */ }
    if (!broadcast || startAt < 2) return base;
    const sec = Math.floor(startAt);
    if (/youtube(-nocookie)?\.com\/embed\//.test(base)) return `\${base}&start=\${sec}`;
    if (/player\.vimeo\.com\/video\//.test(base)) return `\${base}#t=\${sec}s`;
    return base;
  }, [broadcast, startAt, info.url]);

  const [playerMode, setPlayerMode] = useState<1 | 2>(1);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsTap, setNeedsTap] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [brightness, setBrightness] = useState(1);
  const [showBright, setShowBright] = useState(false);
  const [controls, setControls] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [levels, setLevels] = useState<Level[]>([]);
  const [level, setLevel] = useState(-1);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [track, setTrack] = useState(-1);
  const [ripple, setRipple] = useState<{ side: "left" | "right"; key: number } | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [resumed, setResumed] = useState<number | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [vttUrl, setVttUrl] = useState<string | null>(null);
  const [prefsLoaded, setPrefsLoaded] = useState(false);

  // The Android native player reports back after its playback screen opens;
  // route-level callbacks then record the same play as the web player.
  useEffect(() => {
    const onNativePlaybackStarted = () => {
      if (playCounted.current) return;
      playCounted.current = true;
      onPlayStart?.();
    };
    window.addEventListener("plum-native-playback-started", onNativePlaybackStarted);
    return () => window.removeEventListener("plum-native-playback-started", onNativePlaybackStarted);
  }, [onPlayStart]);

  useEffect(() => {
    const prefs = readPrefs();
    setVolume(prefs.volume);
    setMuted(prefs.muted);
    setBrightness(prefs.brightness);
    setPrefsLoaded(true);
  }, []);

  useEffect(() => {
    if (!prefsLoaded) return;
    try {
      localStorage.setItem(PREFS, JSON.stringify({ volume, muted, brightness }));
    } catch {
      /* ignore */
    }
    const v = videoRef.current;
    if (v) {
      v.volume = volume;
      v.muted = muted;
    }
  }, [volume, muted, brightness, prefsLoaded]);

  // Internal channel links navigate instead of playing
  useEffect(() => {
    if (info.type === "internal" && info.slug) onInternal?.(info.slug);
  }, [info, onInternal]);

  // Subtitles (VTT or SRT → VTT)
  useEffect(() => {
    let url: string | null = null;
    setVttUrl(null);
    if (subtitleUrl) {
      toVttBlob(subtitleUrl).then((u) => {
        url = u;
        setVttUrl(u);
      });
    }
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [subtitleUrl]);

  // Attach source
  useEffect(() => {
    setForceEmbed(false);
  }, [src]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || (mode !== "video" && mode !== "hls" && mode !== "unknown")) return;
    setError(null);
    setWaiting(true);
    setNeedsTap(false);
    setLevels([]);
    setLevel(-1);
    setTime(0);
    setDuration(0);
    let cancelled = false;

    // In the installed Android APK, hand direct media streams to AndroidX Media3.
    // The website keeps using its existing in-page player because this bridge exists only in the APK.
    const nativePlayer = (window as unknown as {
      PlumNative?: { playStream: (url: string, title: string, startAtSeconds: number) => void };
    }).PlumNative;
    // Use Media3 for the same-phone Prism/MediaMTX HLS stream. WebView HLS can fail
    // on Android because the page origin differs from the loopback stream origin.
    // Keep other HLS streams in the WebView so their browser session cookies remain available.
    let isLocalPrumSportHls = false;
    try {
      const localUrl = new URL(info.url, window.location.origin);
      isLocalPrumSportHls =
        localUrl.protocol === "http:" &&
        (localUrl.hostname === "127.0.0.1" || localUrl.hostname === "localhost") &&
        localUrl.port === "8888" &&
        localUrl.pathname.endsWith(".m3u8");
    } catch { /* not a valid local stream URL */ }
    if (typeof nativePlayer?.playStream === "function" && (mode === "video" || isLocalPrumSportHls)) {
      setWaiting(false);
      nativePlayer.playStream(new URL(info.url, window.location.origin).toString(), title, broadcast ? 0 : startAt);
      return () => { cancelled = true; };
    }

    const start = () => {
      // Keep normal playback speed without overriding the viewer's saved volume or mute choice.
      v.defaultPlaybackRate = 1;
      v.playbackRate = 1;
      v.preservesPitch = true;
      v.play().then(
        () => setNeedsTap(false),
        () => !cancelled && setNeedsTap(true),
      );
    };

    if (mode === "hls" && !v.canPlayType("application/vnd.apple.mpegurl")) {
      import("hls.js").then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) {
          setError("Your browser can't play HLS streams.");
          return;
        }
        const hls = new Hls({
          enableWorker: true,
          // MediaMTX HLS uses an hlsSession cookie for the master, media playlists, and segments.
          // Preserve that session across every cross-origin HLS request.
          xhrSetup: (xhr) => { xhr.withCredentials = true; },
          startPosition: startAt > (broadcast ? 1 : 5) ? startAt : -1,
          capLevelToPlayerSize: true,
          // Mobile-data-friendly defaults: keep a short buffer and cap auto quality at 480p where available.
          maxBufferLength: 12,
          maxMaxBufferLength: 16,
          backBufferLength: 8,
          ...(realtime
            ? { liveSyncDurationCount: 2, liveMaxLatencyDurationCount: 5, maxLiveSyncPlaybackRate: 1 }
            : {}),
        });
        hlsRef.current = hls;
        hls.on(Hls.Events.MANIFEST_PARSED, (_e, d) => {
          if (d.levels.length > 1) {
            const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
            const appDataSaver = localStorage.getItem("plumtv.data-saver.v1") !== "0";
            const maxHeight = appDataSaver || connection?.saveData || /(^|-)2g|3g/i.test(connection?.effectiveType ?? "") ? 360 : 480;
            const lowDataIndex = d.levels.reduce((best, candidate, index) => {
              const current = d.levels[best]!;
              const candidateUnderLimit = (candidate.height || 0) > 0 && candidate.height <= maxHeight;
              const currentUnderLimit = (current.height || 0) > 0 && current.height <= maxHeight;
              if (candidateUnderLimit !== currentUnderLimit) return candidateUnderLimit ? index : best;
              if (candidateUnderLimit) return (candidate.height || 0) > (current.height || 0) ? index : best;
              return (candidate.bitrate || Number.MAX_SAFE_INTEGER) < (current.bitrate || Number.MAX_SAFE_INTEGER) ? index : best;
            }, 0);
            hls.autoLevelCapping = lowDataIndex;
            hls.startLevel = lowDataIndex;
          }
          const lv = d.levels
            .map((l, index) => ({ index, height: l.height || 0, label: l.height ? `${l.height}p` : `${Math.round((l.bitrate || 0) / 1000)} kbps` }))
            .sort((a, b) => parseInt(b.label) - parseInt(a.label));
          setLevels(lv.length > 1 ? lv : []);
          start();
        });
        hls.on(Hls.Events.ERROR, (_e, d) => {
          if (!d.fatal) return;
          if (d.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
            return;
          }
          setWaiting(false);
          setError(
            d.type === Hls.ErrorTypes.NETWORK_ERROR
              ? "The stream couldn't be loaded. It may be offline, private, or blocked for other sites (CORS)."
              : "This stream can't be played.",
          );
        });
        hls.loadSource(info.url);
        hls.attachMedia(v);
      }).catch((error: unknown) => {
        if (cancelled) return;
        console.warn("[PLUM TV] Could not load the HLS playback engine:", error);
        setWaiting(false);
        setError("The HLS player could not be loaded. Check your connection and try again.");
      });
    } else {
      // Register metadata handling before loading the source. On fast/cached
      // uploads, metadata can arrive immediately; registering afterwards can
      // miss the event and leave every viewer at 00:00.
      const seekToChannelPosition = () => {
        if (cancelled) return;
        if (broadcast && startAt > 1) {
          if (Number.isFinite(v.duration) && startAt >= v.duration - 1) {
            setError("The channel schedule points past the end of this video. Its saved runtime may be incorrect.");
            setWaiting(false);
            return;
          }
          try {
            const onSeeked = () => {
              v.removeEventListener("seeked", onSeeked);
              if (!cancelled) start();
            };
            v.addEventListener("seeked", onSeeked, { once: true });
            v.currentTime = startAt;
            if (!v.seeking) {
              v.removeEventListener("seeked", onSeeked);
            } else {
              return;
            }
          } catch {
            setError("This video cannot seek to the live channel position. Use a direct MP4/WebM video link.");
            setWaiting(false);
            return;
          }
        }
        start();
      };
      v.addEventListener("loadedmetadata", seekToChannelPosition, { once: true });
      v.src = info.url;
      v.load();
    }
    return () => {
      cancelled = true;
      hlsRef.current?.destroy();
      hlsRef.current = null;
      v.removeAttribute("src");
      v.load();
    };
  }, [mode, info.url, retryKey, startAt, broadcast, title]);

  // Video events
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onMeta = () => {
      setDuration(v.duration);
      if (broadcast) {
        // Initial channel seeking is handled before playback starts.
      } else if (startAt > 5 && isFinite(v.duration) && startAt < v.duration - 10 && v.currentTime < 1) {
        v.currentTime = startAt;
        setResumed(startAt);
        setTimeout(() => setResumed(null), 6000);
      }
    };
    const onTime = () => {
      // In channel mode the wall-clock schedule is authoritative. Native browser
      // controls (Player 2) must not let one viewer drift away from everyone else.
      if (livePosition && isFinite(v.duration)) {
        const live = livePosition();
        if (live >= 0 && live < v.duration && Math.abs(v.currentTime - live) > 8) {
          v.currentTime = live;
        }
      }
      setTime(v.currentTime);
      if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1));
      if (onProgress && Math.abs(v.currentTime - lastSaved.current) > 5) {
        lastSaved.current = v.currentTime;
        onProgress(v.currentTime, v.duration);
      }
    };
    const onRateChange = () => {
      if (v.playbackRate !== 1) v.playbackRate = 1;
      if (v.defaultPlaybackRate !== 1) v.defaultPlaybackRate = 1;
    };
    const onPlay = () => {
      onRateChange();
      setPlaying(true);
      // Like real TV: after a pause you rejoin what's on air now
      if (livePosition && isFinite(v.duration)) {
        const live = livePosition();
        if (Math.abs(v.currentTime - live) > 4 && live < v.duration) v.currentTime = live;
      }
    };
    const onPause = () => {
      setPlaying(false);
      onProgress?.(v.currentTime, v.duration);
    };
    const onWait = () => setWaiting(true);
    const onReady = () => setWaiting(false);
    const onPlaying = () => {
      setWaiting(false);
      if (!playCounted.current) {
        playCounted.current = true;
        onPlayStart?.();
      }
    };
    const onErr = () => {
      if (hlsRef.current) return;
      try {
        const failedUrl = new URL(info.url);
        if (failedUrl.hostname === "drive.google.com" && failedUrl.pathname === "/uc") {
          setWaiting(false);
          setError("Google Drive did not provide a playable video stream. PLUM has kept its own player open instead of switching to Google's preview. This file needs a direct streaming source or to be hosted on PLUM's video storage.");
          return;
        }
      } catch { /* use normal media error handling */ }
      const code = v.error?.code;
      if (mode === "unknown" && code === 4 && !broadcast) {
        setWaiting(false);
        setError("This link is a web page rather than a playable video stream. Use a direct MP4 or HLS (.m3u8) source for PLUM's custom controls.");
        return;
      }
      if (mode === "unknown" && code === 4 && broadcast) {
        setWaiting(false);
        setError("This source is a web page, not a seekable video stream. A live TV channel needs a direct MP4 or HLS (.m3u8) link.");
        return;
      }
      setWaiting(false);
      setError(mediaErrorMessage(code, mode));
    };
    const onEnd = () => {
      onProgress?.(v.duration, v.duration);
      onEnded?.();
      if (next && autoNext) {
        if (nextMode === "immediate") next.go();
        else setCountdown(5);
      }
    };
    const onTracks = () => {
      const list: Track[] = [];
      for (let i = 0; i < v.textTracks.length; i++) {
        const t = v.textTracks[i]!;
        if (t.kind === "subtitles" || t.kind === "captions") list.push({ index: i, label: t.label || t.language || `Track ${i + 1}` });
        if (t.mode === "showing") setTrack(i);
      }
      setTracks(list);
    };
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("durationchange", onMeta);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("play", onPlay);
    v.addEventListener("ratechange", onRateChange);
    v.addEventListener("pause", onPause);
    v.addEventListener("waiting", onWait);
    v.addEventListener("playing", onPlaying);
    v.addEventListener("canplay", onReady);
    v.addEventListener("error", onErr);
    v.addEventListener("ended", onEnd);
    v.textTracks.addEventListener("addtrack", onTracks);
    v.textTracks.addEventListener("removetrack", onTracks);
    onTracks();
    return () => {
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("durationchange", onMeta);
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("play", onPlay);
      v.removeEventListener("ratechange", onRateChange);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("waiting", onWait);
      v.removeEventListener("playing", onPlaying);
      v.removeEventListener("canplay", onReady);
      v.removeEventListener("error", onErr);
      v.removeEventListener("ended", onEnd);
      v.textTracks.removeEventListener("addtrack", onTracks);
      v.textTracks.removeEventListener("removetrack", onTracks);
    };
  }, [mode, info.url, startAt, broadcast, livePosition, onProgress, onPlayStart, onEnded, next, autoNext, nextMode]);

  // Save progress on leave
  useEffect(() => {
    const v = videoRef.current;
    return () => {
      if (v && v.currentTime > 0) onProgress?.(v.currentTime, v.duration);
    };
  }, [onProgress]);

  // Next-episode countdown
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      next?.go();
      return;
    }
    const t = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
  }, [countdown, next]);
  useEffect(() => setCountdown(null), [src]);

  // Controls auto-hide
  const poke = useCallback(() => {
    setControls(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) setControls(false);
    }, 3500);
  }, []);
  useEffect(() => {
    if (!playing) setControls(true);
    else poke();
  }, [playing, poke]);

  // Fullscreen state
  useEffect(() => {
    const on = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  const startProgramRecording = useCallback(() => {
    const video = videoRef.current as (HTMLVideoElement & { captureStream?: () => MediaStream }) | null;
    if (!recordingAdmin) return;
    if (!video || typeof video.captureStream !== "function" || typeof MediaRecorder === "undefined") {
      toast.error("This device cannot record the player directly. Update PLUM TV or use a supported Android WebView.");
      return;
    }
    try {
      const stream = video.captureStream();
      if (!stream.getVideoTracks().length || !stream.getAudioTracks().length) {
        stream.getTracks().forEach((track) => track.stop());
        toast.error("This stream does not expose both video and programme audio for recording. Nothing was saved.");
        return;
      }
      const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
        .find((type) => MediaRecorder.isTypeSupported(type));
      if (!mimeType) {
        stream.getTracks().forEach((track) => track.stop());
        toast.error("This device does not support the required video-and-audio recording format.");
        return;
      }
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_500_000, audioBitsPerSecond: 96_000 });
      recordingChunks.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) recordingChunks.current.push(event.data); };
      recorder.onerror = () => {
        setRecordingState("idle");
        stream.getTracks().forEach((track) => track.stop());
        toast.error("Recording stopped because the player capture failed.");
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(recordingChunks.current, { type: recorder.mimeType || "video/webm" });
        recordingChunks.current = [];
        if (blob.size < 128 * 1024) {
          setRecordingState("idle");
          toast.error("Recording was too short or empty; no episode was created.");
          return;
        }
        setRecordingState("saving");
        setRecordingProgress(0);
        let titleId: string | null = null;
        let storagePath: string | null = null;
        try {
          const channelName = recordingChannel || title;
          const programName = recordingProgram || title;
          const episodeName = programName.trim() || "Recorded programme";
          const safeBase = episodeName.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 60) || "recorded-program";
          const file = new File([blob], `${safeBase}-${Date.now()}.webm`, { type: blob.type || "video/webm" });
          const videoUrl = await uploadMedia("videos", file, setRecordingProgress);
          await saveRecordedProgram({ data: { title: episodeName, channelName, posterUrl: poster ?? null, videoUrl } });
          toast.success("Recording uploaded as a draft episode. Approve it in Admin → Content to publish.");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not save the recording.");
        } finally {
          setRecordingState("idle");
          setRecordingProgress(null);
        }
      };
      recorder.start(1000);
      recorderRef.current = recorder;
      setRecordingState("recording");
      toast.success("Programme recording started.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not start recording.");
    }
  }, [recordingAdmin, recordingChannel, recordingProgram, title, poster]);

  const pauseProgramRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder?.state === "recording") {
      recorder.pause();
      setRecordingState("paused");
    }
  }, []);

  const resumeProgramRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder?.state === "paused") {
      recorder.resume();
      setRecordingState("recording");
    }
  }, []);

  const finishProgramRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      setRecordingState("saving");
      recorder.stop();
      recorderRef.current = null;
    }
  }, []);

  const shareContent = useCallback(async () => {
    const url = shareUrl || (typeof window !== "undefined" ? `https://plum.aclclouds.online${window.location.pathname}${window.location.search}${window.location.hash}` : "");
    const text = `Watch "${title}" on PLUM TV!`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${title} — PLUM TV`, text, url });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        toast.success("PLUM TV link copied!");
      } else {
        toast.error("Sharing isn't available on this device.");
      }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") {
        toast.error("Could not share this content.");
      }
    }
  }, [shareUrl, title]);

  const seekBy = useCallback(
    (d: number) => {
      const v = videoRef.current;
      if (!v || realtime || broadcast) return;
      v.currentTime = Math.max(0, Math.min((v.duration || 0) - 0.5, v.currentTime + d));
      poke();
    },
    [poke, realtime, broadcast],
  );

  const toggleFullscreen = useCallback(async () => {
    const el = rootRef.current;
    const v = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;

    if (document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch { /* browser may block exit */ }
      try { screen.orientation?.unlock?.(); } catch { /* browser may not support unlock */ }
      return;
    }

    // Enter fullscreen first. Android browsers can reject an orientation lock
    // if it races the fullscreen transition.
    let enteredFullscreen = false;
    try {
      if (el?.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: "hide" });
        enteredFullscreen = true;
      } else if (v?.webkitEnterFullscreen) {
        v.webkitEnterFullscreen();
        enteredFullscreen = true;
      }
    } catch {
      // Try orientation locking independently for partial browser support.
    }

    let lockedLandscape = false;
    try {
      const orientation = screen.orientation as ScreenOrientation & { lock?: (value: string) => Promise<void> };
      if (orientation?.lock) {
        await orientation.lock("landscape");
        lockedLandscape = true;
      }
    } catch {
      // Some embedded browsers do not expose orientation locking.
    }

    if (!enteredFullscreen || !lockedLandscape) {
      setRotateMsg("Turn your phone sideways. If fullscreen is blocked, open PLUM TV in Chrome and tap the full-screen button.");
      window.setTimeout(() => setRotateMsg(null), 5000);
    }
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      // Fullscreen/orientation requests must be made directly inside the tap gesture.
      if (!document.fullscreenElement) void toggleFullscreen();
      v.play().then(() => setNeedsTap(false), () => setNeedsTap(true));
    } else v.pause();
  }, [toggleFullscreen]);

  const [rotateMsg, setRotateMsg] = useState<string | null>(null);
  const rotate = useCallback(async () => {
    const o = screen.orientation as (ScreenOrientation & { lock?: (o: string) => Promise<void> }) | undefined;
    const isLandscape = o?.type?.startsWith("landscape") ?? window.innerWidth > window.innerHeight;
    try {
      if (!document.fullscreenElement && rootRef.current?.requestFullscreen) await rootRef.current.requestFullscreen();
      if (!o?.lock) throw new Error("unsupported");
      await o.lock(isLandscape ? "portrait" : "landscape");
    } catch {
      setRotateMsg("Rotation lock isn't available in this browser. Turn your device to rotate.");
      setTimeout(() => setRotateMsg(null), 3500);
    }
  }, []);

  const selectLevel = (i: number) => {
    if (hlsRef.current) hlsRef.current.currentLevel = i;
    setLevel(i);
  };
  const selectTrack = (i: number) => {
    const v = videoRef.current;
    if (!v) return;
    for (let k = 0; k < v.textTracks.length; k++) v.textTracks[k]!.mode = k === i ? "showing" : "hidden";
    setTrack(i);
  };

  // Keyboard, TV remote and media keys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" && (t as HTMLInputElement).type === "text") return;
      const inControls = !!t.closest("[data-player-controls]");
      const k = e.key;
      if (k === " " || k === "k" || k === "MediaPlayPause") {
        if (inControls && k === " ") return;
        e.preventDefault();
        togglePlay();
      } else if (k === "MediaPlay") videoRef.current?.play();
      else if (k === "MediaPause") videoRef.current?.pause();
      else if (k === "f") toggleFullscreen();
      else if (k === "m") setMuted((m) => !m);
      else if (k === "MediaFastForward") seekBy(10);
      else if (k === "MediaRewind") seekBy(-10);
      else if ((k === "ArrowRight" || k === "ArrowLeft") && !inControls) {
        e.preventDefault();
        seekBy(k === "ArrowRight" ? 10 : -10);
      } else if ((k === "ArrowUp" || k === "ArrowDown") && !inControls) {
        // First press reveals controls so a TV remote can reach them
        if (!controls) {
          e.preventDefault();
          poke();
        }
      } else if (k === "Escape" || k === "GoBack" || k === "BrowserBack" || (k === "Backspace" && !inControls)) {
        if (document.fullscreenElement) return;
        e.preventDefault();
        onBack();
      }
      poke();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay, toggleFullscreen, seekBy, onBack, poke, controls]);

  // Lock-screen / notification controls
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist: subtitle ?? "PLUM TV", artwork: poster ? [{ src: poster }] : [] });
    navigator.mediaSession.setActionHandler("play", () => videoRef.current?.play());
    navigator.mediaSession.setActionHandler("pause", () => videoRef.current?.pause());
    navigator.mediaSession.setActionHandler("seekbackward", () => seekBy(-10));
    navigator.mediaSession.setActionHandler("seekforward", () => seekBy(10));
    navigator.mediaSession.setActionHandler("nexttrack", next ? () => next.go() : null);
  }, [title, subtitle, poster, next, seekBy]);

  // Taps: single = show controls (touch) / play-pause (mouse); double = seek ±10s or fullscreen
  const onSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const now = Date.now();
    const isTouch = navigator.maxTouchPoints > 0 || "ontouchstart" in window;
    // Mobile playback can begin automatically before the viewer has tapped.
    // Use the first deliberate tap on the video surface to enter fullscreen and
    // request landscape while the browser still has the user's activation.
    if (isTouch && !document.fullscreenElement) {
      void toggleFullscreen();
    }
    if (now - tapRef.current.t < 300) {
      clearTimeout(tapRef.current.timer);
      tapRef.current.t = 0;
      if (x < 0.35 && !realtime && !broadcast) {
        seekBy(-10);
        setRipple({ side: "left", key: now });
      } else if (x > 0.65 && !realtime && !broadcast) {
        seekBy(10);
        setRipple({ side: "right", key: now });
      } else toggleFullscreen();
      return;
    }
    tapRef.current.t = now;
    tapRef.current.timer = setTimeout(() => {
      if (isTouch) {
        if (controls && playing) setControls(false);
        else poke();
      } else {
        togglePlay();
        poke();
      }
    }, 260);
  };

  const VolIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const pct = duration ? (time / duration) * 100 : 0;
  const bufPct = duration ? (buffered / duration) * 100 : 0;
  const showControls = controls || !playing || !!error;
  const iconBtn = "rounded-full border border-white/15 bg-white/10 p-2 text-white shadow-lg backdrop-blur-xl transition-all hover:bg-white/20 active:scale-95 focus-visible:bg-white/20";

  const isNativeDriveEmbed = nativeBridgeAvailable && mode === "embed" && (() => {
    try {
      const parsed = new URL(embedUrl);
      const pathParts = parsed.pathname.split("/").filter(Boolean);
      return parsed.hostname === "drive.google.com" &&
        pathParts[0] === "file" &&
        pathParts[1] === "d" &&
        !!pathParts[2] &&
        pathParts[3] === "preview";
    } catch {
      return false;
    }
  })();

  const isYouTubeEmbed = (() => {
    try {
      const host = new URL(embedUrl).hostname.toLowerCase().replace(/^www\./, "");
      return host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com";
    } catch {
      return false;
    }
  })();

  const youtubeEmbedUrl = (() => {
    if (!isYouTubeEmbed) return embedUrl;
    try {
      const url = new URL(embedUrl);
      // Hide YouTube's standard control bar; required YouTube branding remains visible.
      url.searchParams.set("controls", "0");
      url.searchParams.set("rel", "0");
      url.searchParams.set("playsinline", "1");
      return url.href;
    } catch {
      return embedUrl;
    }
  })();

  // ---------- Embedded external player ----------
  if (mode === "embed") {
    if (isNativeDriveEmbed) {
      return (
        <div ref={rootRef} className="fixed inset-0 z-50 overflow-hidden bg-black">
          <iframe
            key={embedUrl}
            src={embedUrl}
            title={title}
            className="absolute inset-0 h-full w-full border-0 bg-black"
            style={{ filter: `brightness(${brightness})` }}
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
          />
          {/* Cover Google Drive's external-open shortcut; keep its lower fullscreen control accessible. */}
          <div
            aria-hidden="true"
            className="absolute right-2 top-3 z-20 h-20 w-20 rounded-full bg-black"
          />
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to PLUM TV"
            className="absolute left-3 top-3 z-20 flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-3 py-2 text-white shadow-lg backdrop-blur-md"
          >
            <ArrowLeft className="h-5 w-5" />
            <span className="text-xs font-semibold tracking-wide">PLUM TV</span>
          </button>
        </div>
      );
    }
    if (isYouTubeEmbed) {
      return (
        <div ref={rootRef} className="fixed inset-0 z-50 overflow-hidden bg-black">
          <iframe
            key={youtubeEmbedUrl}
            src={youtubeEmbedUrl}
            title={title}
            className="absolute inset-0 h-full w-full border-0 bg-black"
            style={{ filter: `brightness(${brightness})` }}
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
          />
          {/* Bottom mask hides the unwanted lower player button; PLUM fullscreen stays above it. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-14 bg-black"
          />
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to PLUM TV"
            className="absolute left-3 top-3 z-20 flex items-center gap-2 rounded-full border border-white/15 bg-black/65 px-3 py-2 text-white shadow-lg backdrop-blur-md"
          >
            <ArrowLeft className="h-5 w-5" />
            <span className="text-xs font-semibold tracking-wide">PLUM TV</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={fullscreen ? "Exit full screen" : "Maximize video"}
            className="absolute bottom-16 right-4 z-20 rounded-full border border-white/20 bg-black/70 p-3 text-white shadow-lg backdrop-blur-md"
          >
            {fullscreen ? <Minimize className="h-6 w-6" /> : <Maximize className="h-6 w-6" />}
          </button>
        </div>
      );
    }
    return (
      <div ref={rootRef} className="fixed inset-0 z-50 flex flex-col bg-background">
        <div className="flex items-center gap-3 bg-charcoal px-3 py-2" data-player-controls>
          <button className={iconBtn} onClick={onBack} aria-label="Back">
            <ArrowLeft className="h-6 w-6" />
          </button>
          <button type="button" className={iconBtn} onClick={shareContent} aria-label="Share this content"><Share2 className="h-5 w-5" /></button>
          <BrightnessControl value={brightness} onChange={setBrightness} open={showBright} setOpen={setShowBright} btn={iconBtn} down />
          {next && (
            <button className={cn(iconBtn, "flex items-center gap-1 px-3 text-sm")} onClick={next.go}>
              <SkipForward className="h-5 w-5" /> <span className="hidden sm:inline">{next.label}</span>
            </button>
          )}
          <a href={info.url} target="_blank" rel="noreferrer" className={iconBtn} aria-label="Open link in a new tab">
            <ExternalLink className="h-5 w-5" />
          </a>
          <button className={iconBtn} onClick={toggleFullscreen} aria-label="Full screen">
            {fullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
          </button>
        </div>
        <div className="flex min-h-0 flex-1">
          <iframe
            key={embedUrl}
            src={embedUrl}
            title={title}
            className="h-full min-w-0 flex-1 border-0 bg-background"
            style={{ filter: `brightness(${brightness})` }}
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
          />
          {sidePanel}
        </div>
      </div>
    );
  }

  if (mode === "internal") {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-background">
        <Loader2 className="h-10 w-10 animate-spin" />
      </div>
    );
  }

  const blocking = mode === "invalid" || mode === "dash";

  return (
    <div className="fixed inset-0 z-50 flex bg-background">
      <div
        ref={rootRef}
        className={cn("relative min-w-0 flex-1 select-none overflow-hidden bg-background", !showControls && "cursor-none")}
        onMouseMove={poke}
        onPointerDown={poke}
        data-own-arrows
      >
        <video
          crossOrigin={info.url.includes("drive.google.com/uc?") ? undefined : "use-credentials"}
          ref={videoRef}
          className="absolute inset-0 h-full w-full bg-black object-contain"
          style={{ filter: `brightness(${brightness})` }}
          playsInline
          controls={playerMode === 2 && !broadcast && !realtime}
          preload="metadata"
          poster={poster ?? undefined}
        >
          {vttUrl && <track kind="subtitles" src={vttUrl} srcLang="en" label="Subtitles" default />}
        </video>

        {/* Gesture surface */}
        {playerMode === 1 && <div className="absolute inset-0" onClick={onSurfaceClick} aria-hidden="true" />}

        {ripple && (
          <div
            key={ripple.key}
            className={cn(
              "pointer-events-none absolute inset-y-0 flex w-1/3 items-center justify-center bg-foreground/10 animate-out fade-out duration-700 fill-mode-forwards",
              ripple.side === "left" ? "left-0 rounded-r-full" : "right-0 rounded-l-full",
            )}
            onAnimationEnd={() => setRipple(null)}
          >
            <div className="flex flex-col items-center text-sm font-semibold">
              {ripple.side === "left" ? <RotateCcw className="h-8 w-8" /> : <RotateCw className="h-8 w-8" />}
              10 seconds
            </div>
          </div>
        )}

        {waiting && !error && !needsTap && !blocking && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <Loader2 className="h-14 w-14 animate-spin" />
          </div>
        )}

        {(needsTap || (!playing && !waiting && !error)) && !blocking && countdown === null && (
          <button
            onClick={togglePlay}
            className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-card"
            aria-label="Play"
          >
            <Play className="ml-1 h-9 w-9 fill-current" />
          </button>
        )}

        {(error || blocking) && (
          <div className="absolute inset-0 flex items-center justify-center bg-overlay p-6">
            <div className="max-w-md rounded-lg border border-border bg-popover p-6 text-center">
              <p className="font-display text-3xl">Can't play this video</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {mode === "dash"
                  ? "DASH (.mpd) streams aren't supported. Ask the administrator to use an MP4 file or an HLS (.m3u8) stream."
                  : mode === "invalid"
                    ? "This title doesn't have a valid video link yet."
                    : error}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {!blocking && (
                  <button className="rounded bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" onClick={() => setRetryKey((k) => k + 1)}>
                    Try again
                  </button>
                )}
                {!blocking && (
                  <button className="rounded border border-border px-4 py-2 text-sm" onClick={() => setForceEmbed(true)}>
                    Open as web page
                  </button>
                )}
                {next && (
                  <button className="rounded border border-border px-4 py-2 text-sm" onClick={next.go}>
                    {next.label}
                  </button>
                )}
                <button className="rounded border border-border px-4 py-2 text-sm" onClick={onBack}>
                  Go back
                </button>
              </div>
            </div>
          </div>
        )}

        {countdown !== null && next && (
          <div className="absolute bottom-28 right-4 z-20 w-72 rounded-lg border border-border bg-popover p-4 shadow-card">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">Up next in {countdown}s</p>
            <p className="mt-1 font-semibold">{next.label}</p>
            <div className="mt-3 flex gap-2">
              <button className="flex-1 rounded bg-primary py-2 text-sm font-semibold text-primary-foreground" onClick={() => { setCountdown(null); next.go(); }}>
                Play now
              </button>
              <button className="flex-1 rounded border border-border py-2 text-sm" onClick={() => setCountdown(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {resumed !== null && (
          <div className="absolute left-1/2 top-20 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full bg-popover px-4 py-2 text-sm shadow-card">
            Resumed from {formatTime(resumed)}
            <button
              className="font-semibold underline"
              onClick={() => {
                if (videoRef.current) videoRef.current.currentTime = 0;
                setResumed(null);
              }}
            >
              Start over
            </button>
          </div>
        )}

        {rotateMsg && (
          <div className="absolute left-1/2 top-20 z-20 -translate-x-1/2 rounded bg-popover px-4 py-2 text-center text-sm shadow-card">{rotateMsg}</div>
        )}

        {recordingAdmin && (recordingState !== "idle" || showControls) && (
          <div className="absolute bottom-24 right-3 z-30 flex max-w-[95%] flex-wrap items-center justify-end gap-1 rounded-xl border border-red-400/40 bg-black/85 p-2 text-white shadow-xl" aria-label="Administrator programme recording">
            {recordingState === "idle" && <button type="button" onClick={startProgramRecording} className="rounded bg-red-600 px-4 py-2 text-xs font-bold text-white">● Record programme</button>}
            {recordingState === "recording" && (
              <>
                <span className="px-1 text-xs font-bold text-red-300">● REC</span>
                <button type="button" onClick={pauseProgramRecording} className="rounded bg-amber-500 px-3 py-2 text-xs font-bold text-black">Pause ads</button>
                <button type="button" onClick={finishProgramRecording} className="rounded bg-red-700 px-3 py-2 text-xs font-bold text-white">Finish & save</button>
              </>
            )}
            {recordingState === "paused" && (
              <>
                <span className="px-1 text-xs font-bold text-amber-300">PAUSED</span>
                <button type="button" onClick={resumeProgramRecording} className="rounded bg-emerald-600 px-3 py-2 text-xs font-bold text-white">Continue</button>
                <button type="button" onClick={finishProgramRecording} className="rounded bg-red-700 px-3 py-2 text-xs font-bold text-white">Finish & save</button>
              </>
            )}
            {recordingState === "saving" && <span className="px-2 text-xs">Saving… {recordingProgress === null ? "" : `${recordingProgress}%`}</span>}
          </div>
        )}

        {/* Top bar */}
        <div
          className={cn(
            "absolute inset-x-0 top-0 z-10 flex items-center gap-3 border-b border-white/10 bg-black/25 p-3 text-white shadow-lg backdrop-blur-xl transition-opacity duration-300 md:p-5",
            showControls ? "opacity-100" : "pointer-events-none opacity-0",
          )}
          data-player-controls
        >
          <button className={iconBtn} onClick={onBack} aria-label="Back">
            <ArrowLeft className="h-6 w-6" />
          </button>

          {playerMode === 2 && <button type="button" onClick={() => setPlayerMode(1)} className="rounded-full border border-white/20 bg-black/50 px-3 py-1.5 text-xs font-semibold text-white">Use PLUM player</button>}
        </div>

        {/* Bottom controls */}
        <div
          className={cn(
            "absolute inset-x-0 bottom-0 z-10 rounded-t-3xl border-t border-white/10 bg-gradient-to-t from-black/90 via-black/55 to-black/10 px-3 pb-3 pt-12 text-white shadow-2xl backdrop-blur-xl transition-opacity duration-300 md:px-6 md:pb-5",
            playerMode === 2 ? "pointer-events-none opacity-0" : showControls ? "opacity-100" : "pointer-events-none opacity-0",
          )}
          data-player-controls
        >
          {!realtime && !broadcast && (
            <div className="flex items-center gap-3">
              <span className="w-14 text-right text-xs tabular-nums">{formatTime(time)}</span>
              <div className="relative h-5 flex-1">
                <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-foreground/25">
                  <div className="absolute inset-y-0 left-0 rounded-full bg-foreground/35" style={{ width: `${bufPct}%` }} />
                  <div className="absolute inset-y-0 left-0 rounded-full bg-foreground" style={{ width: `${pct}%` }} />
                </div>
                <input
                  type="range"
                  aria-label="Playback position"
                  min={0}
                  max={duration || 0}
                  step={1}
                  value={time}
                  onChange={(e) => {
                    const v = videoRef.current;
                    if (v) v.currentTime = Number(e.target.value);
                    setTime(Number(e.target.value));
                    poke();
                  }}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
                <div className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground" style={{ left: `${pct}%` }} />
              </div>
              <span className="w-14 text-xs tabular-nums text-muted-foreground">{formatTime(duration)}</span>
            </div>
          )}

          <div className="mt-2 flex items-center gap-1 md:gap-2">
            <button className={iconBtn} onClick={togglePlay} aria-label={playing ? "Pause" : "Play"}>
              {playing ? <Pause className="h-7 w-7 fill-current" /> : <Play className="h-7 w-7 fill-current" />}
            </button>
            {!realtime && !broadcast && (
              <>
                <button className={iconBtn} onClick={() => seekBy(-10)} aria-label="Back 10 seconds">
                  <RotateCcw className="h-6 w-6" />
                </button>
                <button className={iconBtn} onClick={() => seekBy(10)} aria-label="Forward 10 seconds">
                  <RotateCw className="h-6 w-6" />
                </button>
              </>
            )}
            <div className="group/vol flex items-center">
              <button className={iconBtn} onClick={() => setMuted((m) => !m)} aria-label={muted ? "Unmute" : "Mute"}>
                <VolIcon className="h-6 w-6" />
              </button>
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  setVolume(Number(e.target.value));
                  setMuted(Number(e.target.value) === 0);
                }}
                className="w-20 accent-[#A855F7] md:w-28"
              />
            </div>
            {realtime && (
              <span className="ml-2 flex items-center gap-1.5 rounded bg-live px-2 py-0.5 text-xs font-bold uppercase text-live-foreground">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-live-foreground" /> Live
              </span>
            )}

            <div className="ml-auto flex items-center gap-1 md:gap-2">
              <button type="button" className={iconBtn} onClick={shareContent} aria-label="Share this content"><Share2 className="h-6 w-6" /></button>
              <BrightnessControl value={brightness} onChange={setBrightness} open={showBright} setOpen={setShowBright} btn={iconBtn} />

              <DropdownMenu>
                  <DropdownMenuTrigger className={iconBtn} aria-label="Settings">
                    <Settings className="h-6 w-6" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel>Playback</DropdownMenuLabel>
                    <DropdownMenuItem onSelect={() => setPlayerMode(1)}>{playerMode === 1 ? "✓ " : ""}PLUM player</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setPlayerMode(2)}>{playerMode === 2 ? "✓ " : ""}Device player</DropdownMenuItem>
                    {(levels.length > 0 || tracks.length > 0 || onAutoNextChange) && <DropdownMenuSeparator />}
                    {levels.length > 0 && (
                      <>
                        <DropdownMenuLabel>Quality</DropdownMenuLabel>
                        <DropdownMenuItem onSelect={() => selectLevel(-1)}>{level === -1 ? "✓ " : ""}Auto</DropdownMenuItem>
                        {QUALITY_PRESETS.map((target) => {
                          const chosen = closestQualityLevel(levels, target);
                          if (!chosen) return null;
                          return (
                            <DropdownMenuItem key={target} onSelect={() => selectLevel(chosen.index)}>
                              {level === chosen.index ? "✓ " : ""}
                              {target}p{chosen.height && chosen.height !== target ? ` (source ${chosen.height}p)` : ""}
                            </DropdownMenuItem>
                          );
                        })}
                        <DropdownMenuSeparator />
                      </>
                    )}
                    {tracks.length > 0 && (
                      <>
                        <DropdownMenuLabel>Subtitles</DropdownMenuLabel>
                        <DropdownMenuItem onSelect={() => selectTrack(-1)}>{track === -1 ? "✓ " : ""}Off</DropdownMenuItem>
                        {tracks.map((t) => (
                          <DropdownMenuItem key={t.index} onSelect={() => selectTrack(t.index)}>
                            {track === t.index ? "✓ " : ""}
                            {t.label}
                          </DropdownMenuItem>
                        ))}
                        <DropdownMenuSeparator />
                      </>
                    )}
                    {onAutoNextChange && (
                      <DropdownMenuItem onSelect={() => onAutoNextChange(!autoNext)}>
                        {autoNext ? "✓ " : ""}Autoplay next episode
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
              </DropdownMenu>
              {tracks.length > 0 && (
                <button
                  className={cn(iconBtn, track !== -1 && "bg-foreground/15")}
                  onClick={() => selectTrack(track === -1 ? (tracks[0]?.index ?? -1) : -1)}
                  aria-label={track === -1 ? "Turn subtitles on" : "Turn subtitles off"}
                >
                  <Captions className="h-6 w-6" />
                </button>
              )}
              {next && (
                <button className={cn(iconBtn, "flex items-center gap-1 px-3")} onClick={next.go} aria-label={next.label}>
                  <SkipForward className="h-6 w-6" />
                  <span className="hidden text-sm font-semibold lg:inline">{next.label}</span>
                </button>
              )}
              <button className={cn(iconBtn, "md:hidden")} onClick={rotate} aria-label="Rotate screen">
                <Smartphone className="h-6 w-6 rotate-90" />
              </button>
              <button className={iconBtn} onClick={toggleFullscreen} aria-label={fullscreen ? "Exit full screen" : "Full screen"}>
                {fullscreen ? <Minimize className="h-6 w-6" /> : <Maximize className="h-6 w-6" />}
              </button>
            </div>
          </div>
        </div>
      </div>
      {sidePanel}
    </div>
  );
}

function BrightnessControl({
  value,
  onChange,
  open,
  setOpen,
  btn,
  down,
}: {
  down?: boolean | undefined;
  value: number;
  onChange: (v: number) => void;
  open: boolean;
  setOpen: (v: boolean) => void;
  btn: string;
}) {
  return (
    <div className="relative flex items-center">
      <button className={btn} onClick={() => setOpen(!open)} aria-label="Brightness" aria-expanded={open}>
        <Sun className="h-6 w-6" />
      </button>
      {open && (
        <div className={cn("absolute right-0 z-30 flex items-center", down ? "top-full mt-2" : "bottom-full mb-2", " gap-2 rounded-lg border border-border bg-popover px-3 py-2 shadow-card")}>
          <Sun className="h-4 w-4 text-muted-foreground" />
          <input
            type="range"
            autoFocus
            aria-label="Brightness level"
            min={0.3}
            max={1.6}
            step={0.05}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className="w-32 accent-primary"
          />
          <span className="w-10 text-right text-xs tabular-nums">{Math.round(value * 100)}%</span>
        </div>
      )}
    </div>
  );
}
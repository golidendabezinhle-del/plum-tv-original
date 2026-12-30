import { createFileRoute } from "@tanstack/react-router";
import { getDb } from "@/lib/db.server";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function findPlaybackUrl(value: any): string | null {
  const candidates = [
    value?.playback_url, value?.playbackUrl,
    value?.video?.playback_url, value?.video?.playbackUrl,
    value?.video?.playback?.hls, value?.video?.playback?.hls_url,
    value?.data?.playback_url, value?.data?.playbackUrl,
    value?.playback?.hls, value?.playback?.hls_url,
    value?.data?.playback?.hls, value?.data?.playback?.hls_url,
    value?.data?.video?.playback?.hls, value?.data?.video?.playback?.hls_url,
  ];
  return candidates.find((item) => typeof item === "string" && /^https:\/\/stream\.vcdn\.me\//i.test(item)) ?? null;
}

export const Route = createFileRoute("/api/vcdn-playback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const raw = new URL(request.url).searchParams.get("url") ?? "";
          const embed = new URL(raw);
          if (embed.protocol !== "https:" || embed.hostname !== "embed.vcdn.me" || embed.username || embed.password) {
            return json({ message: "Invalid VCDN embed URL." }, 400);
          }
          // Only resolve VCDN links already published in PLUM's catalogue.
          const db = getDb();
          const known = await db`select id from public.plum_titles where video_url = ${embed.toString()} and is_published=true limit 1`;
          const knownEpisode = known[0] ? [] : await db`select e.id from public.plum_episodes e join public.plum_titles t on t.id=e.title_id where e.video_url = ${embed.toString()} and t.is_published=true limit 1`;
          if (!known[0] && !knownEpisode[0]) return json({ message: "This video is not in the PLUM catalogue." }, 404);
          const parts = embed.pathname.split("/").filter(Boolean);
          // VCDN current format is /VIDEO_ID; older catalogue links use /embed/VIDEO_ID.
          const videoId = parts[0] === "embed" ? (parts[1] ?? "") : (parts[0] ?? "");
          if (!/^[A-Za-z0-9_-]{8,128}$/.test(videoId)) return json({ message: "Invalid VCDN video ID." }, 400);
          const key = process.env["VCDN_API_KEY"] || process.env["VCDN_API_TOKEN"];
          if (!key) return json({ message: "VCDN playback is not configured." }, 503);
          const response = await fetch(`https://cdn.vcdn.me/api/v1/videos/${encodeURIComponent(videoId)}`, {
            headers: { "X-API-Key": key, Authorization: `Bearer ${key}`, Accept: "application/json" },
            cache: "no-store",
          });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) return json({ message: "VCDN could not resolve this video yet." }, 502);
          const playbackUrl = findPlaybackUrl(payload);
          if (!playbackUrl) return json({ message: "VCDN is still preparing this video." }, 202);
          return json({ playbackUrl });
        } catch {
          return json({ message: "Could not resolve VCDN playback." }, 400);
        }
      },
    },
  },
});

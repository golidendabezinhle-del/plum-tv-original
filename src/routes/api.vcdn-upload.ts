import { createFileRoute } from "@tanstack/react-router";
import { getPlumSession } from "@/lib/plum/auth.server";

const VCDN_BASE = "https://cdn.vcdn.me";
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function getApiKey() {
  const key = process.env["VCDN_API_KEY"];
  if (!key || !key.startsWith("vcdn_sk_")) {
    throw new Error("VCDN_API_KEY is missing or is not a VCDN secret API key in the Render environment.");
  }
  return key;
}

async function vcdnRequest(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("X-API-Key", getApiKey());
  headers.set("Accept", "application/json");
  const response = await fetch(`${VCDN_BASE}${path}`, { ...init, headers, cache: "no-store" });
  const text = await response.text();
  let payload: any = {};
  try { payload = text ? JSON.parse(text) : {}; } catch { payload = { message: text.slice(0, 500) }; }
  if (!response.ok) {
    const message = typeof payload?.message === "string" ? payload.message : `VCDN returned HTTP ${response.status}.`;
    throw new Error(message);
  }
  return payload;
}

function findEmbedUrl(value: any): string | null {
  const candidates = [
    value?.embedUrl, value?.embed_url, value?.playerUrl, value?.player_url,
    value?.video?.embedUrl, value?.video?.embed_url,
    value?.data?.embedUrl, value?.data?.embed_url,
    value?.playback?.embed, value?.playback?.embedUrl,
  ];
  return candidates.find((item) => typeof item === "string" && /^https:\/\/embed\.vcdn\.me\//i.test(item)) ?? null;
}

function findPlaybackUrl(value: any): string | null {
  const candidates = [
    value?.playback_url, value?.playbackUrl,
    value?.video?.playback_url, value?.video?.playbackUrl,
    value?.data?.playback_url, value?.data?.playbackUrl,
    value?.playback?.hls, value?.playback?.hls_url,
    value?.data?.playback?.hls, value?.data?.playback?.hls_url,
  ];
  return candidates.find((item) => typeof item === "string" && /^https:\/\/stream\.vcdn\.me\//i.test(item)) ?? null;
}

async function requireAdmin() {
  const session = await getPlumSession();
  return !!session && session["is_admin"] === true;
}

export const Route = createFileRoute("/api/vcdn-upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          if (!(await requireAdmin())) return json({ error: "admin_required", message: "Administrator access is required." }, 401);
          const uploadId = request.headers.get("x-vcdn-upload-id");
          if (uploadId) {
            if (!/^[A-Za-z0-9_-]{8,128}$/.test(uploadId)) return json({ message: "Invalid VCDN upload ID." }, 400);
            const bytes = await request.arrayBuffer();
            if (!bytes.byteLength || bytes.byteLength > 16 * 1024 * 1024) return json({ message: "Each upload chunk must be between 1 byte and 16 MB." }, 400);
            const result = await vcdnRequest(`/api/v1/upload/${encodeURIComponent(uploadId)}/chunk`, {
              method: "POST", headers: { "Content-Type": "application/octet-stream" },
              body: new Blob([bytes], { type: "application/octet-stream" }),
            });
            return json({ ok: true, result });
          }
          const body = await request.json() as Record<string, unknown>;
          if (body.action === "init") {
            const filename = typeof body.filename === "string" ? body.filename.slice(0, 255) : "";
            const title = typeof body.title === "string" ? body.title.slice(0, 240) : filename;
            const size = Number(body.size);
            const contentType = typeof body.contentType === "string" ? body.contentType.slice(0, 120) : "application/octet-stream";
            if (!filename || !Number.isSafeInteger(size) || size <= 0 || size > 20 * 1024 * 1024 * 1024) return json({ message: "Choose a valid video file (maximum 20 GB per file)." }, 400);
            const result = await vcdnRequest("/api/v1/upload/init", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ filename, size, contentType, title, ladderProfile: "standard" }),
            });
            const id = result?.uploadId ?? result?.upload_id ?? result?.videoId ?? result?.video_id ?? result?.id;
            if (typeof id !== "string" || !/^[A-Za-z0-9_-]{8,128}$/.test(id)) throw new Error("VCDN did not return a valid upload ID.");
            return json({ uploadId: id });
          }
          if (body.action === "complete") {
            const id = typeof body.uploadId === "string" ? body.uploadId : "";
            if (!/^[A-Za-z0-9_-]{8,128}$/.test(id)) return json({ message: "Invalid VCDN upload ID." }, 400);
            const completed = await vcdnRequest("/api/v1/upload/complete", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ uploadId: id }),
            });
            const videoId = completed?.videoId ?? completed?.video_id ?? completed?.id ?? id;
            let details: any = completed;
            let playbackUrl = findPlaybackUrl(details);
            if (!playbackUrl) {
              details = await vcdnRequest(`/api/v1/videos/${encodeURIComponent(String(videoId))}`);
              playbackUrl = findPlaybackUrl(details);
            }
            // VCDN documents this stable HLS path for completed video IDs.
            if (!playbackUrl && /^vid_[A-Za-z0-9_-]+$/.test(String(videoId))) {
              playbackUrl = `https://stream.vcdn.me/${encodeURIComponent(String(videoId))}/master.m3u8`;
            }
            if (!playbackUrl) throw new Error("VCDN accepted the upload but did not return a direct HLS playback URL. Check the video status in your VCDN dashboard.");
            return json({ uploadId: id, videoId: String(videoId), playbackUrl, embedUrl: findEmbedUrl(details) });
          }
          return json({ message: "Unsupported VCDN upload action." }, 400);
        } catch (error) {
          const message = error instanceof Error ? error.message : "VCDN upload failed.";
          console.error("[PLUM VCDN upload]", message);
          return json({ message }, 502);
        }
      },
    },
  },
});

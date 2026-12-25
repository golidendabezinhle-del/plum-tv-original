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

function records(value: any): any[] {
  const result: any[] = [];
  const queue = [value];
  const seen = new Set<any>();
  while (queue.length && result.length < 30) {
    const item = queue.shift();
    if (!item || typeof item !== "object" || seen.has(item)) continue;
    seen.add(item);
    result.push(item);
    for (const key of ["data", "video", "result", "playback", "media"]) {
      if (item[key] && typeof item[key] === "object") queue.push(item[key]);
    }
  }
  return result;
}

function findString(value: any, keys: string[], pattern: RegExp): string | null {
  for (const item of records(value)) {
    for (const key of keys) {
      const candidate = item?.[key];
      if (typeof candidate === "string" && pattern.test(candidate)) return candidate;
    }
  }
  return null;
}

function findVideoId(value: any): string | null {
  return findString(value, ["videoId", "video_id", "id"], /^vid_[A-Za-z0-9_-]{4,120}$/);
}

function findUploadId(value: any): string | null {
  return findString(value, ["uploadId", "upload_id", "id"], /^[A-Za-z0-9_-]{8,128}$/);
}

function findEmbedUrl(value: any): string | null {
  return findString(value, ["embedUrl", "embed_url", "embed", "playerUrl", "player_url"], /^https:\/\/embed\.vcdn\.me\//i);
}

function findPlaybackUrl(value: any): string | null {
  return findString(value, ["playback_url", "playbackUrl", "hls", "hls_url"], /^https:\/\/stream\.vcdn\.me\//i);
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
              body: bytes,
            });
            return json({ ok: true, result });
          }

          const body = await request.json() as Record<string, unknown>;
          if (body["action"] === "init") {
            const filename = typeof body["filename"] === "string" ? body["filename"].slice(0, 255) : "";
            const title = typeof body["title"] === "string" ? body["title"].slice(0, 240) : filename;
            const size = Number(body["size"]);
            const contentType = typeof body["contentType"] === "string" ? body["contentType"].slice(0, 120) : "application/octet-stream";
            if (!filename || !Number.isSafeInteger(size) || size <= 0 || size > 20 * 1024 * 1024 * 1024) return json({ message: "Choose a valid video file (maximum 20 GB per file)." }, 400);
            const result = await vcdnRequest("/api/v1/upload/init", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ filename, size, contentType, title, ladderProfile: "standard" }),
            });
            const id = findUploadId(result);
            if (!id) throw new Error("VCDN did not return a valid upload ID. The upload session was not started.");
            return json({ uploadId: id });
          }

          if (body["action"] === "complete") {
            const id = typeof body["uploadId"] === "string" ? body["uploadId"] : typeof body["upload_id"] === "string" ? body["upload_id"] : "";
            if (!/^[A-Za-z0-9_-]{8,128}$/.test(id)) return json({ message: "Invalid VCDN upload ID." }, 400);

            // VCDN's documented API uses snake_case for the completion payload.
            const completed = await vcdnRequest("/api/v1/upload/complete", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ upload_id: id, uploadId: id }),
            });

            // VCDN documents that uploadId and videoId are the same UUID.
            // Some successful completion responses return no separate videoId field,
            // so use the confirmed upload session ID rather than rejecting the upload.
            let videoId = findVideoId(completed) ?? id;
            let details: any = completed;
            let playbackUrl = findPlaybackUrl(details);
            let embedUrl = findEmbedUrl(details);
            if (videoId && (!playbackUrl || !embedUrl)) {
              try {
                const fetched = await vcdnRequest(`/api/v1/videos/${encodeURIComponent(videoId)}`);
                details = fetched;
                playbackUrl = playbackUrl ?? findPlaybackUrl(fetched);
                embedUrl = embedUrl ?? findEmbedUrl(fetched);
                videoId = findVideoId(fetched) ?? videoId;
              } catch (lookupError) {
                // Upload completion is already confirmed. A temporary details lookup failure
                // must not turn a successful upload into a failed upload.
                console.warn("[PLUM VCDN status lookup]", lookupError instanceof Error ? lookupError.message : "Video status lookup failed.");
              }
            }

            // VCDN documents these stable URLs for video IDs, including while transcoding.
            if (!playbackUrl && videoId) playbackUrl = `https://stream.vcdn.me/${encodeURIComponent(videoId)}/master.m3u8`;
            if (!embedUrl && videoId) embedUrl = `https://embed.vcdn.me/${encodeURIComponent(videoId)}`;

            if (!videoId || !playbackUrl) {
              const status = findString(details, ["status", "state"], /^[A-Za-z_-]{2,40}$/i);
              return json({
                accepted: true,
                processing: true,
                uploadId: id,
                videoId,
                status: status ?? "processing",
                embedUrl,
                message: "VCDN accepted the upload, but did not provide a usable video ID yet. Check the VCDN dashboard before retrying; do not upload the same file again.",
              }, 202);
            }

            return json({
              accepted: true,
              processing: true,
              uploadId: id,
              videoId,
              status: findString(details, ["status", "state"], /^[A-Za-z_-]{2,40}$/i) ?? "processing",
              playbackUrl,
              embedUrl,
            });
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

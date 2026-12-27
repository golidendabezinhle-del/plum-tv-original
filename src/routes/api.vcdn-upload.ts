import { createFileRoute } from "@tanstack/react-router";
import { getPlumSession } from "@/lib/plum/auth.server";

const VCDN_BASE = "https://cdn.vcdn.me";
const MAX_FILE_SIZE = 20 * 1024 * 1024 * 1024;
const MAX_CHUNK_SIZE = 3 * 1024 * 1024;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function getToken() {
  const token = process.env["VCDN_API_TOKEN"] || process.env["VCDN_API_KEY"];
  if (!token) throw new Error("VCDN API token is not configured on the PLUM server.");
  return token;
}
async function vcdn(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${getToken()}`);
  headers.set("Accept", "application/json");
  const response = await fetch(`${VCDN_BASE}${path}`, { ...init, headers, cache: "no-store" });
  const text = await response.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text.slice(0, 500) }; }
  if (!response.ok) throw new Error(data?.message || data?.error || `VCDN returned HTTP ${response.status}.`);
  return data;
}
function find(value: any, keys: string[]): string | null {
  const queue = [value]; const seen = new Set<any>();
  while (queue.length) {
    const item = queue.shift();
    if (!item || typeof item !== "object" || seen.has(item)) continue;
    seen.add(item);
    for (const key of keys) if (typeof item[key] === "string" && item[key]) return item[key];
    for (const key of ["data", "video", "result"]) if (item[key] && typeof item[key] === "object") queue.push(item[key]);
  }
  return null;
}
async function requireAdmin() {
  const session = await getPlumSession();
  return !!session && session["is_admin"] === true;
}
export const Route = createFileRoute("/api/vcdn-upload")({
  server: { handlers: { POST: async ({ request }) => {
    try {
      if (!(await requireAdmin())) return json({ error: "admin_required", message: "Administrator access is required." }, 401);
      const action = request.headers.get("x-upload-action");

      if (action === "init") {
        const input = await request.json() as { filename?: string; title?: string; size?: number };
        const filename = String(input.filename || "video.mp4").replace(/[\\/]/g, "_").slice(0, 255);
        const title = String(input.title || filename).slice(0, 240);
        const size = Number(input.size);
        if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_FILE_SIZE) return json({ message: "Invalid video file. Maximum size is 20 GB." }, 400);
        const initialized = await vcdn("/api/v1/upload/init", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename, title, size }),
        });
        const uploadId = find(initialized, ["upload_id", "uploadId"]);
        if (!uploadId) throw new Error("VCDN did not return an upload ID.");
        return json({ ok: true, uploadId });
      }

      if (action === "chunk") {
        const uploadId = request.headers.get("x-upload-id") || "";
        const chunkIndex = Number(request.headers.get("x-chunk-index"));
        const length = Number(request.headers.get("content-length") || 0);
        if (!/^[-_a-zA-Z0-9]+$/.test(uploadId) || !Number.isSafeInteger(chunkIndex) || chunkIndex < 0) return json({ message: "Invalid upload chunk details." }, 400);
        if (!request.body || !Number.isSafeInteger(length) || length <= 0 || length > MAX_CHUNK_SIZE) return json({ message: "Invalid upload chunk. Please retry with a smaller chunk." }, 400);
        const bytes = await request.arrayBuffer();
        if (bytes.byteLength > MAX_CHUNK_SIZE) return json({ message: "Upload chunk exceeds the 3 MB transfer limit." }, 413);
        const uploaded = await vcdn(`/api/v1/upload/${encodeURIComponent(uploadId)}/chunk`, {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream", "Content-Length": String(bytes.byteLength), "X-Chunk-Index": String(chunkIndex) },
          body: bytes,
        });
        return json({ ok: true, chunkIndex, result: uploaded });
      }

      if (action === "complete") {
        const input = await request.json() as { uploadId?: string };
        const uploadId = String(input.uploadId || "");
        if (!/^[-_a-zA-Z0-9]+$/.test(uploadId)) return json({ message: "Invalid upload ID." }, 400);
        const completed = await vcdn("/api/v1/upload/complete", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ upload_id: uploadId }),
        });
        const videoId = find(completed, ["id", "videoId", "video_id"]);
        const playbackUrl = find(completed, ["playback_url", "playbackUrl", "hls_url"]);
        const embedUrl = find(completed, ["embed_url", "embedUrl", "embed"]);
        const status = find(completed, ["status", "state"]) || "processing";
        if (!videoId && !playbackUrl && !embedUrl) throw new Error("VCDN completed the upload but returned no video reference. Check VCDN before uploading the same file again.");
        return json({ ok: true, uploadId, videoId, playbackUrl: playbackUrl || embedUrl || (videoId ? `https://embed.vcdn.me/${videoId}` : null), status, result: completed });
      }

      return json({ message: "Unsupported upload action." }, 400);
    } catch (error) {
      const message = error instanceof Error ? error.message : "VCDN upload failed.";
      console.error("[PLUM VCDN upload]", message);
      return json({ message }, 502);
    }
  } } },
});

import { createFileRoute } from "@tanstack/react-router";
import { getPlumSession } from "@/lib/plum/auth.server";

const VCDN_BASE = "https://cdn.vcdn.me";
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
      if (action === "upload") {
        const rawName = request.headers.get("x-file-name") || "video.mp4";
        const rawTitle = request.headers.get("x-video-title") || rawName;
        let filename = rawName, title = rawTitle;
        try { filename = decodeURIComponent(rawName); } catch {}
        try { title = decodeURIComponent(rawTitle); } catch {}
        filename = filename.replace(/[\\/]/g, "_").slice(0, 255);
        title = title.slice(0, 240);
        const size = Number(request.headers.get("x-file-size") || request.headers.get("content-length") || 0);
        if (!request.body || !Number.isSafeInteger(size) || size <= 0 || size > 20 * 1024 * 1024 * 1024) return json({ message: "Invalid video file. Maximum size is 20 GB." }, 400);

        const initialized = await vcdn("/api/v1/upload/init", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename, title, size }),
        });
        const uploadId = find(initialized, ["uploadId", "upload_id"]);
        const uploadUrl = find(initialized, ["uploadUrl", "upload_url"]);
        if (!uploadId || !uploadUrl) throw new Error("VCDN did not return the upload session and upload URL.");
        const target = new URL(uploadUrl, VCDN_BASE);
        if (target.protocol !== "https:" || !(target.hostname === "vcdn.me" || target.hostname.endsWith(".vcdn.me"))) throw new Error("VCDN returned an unsafe upload destination.");

        const uploaded = await fetch(target, {
          method: "POST",
          headers: { Authorization: `Bearer ${getToken()}`, "Content-Type": "application/octet-stream", "Content-Length": String(size) },
          body: request.body,
          duplex: "half",
        } as RequestInit);
        const uploadText = await uploaded.text();
        if (!uploaded.ok) throw new Error(uploadText.slice(0, 500) || `VCDN file transfer failed (HTTP ${uploaded.status}).`);

        const completed = await vcdn("/api/v1/upload/complete", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ upload_id: uploadId, uploadId }),
        });
        const videoId = find(completed, ["videoId", "video_id", "id"]);
        const playbackUrl = find(completed, ["playbackUrl", "playback_url", "hls_url"]);
        const embedUrl = find(completed, ["embedUrl", "embed_url", "embed"]);
        const status = find(completed, ["status", "state"]) || "processing";
        if (!videoId && !playbackUrl && !embedUrl) throw new Error("VCDN completed the upload but returned no video reference. Check VCDN before uploading the same file again.");
        return json({ ok: true, uploadId, videoId, playbackUrl: playbackUrl || embedUrl || (videoId ? `https://embed.vcdn.me/embed/${videoId}` : null), status, result: completed });
      }
      return json({ message: "Unsupported upload action." }, 400);
    } catch (error) {
      const message = error instanceof Error ? error.message : "VCDN upload failed.";
      console.error("[PLUM VCDN upload]", message);
      return json({ message }, 502);
    }
  } } },
});
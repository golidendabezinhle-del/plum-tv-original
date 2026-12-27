const DEFAULT_UPLOAD_CLOUD = "http://127.0.0.1:4173";
type Health = { status?: string; storage?: { internal?: boolean; sd?: boolean } };
type UploadResult = { url?: string; videoUrl?: string; playbackUrl?: string; fileUrl?: string; publicUrl?: string; path?: string; filename?: string; [key: string]: unknown };

function apiBase(value?: string) {
  const raw = (value || DEFAULT_UPLOAD_CLOUD).trim().replace(/\/+$/, "");
  const parsed = new URL(raw);
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Upload Centre address must start with http:// or https://.");
  return raw;
}
async function readJson(response: Response): Promise<any> {
  const body = await response.text();
  try { return body ? JSON.parse(body) : {}; } catch { return { message: body.slice(0, 400) }; }
}
export async function checkTermuxCloud(baseUrl?: string): Promise<Health> {
  const base = apiBase(baseUrl);
  let response: Response;
  try { response = await fetch(`${base}/api/health`, { cache: "no-store" }); }
  catch { throw new Error(`Cannot reach PLUM Upload Centre at ${base}. Start the phone's Upload Centre server and check its address.`); }
  const data = await readJson(response);
  if (!response.ok || data.status !== "running") throw new Error(data.message || "PLUM Upload Centre is not running.");
  return data as Health;
}
export async function uploadFileToTermuxCloud(
  file: File,
  options: { baseUrl?: string; storage: "internal" | "sd"; title: string; onProgress?: (percent: number) => void },
): Promise<{ playbackUrl: string; result: UploadResult }> {
  if (!file.size) throw new Error("The selected video file is empty.");
  if (file.size > 20 * 1024 * 1024 * 1024) throw new Error("This video is larger than PLUM's 20 GB per-file limit.");
  const base = apiBase(options.baseUrl);
  const health = await checkTermuxCloud(base);
  if (options.storage === "sd" && health.storage?.sd !== true) {
    throw new Error("SD-card storage is not available in the Upload Centre yet. Choose Internal storage until SD access is enabled.");
  }
  if (options.storage === "internal" && health.storage?.internal === false) {
    throw new Error("Internal phone storage is not available in the Upload Centre.");
  }
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("storage", options.storage);
  form.append("title", options.title.trim() || file.name);
  return await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${base}/api/upload`);
    xhr.timeout = 0;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) options.onProgress?.(Math.min(99, Math.floor(event.loaded / event.total * 99)));
    };
    xhr.onerror = () => reject(new Error("Connection to the phone's Upload Centre failed. Check that the server is running and allows requests from PLUM."));
    xhr.onabort = () => reject(new Error("Upload was cancelled."));
    xhr.onload = () => {
      let data: UploadResult = {};
      try { data = xhr.responseText ? JSON.parse(xhr.responseText) as UploadResult : {}; } catch {}
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(String(data["message"] || data["error"] || `Phone storage upload failed (HTTP ${xhr.status}).`)));
        return;
      }
      const candidate = data.playbackUrl || data.videoUrl || data.fileUrl || data.publicUrl || data.url;
      if (typeof candidate !== "string" || !candidate.trim()) {
        reject(new Error("The file reached the phone server, but its response did not include a playable URL. The PLUM catalogue was not changed."));
        return;
      }
      let playbackUrl: string;
      try { playbackUrl = new URL(candidate, base).toString(); }
      catch { reject(new Error("Upload Centre returned an invalid video URL.")); return; }
      options.onProgress?.(100);
      resolve({ playbackUrl, result: data });
    };
    xhr.send(form);
  });
}

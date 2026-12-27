const DEFAULT_UPLOAD_CLOUD = "http://127.0.0.1:4173";
type Health = { status?: string; storage?: { internal?: boolean; sd?: boolean } };
type UploadResult = { url?: string; videoUrl?: string; playbackUrl?: string; fileUrl?: string; publicUrl?: string; streamUrl?: string; video?: Record<string, unknown>; [key: string]: unknown };
type NativeMessage = { type: "progress" | "done" | "error"; percent?: number; data?: Health; body?: string; message?: string };
declare global {
  interface Window {
    PlumNative?: {
      checkUploadHealth(baseUrl: string, callbackId: string): boolean;
      uploadVideo(baseUrl: string, fileName: string, fileSize: number, storage: string, title: string, contentKind: string, callbackId: string): boolean;
    };
    __plumUploadCallbacks?: Record<string, (message: NativeMessage) => void>;
  }
}
let callbackSequence = 0;
function apiBase(value?: string) {
  const raw = (value || DEFAULT_UPLOAD_CLOUD).trim().replace(/\/+$/, "");
  const parsed = new URL(raw);
  if (parsed.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(parsed.hostname)) {
    throw new Error("The phone Upload Centre must use http://127.0.0.1 or http://localhost.");
  }
  return raw;
}
function nativeCall(method: "checkUploadHealth" | "uploadVideo", args: Array<string | number>, onProgress?: (percent: number) => void): Promise<NativeMessage> {
  return new Promise((resolve, reject) => {
    const bridge = window.PlumNative;
    if (!bridge) { reject(new Error("Native PLUM upload bridge is unavailable.")); return; }
    const callbackId = `plum-upload-${Date.now()}-${++callbackSequence}`;
    window.__plumUploadCallbacks ??= {};
    window.__plumUploadCallbacks[callbackId] = (message) => {
      if (message.type === "progress") { onProgress?.(message.percent || 0); return; }
      delete window.__plumUploadCallbacks?.[callbackId];
      if (message.type === "error") reject(new Error(message.message || "Phone storage request failed."));
      else resolve(message);
    };
    try {
      const accepted = method === "checkUploadHealth"
        ? bridge.checkUploadHealth(args[0] as string, callbackId)
        : bridge.uploadVideo(
            args[0] as string,
            args[1] as string,
            args[2] as number,
            args[3] as string,
            args[4] as string,
            args[5] as string,
            callbackId,
          );
      if (!accepted) {
        delete window.__plumUploadCallbacks[callbackId];
        reject(new Error("The Android app could not start the phone storage request."));
      }
    } catch (error) {
      delete window.__plumUploadCallbacks[callbackId];
      reject(error instanceof Error ? error : new Error("Native phone storage request failed."));
    }
  });
}
async function readJson(response: Response): Promise<any> {
  const body = await response.text();
  try { return body ? JSON.parse(body) : {}; } catch { return { message: body.slice(0, 400) }; }
}
export async function checkTermuxCloud(baseUrl?: string): Promise<Health> {
  const base = apiBase(baseUrl);
  if (window.PlumNative?.checkUploadHealth) {
    const result = await nativeCall("checkUploadHealth", [base]);
    const data = result.data || {};
    if (data.status !== "running") throw new Error("PLUM Upload Centre is not running.");
    return data;
  }
  let response: Response;
  try { response = await fetch(`${base}/api/health`, { cache: "no-store" }); }
  catch { throw new Error(`Cannot reach PLUM Upload Centre at ${base}. Start the phone's Upload Centre server and check its address.`); }
  const data = await readJson(response);
  if (!response.ok || data.status !== "running") throw new Error(data.message || "PLUM Upload Centre is not running.");
  return data as Health;
}
function findPlayableUrl(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  for (const key of ["playbackUrl", "videoUrl", "streamUrl", "fileUrl", "publicUrl", "url"]) {
    if (typeof record[key] === "string" && /^https?:\/\//i.test(record[key] as string)) return record[key] as string;
  }
  for (const child of Object.values(record)) {
    const found = findPlayableUrl(child);
    if (found) return found;
  }
  return null;
}
export async function uploadFileToTermuxCloud(
  file: File,
  options: { baseUrl?: string; storage: "internal" | "sd"; title: string; contentKind: "movie" | "episode"; onProgress?: (percent: number) => void },
): Promise<{ playbackUrl: string; result: UploadResult }> {
  if (!file.size) throw new Error("The selected video file is empty.");
  if (file.size > 20 * 1024 * 1024 * 1024) throw new Error("This video is larger than PLUM's 20 GB per-file limit.");
  const base = apiBase(options.baseUrl);
  const health = await checkTermuxCloud(base);
  if (options.storage === "sd" && health.storage?.sd !== true) {
    throw new Error("SD-card storage is not available in the Upload Centre yet. Its server still reports sd:false.");
  }
  if (options.storage === "internal" && health.storage?.internal === false) {
    throw new Error("Internal phone storage is not available in the Upload Centre.");
  }

  let data: UploadResult;
  if (window.PlumNative?.uploadVideo) {
    const native = await nativeCall("uploadVideo", [base, file.name, file.size, options.storage, options.title.trim() || file.name, options.contentKind], options.onProgress);
    try { data = JSON.parse(native.body || "{}") as UploadResult; }
    catch { throw new Error("Phone Upload Centre returned an unreadable upload response."); }
  } else {
    data = await new Promise<UploadResult>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${base}/api/upload`);
      xhr.timeout = 0;
      xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
      xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
      xhr.setRequestHeader("x-video-title", encodeURIComponent(options.title.trim() || file.name));
      xhr.setRequestHeader("x-storage-target", options.storage);
      xhr.setRequestHeader("x-content-kind", options.contentKind);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) options.onProgress?.(Math.min(99, Math.floor(event.loaded / event.total * 99)));
      };
      xhr.onerror = () => reject(new Error("Connection to the phone Upload Centre failed."));
      xhr.onload = () => {
        let result: UploadResult = {};
        try { result = xhr.responseText ? JSON.parse(xhr.responseText) as UploadResult : {}; } catch {}
        if (xhr.status < 200 || xhr.status >= 300) reject(new Error(String(result["message"] || result["error"] || `Phone storage upload failed (HTTP ${xhr.status}).`)));
        else resolve(result);
      };
      xhr.send(file);
    });
  }
  if (data["success"] === false) throw new Error(String(data["message"] || "Phone Upload Centre could not save this video."));
  const playbackUrl = findPlayableUrl(data);
  if (!playbackUrl) {
    throw new Error("The phone server saved the file but did not return a playable video URL. PLUM has not added a broken catalogue entry.");
  }
  options.onProgress?.(100);
  return { playbackUrl, result: data };
}

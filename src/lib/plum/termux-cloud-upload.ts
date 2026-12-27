const DEFAULT_UPLOAD_CLOUD = "http://127.0.0.1:4173";

type Health = { ok?: boolean; service?: string; storageReady?: boolean; internalStorageReady?: boolean; sdCardStorageReady?: boolean; token?: string; port?: number };
type UploadResult = {
  ok?: boolean; success?: boolean; error?: string; message?: string;
  mediaUrl?: string; playbackUrl?: string; videoUrl?: string;
  [key: string]: unknown;
};

function apiBase(value?: string) {
  const raw = (value || DEFAULT_UPLOAD_CLOUD).trim().replace(/\/+$/, "");
  const parsed = new URL(raw);
  if (parsed.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(parsed.hostname)) {
    throw new Error("Cloudzet Upload Centre must use http://127.0.0.1 or http://localhost.");
  }
  return raw;
}

async function readJson(response: Response): Promise<any> {
  const body = await response.text();
  try { return body ? JSON.parse(body) : {}; }
  catch { return { message: body.slice(0, 400) }; }
}

export async function checkTermuxCloud(baseUrl?: string, storage: "internal" | "sd-card" = "sd-card"): Promise<Health> {
  const base = apiBase(baseUrl);
  let response: Response;
  try {
    response = await fetch(base + "/api/health", { cache: "no-store", mode: "cors" });
  } catch {
    throw new Error("Cannot reach Cloudzet 2.0 at " + base + ". Open Cloudzet on this phone and keep its Upload Centre running.");
  }
  const data = await readJson(response) as Health;
  if (!response.ok || data.ok !== true || data.service !== "PLUM TV Cloudzet 2.0 Upload Centre") {
    throw new Error("Cloudzet 2.0 Upload Centre is not running or returned an unexpected response.");
  }
  const destinationReady = storage === "internal" ? data.internalStorageReady : data.sdCardStorageReady;
  if (destinationReady !== true) {
    throw new Error(storage === "internal"
      ? "Choose an Internal storage folder in Cloudzet 2.0 and grant read/write access before uploading."
      : "Choose an external SD-card folder in Cloudzet 2.0 and grant read/write access before uploading.");
  }
  if (!data.token) throw new Error("Cloudzet did not provide its local pairing token. Restart Cloudzet and try again.");
  return data;
}

export async function uploadFileToTermuxCloud(
  file: File,
  options: {
    baseUrl?: string;
    storage: "internal" | "sd-card";
    title: string;
    contentKind: "movie" | "episode";
    onProgress?: (percent: number) => void;
  },
): Promise<{ playbackUrl: string; result: UploadResult }> {
  if (!file.size) throw new Error("The selected video file is empty.");
  if (file.size > 20 * 1024 * 1024 * 1024) throw new Error("This video is larger than PLUM's 20 GB per-file limit.");
  const base = apiBase(options.baseUrl);
  const health = await checkTermuxCloud(base, options.storage);
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("filename", file.name);
  form.append("category", options.contentKind === "movie" ? "movies" : "episodes");
  form.append("storage", options.storage);

  const result = await new Promise<UploadResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", base + "/api/upload");
    xhr.timeout = 0;
    xhr.setRequestHeader("X-Cloudzet-Token", health.token!);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) options.onProgress?.(Math.min(99, Math.floor(event.loaded / event.total * 99)));
    };
    xhr.onerror = () => reject(new Error("Connection to Cloudzet 2.0 failed during upload. Keep Cloudzet open and try again."));
    xhr.onabort = () => reject(new Error("Upload was cancelled."));
    xhr.onload = () => {
      let data: UploadResult = {};
      try { data = xhr.responseText ? JSON.parse(xhr.responseText) as UploadResult : {}; }
      catch { reject(new Error("Cloudzet returned an unreadable upload response.")); return; }
      if (xhr.status < 200 || xhr.status >= 300 || data.ok !== true) {
        reject(new Error(String(data.error || data.message || ("Cloudzet upload failed (HTTP " + xhr.status + ")."))));
      } else resolve(data);
    };
    xhr.send(form);
  });

  const playbackUrl = typeof result.mediaUrl === "string" ? result.mediaUrl
    : typeof result.playbackUrl === "string" ? result.playbackUrl
    : typeof result.videoUrl === "string" ? result.videoUrl : null;
  if (!playbackUrl || !/^https?:\/\//i.test(playbackUrl)) {
    throw new Error("Cloudzet saved the file but did not return a playable local media URL. PLUM has not added a broken catalogue entry.");
  }
  options.onProgress?.(100);
  return { playbackUrl, result };
}

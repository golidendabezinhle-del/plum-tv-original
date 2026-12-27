/** Sends small chunks through the authenticated server proxy so Vercel's request-size limit is never hit. VCDN credentials remain server-side. */
const CHUNK_SIZE = 3 * 1024 * 1024;

type UploadResponse = { ok?: boolean; message?: string; uploadId?: string; videoId?: string; playbackUrl?: string };

async function postJson(action: "init" | "complete", body: Record<string, unknown>): Promise<UploadResponse> {
  const response = await fetch("/api/vcdn-upload", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-Upload-Action": action },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({})) as UploadResponse;
  if (!response.ok) throw new Error(data.message || `Upload request failed (HTTP ${response.status}).`);
  return data;
}

function sendChunk(uploadId: string, index: number, chunk: Blob, onProgress: (loaded: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/vcdn-upload");
    xhr.withCredentials = true;
    xhr.setRequestHeader("X-Upload-Action", "chunk");
    xhr.setRequestHeader("X-Upload-Id", uploadId);
    xhr.setRequestHeader("X-Chunk-Index", String(index));
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.min(event.loaded, chunk.size)); };
    xhr.onerror = () => reject(new Error("The connection dropped while sending a video part. Retry the upload."));
    xhr.onabort = () => reject(new Error("Upload was cancelled."));
    xhr.onload = () => {
      let data: UploadResponse = {};
      try { data = xhr.responseText ? JSON.parse(xhr.responseText) as UploadResponse : {}; } catch {}
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(data.message || `Video part ${index + 1} failed (HTTP ${xhr.status}).`));
        return;
      }
      resolve();
    };
    xhr.send(chunk);
  });
}

export async function uploadFileToVcdn(
  file: File,
  title: string,
  onProgress?: (percent: number) => void,
): Promise<{ playbackUrl: string; videoId: string }> {
  if (!file.size) throw new Error("The selected video file is empty.");
  if (file.size > 20 * 1024 * 1024 * 1024) throw new Error("This video is larger than PLUM's 20 GB per-file limit.");

  const initialized = await postJson("init", { filename: file.name, title: title.trim() || file.name, size: file.size });
  const uploadId = typeof initialized.uploadId === "string" ? initialized.uploadId : "";
  if (!uploadId) throw new Error("VCDN did not start an upload session.");

  const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
  let confirmedBytes = 0;
  for (let index = 0; index < totalChunks; index++) {
    const start = index * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, file.size);
    const chunk = file.slice(start, end);
    await sendChunk(uploadId, index, chunk, (loaded) => {
      onProgress?.(Math.min(99, Math.floor(((confirmedBytes + loaded) / file.size) * 99)));
    });
    confirmedBytes += chunk.size;
    onProgress?.(Math.min(99, Math.floor((confirmedBytes / file.size) * 99)));
  }

  const completed = await postJson("complete", { uploadId });
  const playbackUrl = typeof completed.playbackUrl === "string" ? completed.playbackUrl : "";
  if (!/^https:\/\//i.test(playbackUrl)) {
    throw new Error("VCDN received the video but did not return a playable URL. Check VCDN before uploading the same file again.");
  }
  onProgress?.(100);
  return { playbackUrl, videoId: typeof completed.videoId === "string" ? completed.videoId : "" };
}

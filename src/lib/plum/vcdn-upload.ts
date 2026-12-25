const CHUNK_SIZE = 16 * 1024 * 1024;
const PROCESSING_TIMEOUT_MS = 15 * 60 * 1000;
const STATUS_POLL_MS = 5000;

async function readJson(response: Response) {
  const text = await response.text();
  let payload: any = {};
  try { payload = text ? JSON.parse(text) : {}; } catch { payload = { message: text }; }
  if (!response.ok) {
    throw new Error(typeof payload?.message === "string" ? payload.message : \`PLUM upload request failed (HTTP \${response.status}).\`);
  }
  return payload;
}

async function postJson(payload: Record<string, unknown>) {
  const response = await fetch("/api/vcdn-upload", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });
  return readJson(response);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Uploads the selected phone file to VCDN, then waits for VCDN to finish preparing playback. */
export async function uploadFileToVcdn(
  file: File,
  title: string,
  onProgress?: (percent: number) => void,
): Promise<{ playbackUrl: string; videoId: string }> {
  if (!file.size) throw new Error("The selected video file is empty.");
  if (file.size > 20 * 1024 * 1024 * 1024) throw new Error("This video is larger than PLUM's 20 GB per-file limit.");

  const initialized = await postJson({
    action: "init",
    filename: file.name,
    size: file.size,
    title: title.trim() || file.name,
  });
  const uploadId = initialized?.uploadId;
  if (typeof uploadId !== "string" || !/^upl_[A-Za-z0-9_-]{4,120}$/.test(uploadId)) {
    throw new Error("VCDN did not create a valid upload session.");
  }

  for (let offset = 0; offset < file.size; offset += CHUNK_SIZE) {
    const chunk = file.slice(offset, Math.min(offset + CHUNK_SIZE, file.size));
    const response = await fetch("/api/vcdn-upload", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-VCDN-Upload-ID": uploadId,
      },
      body: chunk,
    });
    await readJson(response);
    onProgress?.(Math.min(90, Math.round(((offset + chunk.size) / file.size) * 90)));
  }

  const completed = await postJson({ action: "complete", uploadId });
  const videoId = completed?.videoId;
  if (typeof videoId !== "string" || !/^vid_[A-Za-z0-9_-]{4,120}$/.test(videoId)) {
    throw new Error("VCDN accepted the upload but did not return a video ID. Check your VCDN dashboard before trying the upload again.");
  }
  onProgress?.(92);

  let playbackUrl = typeof completed?.playbackUrl === "string" ? completed.playbackUrl : "";
  let status = String(completed?.status ?? "processing").toLowerCase();
  const deadline = Date.now() + PROCESSING_TIMEOUT_MS;
  while (!["ready", "completed", "complete", "success"].includes(status)) {
    if (["failed", "error", "cancelled"].includes(status)) {
      throw new Error("VCDN could not process this video. The uploaded file is still in your VCDN dashboard.");
    }
    if (Date.now() >= deadline) {
      throw new Error("The video has uploaded to VCDN, but processing is taking longer than 15 minutes. It has not been added to the PLUM catalogue yet. Check VCDN before retrying so you do not upload it twice.");
    }
    await wait(STATUS_POLL_MS);
    const current = await postJson({ action: "status", videoId });
    status = String(current?.status ?? "processing").toLowerCase();
    if (typeof current?.playbackUrl === "string") playbackUrl = current.playbackUrl;
    if (["failed", "error", "cancelled"].includes(status)) {
      throw new Error(typeof current?.error === "string" ? current.error : "VCDN could not process this video. The uploaded file is still in your VCDN dashboard.");
    }
    const elapsed = PROCESSING_TIMEOUT_MS - (deadline - Date.now());
    onProgress?.(Math.min(99, 92 + Math.floor((elapsed / PROCESSING_TIMEOUT_MS) * 7)));
  }

  if (!/^https:\/\/stream\.vcdn\.me\/.+\/master\.m3u8$/i.test(playbackUrl)) {
    const current = await postJson({ action: "status", videoId });
    playbackUrl = typeof current?.playbackUrl === "string" ? current.playbackUrl : "";
  }
  if (!/^https:\/\/stream\.vcdn\.me\/.+\/master\.m3u8$/i.test(playbackUrl)) {
    throw new Error("VCDN marked the video ready but did not return a valid HLS playback URL.");
  }

  onProgress?.(100);
  return { playbackUrl, videoId };
}

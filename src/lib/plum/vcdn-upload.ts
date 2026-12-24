const CHUNK_SIZE = 16 * 1024 * 1024;

async function readJson(response: Response) {
  const text = await response.text();
  let payload: any = {};
  try { payload = text ? JSON.parse(text) : {}; } catch { payload = { message: text }; }
  if (!response.ok) {
    throw new Error(typeof payload?.message === "string" ? payload.message : `PLUM upload request failed (HTTP ${response.status}).`);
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

/** Uploads a phone file through PLUM's admin-protected server proxy. The VCDN secret key stays on Render. */
export async function uploadFileToVcdn(
  file: File,
  title: string,
  onProgress?: (percent: number) => void,
): Promise<{ playbackUrl: string; videoId: string }> {
  if (!file.size) throw new Error("The selected video file is empty.");
  const initialized = await postJson({
    action: "init",
    filename: file.name,
    size: file.size,
    contentType: file.type || "application/octet-stream",
    title: title.trim() || file.name,
  });
  const uploadId = initialized?.uploadId;
  if (typeof uploadId !== "string" || !uploadId) throw new Error("VCDN did not create an upload session.");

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
    onProgress?.(Math.min(95, Math.round(((offset + chunk.size) / file.size) * 95)));
  }

  const completed = await postJson({ action: "complete", uploadId });
  if (typeof completed?.playbackUrl !== "string" || !/^https:\/\/stream\.vcdn\.me\//i.test(completed.playbackUrl)) {
    throw new Error("VCDN completed the upload but did not return a valid HLS playback link.");
  }
  onProgress?.(100);
  return { playbackUrl: completed.playbackUrl, videoId: String(completed.videoId ?? uploadId) };
}

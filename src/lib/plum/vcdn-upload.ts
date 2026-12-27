/** Uses the verified Upload Centre protocol: one raw file request, with VCDN credentials kept server-side. */
export async function uploadFileToVcdn(
  file: File,
  title: string,
  onProgress?: (percent: number) => void,
): Promise<{ playbackUrl: string; videoId: string }> {
  if (!file.size) throw new Error("The selected video file is empty.");
  if (file.size > 20 * 1024 * 1024 * 1024) throw new Error("This video is larger than PLUM's 20 GB per-file limit.");

  return await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/vcdn-upload");
    xhr.withCredentials = true;
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.setRequestHeader("X-Upload-Action", "upload");
    xhr.setRequestHeader("X-File-Size", String(file.size));
    xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
    xhr.setRequestHeader("X-Video-Title", encodeURIComponent(title.trim() || file.name));
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.min(99, Math.round((event.loaded / event.total) * 99)));
    };
    xhr.onerror = () => reject(new Error("The connection dropped during upload. Check your connection and VCDN before retrying."));
    xhr.onabort = () => reject(new Error("Upload was cancelled."));
    xhr.onload = () => {
      let data: any = {};
      try { data = xhr.responseText ? JSON.parse(xhr.responseText) : {}; } catch { data = { message: xhr.responseText }; }
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(typeof data?.message === "string" ? data.message : `Upload failed (HTTP ${xhr.status}).`));
        return;
      }
      const playbackUrl = typeof data?.playbackUrl === "string" ? data.playbackUrl : "";
      if (!/^https:\/\//i.test(playbackUrl)) {
        reject(new Error("VCDN completed the upload but did not return a playable video URL."));
        return;
      }
      onProgress?.(100);
      resolve({ playbackUrl, videoId: typeof data?.videoId === "string" ? data.videoId : "" });
    };
    xhr.send(file);
  });
}

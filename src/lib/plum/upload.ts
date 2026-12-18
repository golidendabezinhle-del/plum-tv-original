import { Upload } from "tus-js-client";
import { supabase } from "@/integrations/supabase/client";

// Upgraded from 6MB to 16MB for faster upload throughput
const SMALL = 16 * 1024 * 1024;

function safeName(name: string) {
  const dot = name.lastIndexOf(".");
  const ext = dot > -1 ? name.slice(dot).toLowerCase().replace(/[^.a-z0-9]/g, "") : "";
  return `${crypto.randomUUID()}${ext}`;
}

/**
 * Upload a file from the device to PLUM TV storage and return its playable
 * /media/... link. Large videos use resumable uploads so weak mobile networks recover.
 */
export async function uploadMedia(
  bucket: "posters" | "videos",
  file: File,
  onProgress?: (pct: number) => void,
): Promise<string> {
  const path = `${new Date().toISOString().slice(0, 7)}/${safeName(file.name)}`;
  const contentType = file.type || "application/octet-stream";

  const simple = async () => {
    const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType, upsert: false });
    if (error) throw new Error(error.message);
  };

  if (file.size <= SMALL) {
    onProgress?.(10);
    await simple();
    onProgress?.(100);
    return `/media/${bucket}/${path}`;
  }

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Your admin session expired. Sign in again.");
  const base = (import.meta.env["VITE_SUPABASE_URL"] as string).replace(/\/+$/, "");
  const apikey = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string;

  try {
    await new Promise<void>((resolve, reject) => {
      const up = new Upload(file, {
        endpoint: `${base}/storage/v1/upload/resumable`,
        retryDelays: [0, 2000, 5000, 10000, 20000],
        headers: { authorization: `Bearer ${token}`, apikey, "x-upsert": "false" },
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        chunkSize: 16 * 1024 * 1024,
        metadata: { bucketName: bucket, objectName: path, contentType, cacheControl: "3600" },
        onError: (e) => reject(e),
        onProgress: (sent, total) => onProgress?.(Math.round((sent / total) * 100)),
        onSuccess: () => resolve(),
      });
      up.findPreviousUploads().then((prev) => {
        if (prev[0]) up.resumeFromPreviousUpload(prev[0]);
        up.start();
      });
    });
  } catch (e) {
    console.warn("Resumable upload failed, retrying as a single upload", e);
    onProgress?.(5);
    await simple();
    onProgress?.(100);
  }
  return `/media/${bucket}/${path}`;
  }
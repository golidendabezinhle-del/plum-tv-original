import { Upload } from "tus-js-client";
import { supabase } from "@/integrations/supabase/client";

// Supabase Free projects allow files up to 50 MiB. Larger uploads require a
// storage-plan limit increase; fail early with a useful message.
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const RESUMABLE_THRESHOLD = 6 * 1024 * 1024;
const TUS_CHUNK_SIZE = 6 * 1024 * 1024;

function safeName(name: string) {
  const dot = name.lastIndexOf(".");
  const ext = dot > -1 ? name.slice(dot).toLowerCase().replace(/[^.a-z0-9]/g, "") : "";
  return `${crypto.randomUUID()}${ext}`;
}

/** Upload a file to PLUM TV storage. Large files use resumable TUS uploads. */
export async function uploadMedia(
  bucket: "posters" | "videos",
  file: File,
  onProgress?: (pct: number) => void,
): Promise<string> {
  if (file.size > MAX_FILE_SIZE) {
    throw new Error(`This file is ${(file.size / 1024 / 1024).toFixed(1)} MB. The current PLUM TV storage plan allows up to 50 MB per file. Choose a smaller/compressed file or increase the storage plan limit.`);
  }

  const path = `${new Date().toISOString().slice(0, 7)}/${safeName(file.name)}`;
  const contentType = file.type || "application/octet-stream";

  const simple = async () => {
    const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType, upsert: false });
    if (error) throw new Error(error.message);
  };

  if (file.size <= RESUMABLE_THRESHOLD) {
    onProgress?.(10);
    await simple();
    onProgress?.(100);
    return `/media/${bucket}/${path}`;
  }

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Your admin session expired. Sign in again.");

  const publicBase = (import.meta.env["VITE_SUPABASE_URL"] as string).replace(/\/+$/, "");
  const storageBase = publicBase.replace(/\.supabase\.co$/i, ".storage.supabase.co");
  const apikey = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string;

  await new Promise<void>((resolve, reject) => {
    const up = new Upload(file, {
      endpoint: `${storageBase}/storage/v1/upload/resumable`,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      headers: { authorization: `Bearer ${token}`, apikey, "x-upsert": "false" },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: TUS_CHUNK_SIZE,
      metadata: { bucketName: bucket, objectName: path, contentType, cacheControl: "3600" },
      onError: (error) => reject(error),
      onProgress: (sent, total) => onProgress?.(Math.round((sent / total) * 100)),
      onSuccess: () => resolve(),
    });
    up.findPreviousUploads().then((previous) => {
      if (previous[0]) up.resumeFromPreviousUpload(previous[0]);
      up.start();
    }).catch(reject);
  });

  return `/media/${bucket}/${path}`;
}

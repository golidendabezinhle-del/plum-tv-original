import { createFileRoute } from "@tanstack/react-router";
import { randomUUID } from "node:crypto";
import { S3Client, CreateMultipartUploadCommand, UploadPartCommand, CompleteMultipartUploadCommand, AbortMultipartUploadCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getPlumSession } from "@/lib/plum/auth.server";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const MAX_FILE_SIZE = 5 * 1024 * 1024 * 1024 * 1024;
const PART_SIZE = 16 * 1024 * 1024;
function config() {
  const bucket = process.env["B2_BUCKET_NAME"];
  const endpoint = process.env["B2_S3_ENDPOINT"];
  const region = process.env["B2_REGION"] || "us-west-004";
  const accessKeyId = process.env["B2_APPLICATION_KEY_ID"];
  const secretAccessKey = process.env["B2_APPLICATION_KEY"];
  const publicBaseUrl = process.env["B2_PUBLIC_BASE_URL"]?.replace(/\/+$/, "");
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey || !publicBaseUrl) {
    throw new Error("Backblaze B2 is not configured. Add B2_BUCKET_NAME, B2_S3_ENDPOINT, B2_REGION, B2_APPLICATION_KEY_ID, B2_APPLICATION_KEY and B2_PUBLIC_BASE_URL to the PLUM server environment.");
  }
  return { bucket, publicBaseUrl, client: new S3Client({ region, endpoint, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } }) };
}
async function isAdmin() { const session = await getPlumSession(); return !!session && session["is_admin"] === true; }
function safeName(value: string) { return value.normalize("NFKC").replace(/[\\/\0-\x1f]/g, "_").replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(-180) || "video.mp4"; }

export const Route = createFileRoute("/api/backblaze-upload")({
  server: { handlers: { POST: async ({ request }) => {
    try {
      if (!(await isAdmin())) return json({ message: "Administrator access is required." }, 401);
      const input = await request.json() as Record<string, unknown>;
      const action = String(input.action || "");
      const { bucket, publicBaseUrl, client } = config();
      if (action === "init") {
        const filename = safeName(String(input.filename || "video.mp4"));
        const size = Number(input.size);
        const contentType = String(input.contentType || "application/octet-stream").slice(0, 160);
        if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_FILE_SIZE) return json({ message: "Choose a video smaller than 5 TB." }, 400);
        const key = `videos/${new Date().toISOString().slice(0,10)}/${randomUUID()}-${filename}`;
        const result = await client.send(new CreateMultipartUploadCommand({ Bucket: bucket, Key: key, ContentType: contentType, Metadata: { originalname: filename } }));
        if (!result.UploadId) throw new Error("Backblaze did not create an upload session.");
        return json({ ok: true, key, uploadId: result.UploadId, partSize: PART_SIZE, totalParts: Math.ceil(size / PART_SIZE), playbackUrl: `${publicBaseUrl}/${key.split("/").map(encodeURIComponent).join("/")}` });
      }
      if (action === "sign-part") {
        const key = String(input.key || ""), uploadId = String(input.uploadId || ""), partNumber = Number(input.partNumber);
        if (!key.startsWith("videos/") || !uploadId || !Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10000) return json({ message: "Invalid upload part details." }, 400);
        const url = await getSignedUrl(client, new UploadPartCommand({ Bucket: bucket, Key: key, UploadId: uploadId, PartNumber: partNumber }), { expiresIn: 900 });
        return json({ ok: true, url });
      }
      if (action === "complete") {
        const key = String(input.key || ""), uploadId = String(input.uploadId || ""), parts = input.parts;
        if (!key.startsWith("videos/") || !uploadId || !Array.isArray(parts) || !parts.length || parts.length > 10000) return json({ message: "Invalid multipart completion details." }, 400);
        const normalized = parts.map((part: any) => ({ PartNumber: Number(part.partNumber), ETag: String(part.etag || "") })).sort((a,b) => a.PartNumber-b.PartNumber);
        if (normalized.some((part) => !Number.isInteger(part.PartNumber) || !part.ETag)) return json({ message: "One or more uploaded parts are missing their ETag." }, 400);
        await client.send(new CompleteMultipartUploadCommand({ Bucket: bucket, Key: key, UploadId: uploadId, MultipartUpload: { Parts: normalized } }));
        return json({ ok: true, playbackUrl: `${publicBaseUrl}/${key.split("/").map(encodeURIComponent).join("/")}` });
      }
      if (action === "abort") {
        const key = String(input.key || ""), uploadId = String(input.uploadId || "");
        if (key.startsWith("videos/") && uploadId) await client.send(new AbortMultipartUploadCommand({ Bucket: bucket, Key: key, UploadId: uploadId }));
        return json({ ok: true });
      }
      return json({ message: "Unsupported Backblaze upload action." }, 400);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Backblaze upload failed.";
      console.error("[PLUM Backblaze upload]", message);
      return json({ message }, 502);
    }
  } } },
});

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const execFileAsync = promisify(execFile);

const HOME = process.env.HOME || os.homedir();
const PORT = Number(process.env.PORT || 4173);
const HOST = "127.0.0.1";
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024 * 1024;
const INTERNAL = process.env.PLUM_INTERNAL_DIR || path.join(HOME, "storage/movies/PLUM-TV");
const SD = process.env.PLUM_SD_DIR || path.join(HOME, "storage/external-1/PLUM-TV");
const PUBLIC = path.join(__dirname, "public");
const ALLOWED_ORIGINS = new Set([
  "https://plum.aclclouds.online",
  "https://plum-tv-auth-rebuild.vercel.app",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
  ...(process.env.PLUM_ALLOWED_ORIGINS || "").split(",").map((value) => value.trim()).filter(Boolean),
]);

function json(res, status, value) {
  const body = Buffer.from(JSON.stringify(value));
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": body.length, "Cache-Control": "no-store" });
  res.end(body);
}
function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "content-type, x-file-name, x-video-title, x-storage-target, x-content-kind");
  res.setHeader("Access-Control-Expose-Headers", "Accept-Ranges, Content-Range, Content-Length");
  if (req.headers["access-control-request-private-network"] === "true") {
    res.setHeader("Access-Control-Allow-Private-Network", "true");
  }
}
function decodeHeader(value, fallback = "") {
  if (typeof value !== "string" || !value) return fallback;
  try { return decodeURIComponent(value); } catch { return value; }
}
function safeName(value) {
  const base = path.basename(String(value || "video.mp4")).replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").trim().slice(0, 180);
  return base || "video.mp4";
}
function storageRoot(target) {
  if (target === "internal") return INTERNAL;
  if (target === "sd") return SD;
  throw new Error("Choose internal or SD storage.");
}
async function canWrite(directory) {
  try {
    const stat = await fs.promises.stat(directory);
    if (!stat.isDirectory()) return false;
    await fs.promises.access(directory, fs.constants.W_OK);
    const probe = path.join(directory, ".plum-write-check-" + process.pid);
    const handle = await fs.promises.open(probe, "wx");
    await handle.close();
    await fs.promises.unlink(probe);
    return true;
  } catch { return false; }
}
async function canWriteSD() {
  try {
    const mountPoint = process.env.PLUM_SD_DIR ? path.dirname(SD) : path.join(HOME, "storage/external-1");
    const realMount = await fs.promises.realpath(mountPoint);
    if (!process.env.PLUM_SD_DIR && (realMount === HOME || realMount.startsWith(HOME + path.sep))) return false;
    await fs.promises.mkdir(SD, { recursive: true });
    return await canWrite(SD);
  } catch { return false; }
}
function mimeFor(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  return ({ ".mp4": "video/mp4", ".m4v": "video/mp4", ".mkv": "video/x-matroska", ".webm": "video/webm", ".mov": "video/quicktime", ".avi": "video/x-msvideo", ".m3u8": "application/vnd.apple.mpegurl" })[ext] || "application/octet-stream";
}
async function upload(req, res, baseUrl) {
  const target = String(req.headers["x-storage-target"] || "internal");
  const kind = String(req.headers["x-content-kind"] || "movie");
  if (!["internal", "sd"].includes(target)) return json(res, 400, { success: false, message: "Choose internal or SD storage." });
  if (!["movie", "episode"].includes(kind)) return json(res, 400, { success: false, message: "Invalid video content type." });
  const root = storageRoot(target);
  const writable = target === "sd" ? await canWriteSD() : await canWrite(root);
  if (!writable) return json(res, 503, { success: false, message: target === "sd" ? "SD card is not mounted or writable. Check Android storage access." : "Internal storage is not writable." });
  const originalName = safeName(decodeHeader(req.headers["x-file-name"], "video.mp4"));
  const title = decodeHeader(req.headers["x-video-title"], path.parse(originalName).name).slice(0, 240);
  const ext = path.extname(originalName);
  const stem = path.basename(originalName, ext);
  const fileName = stem + "-" + crypto.randomUUID().slice(0, 8) + ext;
  const destination = path.join(root, fileName);
  let size = 0;
  const limiter = new Transform({
    transform(chunk, encoding, callback) {
      size += chunk.length;
      if (size > MAX_UPLOAD_BYTES) callback(new Error("Video exceeds the 20 GB upload limit."));
      else callback(null, chunk);
    },
  });
  try {
    await pipeline(req, limiter, fs.createWriteStream(destination, { flags: "wx" }));
    if (!size) throw new Error("The selected video file was empty.");
    const playbackUrl = baseUrl + "/media/" + target + "/" + encodeURIComponent(fileName);
    const video = {
      id: crypto.randomUUID(),
      title,
      fileName,
      storage: target,
      contentKind: kind,
      size,
      createdAt: new Date().toISOString(),
      playbackUrl,
      url: playbackUrl,
    };
    return json(res, 201, { success: true, uploadId: video.id, video, playbackUrl, url: playbackUrl });
  } catch (error) {
    await fs.promises.unlink(destination).catch(() => {});
    if (!res.headersSent) return json(res, 400, { success: false, message: error instanceof Error ? error.message : "Video upload failed." });
    res.destroy();
  }
}

const DRIVE_REMOTE = process.env.PLUM_DRIVE_REMOTE || "gdrive:PLUM TV/Videos";
async function readJson(req, maxBytes = 256 * 1024) {
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error("Request is too large.");
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new Error("Invalid JSON request."); }
}
function safeDriveName(value) {
  return String(value || "PLUM video").normalize("NFKC").replace(/[<>:"/\\|?*\\u0000-\\u001f]/g, " ").replace(/\\s+/g, " ").trim().slice(0, 150) || "PLUM video";
}
function googleDriveFileId(value) {
  try {
    const url = new URL(value);
    return url.pathname.match(/\\/file\\/d\\/([a-zA-Z0-9_-]+)/)?.[1] || url.searchParams.get("id") || "";
  } catch { return ""; }
}
async function importGoogleVideo(req, res) {
  let tempFile = "";
  let remotePath = "";
  try {
    const body = await readJson(req);
    const rawUrl = String(body.url || "");
    const title = String(body.title || "").trim().slice(0, 240);
    let source;
    try { source = new URL(rawUrl); } catch { throw new Error("Paste a valid Google Video playback URL."); }
    if (source.protocol !== "https:" || !source.hostname.toLowerCase().endsWith(".googlevideo.com") || source.pathname !== "/videoplayback") {
      throw new Error("Only temporary googlevideo.com/videoplayback links are accepted here.");
    }
    if (!title) throw new Error("Enter an episode title before uploading.");
    const expiry = Number(source.searchParams.get("expire") || 0);
    if (expiry && expiry <= Math.floor(Date.now() / 1000)) throw new Error("This playback link has already expired. Paste a fresh link.");
    const mime = source.searchParams.get("mime") || "";
    const ext = mime.includes("webm") ? ".webm" : mime.includes("matroska") ? ".mkv" : ".mp4";
    const fileName = safeDriveName(title) + "-" + crypto.randomUUID().slice(0, 10) + ext;
    const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "plum-googlevideo-"));
    tempFile = path.join(tempDir, fileName);
    await execFileAsync("curl", ["--fail", "--location", "--silent", "--show-error", "--retry", "1", "--connect-timeout", "30", "--max-time", "14400", "--max-filesize", String(MAX_UPLOAD_BYTES), "--output", tempFile, rawUrl], { maxBuffer: 1024 * 1024 });
    const stat = await fs.promises.stat(tempFile);
    if (!stat.isFile() || stat.size < 1024) throw new Error("The source did not return a complete video file.");
    remotePath = DRIVE_REMOTE.replace(/\\/$/, "") + "/" + fileName;
    await execFileAsync("rclone", ["copyto", tempFile, remotePath, "--retries", "2", "--low-level-retries", "3"], { maxBuffer: 1024 * 1024, timeout: 4 * 60 * 60 * 1000 });
    const linked = await execFileAsync("rclone", ["link", remotePath], { maxBuffer: 1024 * 1024, timeout: 120000 });
    const shareUrl = String(linked.stdout || "").trim().split(/\\r?\\n/)[0];
    const fileId = googleDriveFileId(shareUrl);
    if (!fileId) throw new Error("The video reached Google Drive, but rclone did not return a usable public share link. Check Drive sharing permissions.");
    return json(res, 201, { success: true, title, fileName, size: stat.size, driveFileId: fileId, driveUrl: "https://drive.google.com/file/d/" + fileId + "/preview" });
  } catch (error) {
    return json(res, 400, { success: false, message: error instanceof Error ? error.message.replace(/https?:\\/\\/\\S+/g, "[source link]") : "Google Video import failed." });
  } finally {
    if (tempFile) {
      const dir = path.dirname(tempFile);
      await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }
}

async function streamVideo(req, res, target, encodedName) {
  let fileName;
  try { fileName = decodeURIComponent(encodedName); } catch { return json(res, 400, { error: "Invalid video path." }); }
  if (path.basename(fileName) !== fileName) return json(res, 400, { error: "Invalid video path." });
  let filePath;
  try { filePath = path.join(storageRoot(target), fileName); } catch { return json(res, 404, { error: "Video not found." }); }
  let stat;
  try { stat = await fs.promises.stat(filePath); } catch { return json(res, 404, { error: "Video not found." }); }
  if (!stat.isFile()) return json(res, 404, { error: "Video not found." });
  const range = req.headers.range;
  const headers = { "Content-Type": mimeFor(fileName), "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match) return json(res, 416, { error: "Invalid byte range." });
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= stat.size) {
      res.writeHead(416, { "Content-Range": "bytes */" + stat.size });
      return res.end();
    }
    headers["Content-Length"] = end - start + 1;
    headers["Content-Range"] = "bytes " + start + "-" + end + "/" + stat.size;
    res.writeHead(206, headers);
    if (req.method === "HEAD") return res.end();
    return fs.createReadStream(filePath, { start, end }).pipe(res);
  }
  headers["Content-Length"] = stat.size;
  res.writeHead(200, headers);
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(filePath).pipe(res);
}
async function serveStatic(req, res, pathname) {
  const requested = pathname === "/" ? "index.html" : decodeURIComponent(pathname.replace(/^\/+/, ""));
  const filePath = path.resolve(PUBLIC, requested);
  if (!filePath.startsWith(PUBLIC + path.sep) && filePath !== path.join(PUBLIC, "index.html")) return json(res, 403, { error: "Forbidden." });
  try {
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile()) return json(res, 404, { error: "Not found." });
    res.writeHead(200, { "Content-Length": stat.size, "Content-Type": filePath.endsWith(".html") ? "text/html; charset=utf-8" : filePath.endsWith(".js") ? "text/javascript; charset=utf-8" : "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  } catch { json(res, 404, { error: "Not found." }); }
}
const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  let url;
  try { url = new URL(req.url || "/", "http://" + HOST + ":" + PORT); }
  catch { return json(res, 400, { error: "Invalid request URL." }); }
  if (req.method === "GET" && url.pathname === "/api/health") {
    const [internal, sd, drive] = await Promise.all([
      canWrite(INTERNAL), canWriteSD(),
      execFileAsync("rclone", ["listremotes"], { maxBuffer: 256 * 1024 }).then(result => String(result.stdout || "").split(/\\r?\\n/).includes("gdrive:")).catch(() => false),
    ]);
    return json(res, 200, { app: "PLUM TV Upload Centre", status: "running", storage: { internal, sd }, integrations: { googleDrive: drive, vcdn: "link-import-only", neon: false, metadata: false } });
  }
  if (req.method === "POST" && url.pathname === "/api/import-googlevideo") return importGoogleVideo(req, res);
  if (req.method === "POST" && url.pathname === "/api/upload") {
    const baseUrl = "http://" + HOST + ":" + PORT;
    return upload(req, res, baseUrl);
  }
  const media = /^\/media\/(internal|sd)\/([^/]+)$/.exec(url.pathname);
  if ((req.method === "GET" || req.method === "HEAD") && media) return streamVideo(req, res, media[1], media[2]);
  if (req.method === "GET" || req.method === "HEAD") return serveStatic(req, res, url.pathname);
  return json(res, 404, { error: "Not found." });
});
server.listen(PORT, HOST, () => {
  console.log("PLUM TV Upload Centre listening on http://" + HOST + ":" + PORT);
  fs.promises.mkdir(INTERNAL, { recursive: true }).catch((error) => console.error("Internal storage:", error.message));
  canWriteSD().then((ready) => console.log("PLUM SD storage:", ready ? "ready" : "not mounted or not writable"));
});
server.on("error", (error) => { console.error("PLUM Upload Centre server error:", error); process.exitCode = 1; });

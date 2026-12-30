import { copyFile, mkdir, rm, stat } from "node:fs/promises";
import { resolve } from "node:path";

const source = resolve(process.cwd(), "public", "downloads", "plum-tv-new.apk");
const legacyAlias = resolve(process.cwd(), "public", "downloads", "plum-tv.apk");
const privateDir = resolve(process.cwd(), "private-downloads");
const destination = resolve(privateDir, "plum-tv-new.apk");

await mkdir(privateDir, { recursive: true });

try {
  const sourceInfo = await stat(source);
  if (!sourceInfo.isFile() || sourceInfo.size <= 0) {
    throw new Error("The PLUM TV APK source file is empty or invalid.");
  }
  await copyFile(source, destination);
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
  const existing = await stat(destination).catch(() => null);
  if (!existing?.isFile() || existing.size <= 0) {
    throw new Error("PLUM TV APK is missing from both public/downloads and private-downloads.");
  }
}

await rm(source, { force: true });
await rm(legacyAlias, { force: true });
console.log("PLUM TV APK staged outside public assets for the private download handler.");

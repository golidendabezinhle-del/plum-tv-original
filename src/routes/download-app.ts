import { createFileRoute } from "@tanstack/react-router";
import { createReadStream, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";

// Use a literal import.meta.url reference so Nitro includes the private APK
// in the server function bundle while keeping it out of public static assets.
const APK_PATH = fileURLToPath(
  new URL("../../private-downloads/plum-tv-new.apk", import.meta.url),
);

export const Route = createFileRoute("/download-app")({
  server: {
    handlers: {
      GET: async () => {
        try {
          if (!existsSync(APK_PATH)) {
            return new Response("PLUM TV PLUS APK is temporarily unavailable.", {
              status: 503,
              headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
            });
          }

          const file = statSync(APK_PATH);
          if (!file.isFile() || file.size <= 0) {
            return new Response("PLUM TV PLUS APK is temporarily unavailable.", {
              status: 503,
              headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
            });
          }

          const stream = Readable.toWeb(createReadStream(APK_PATH)) as ReadableStream;
          return new Response(stream, {
            status: 200,
            headers: {
              "Content-Type": "application/vnd.android.package-archive",
              "Content-Length": String(file.size),
              "Content-Disposition": 'attachment; filename="PLUM-TV-PLUS.apk"',
              "Cache-Control": "private, no-store, no-cache, must-revalidate",
              "X-Content-Type-Options": "nosniff",
            },
          });
        } catch (error) {
          console.error("[PLUM APK download]", error);
          return new Response("Could not prepare the PLUM TV PLUS download. Please try again.", {
            status: 500,
            headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      },
    },
  },
});

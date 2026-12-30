import { createFileRoute } from "@tanstack/react-router";
import { useStorage } from "nitro/storage";
import { Readable } from "node:stream";

export const Route = createFileRoute("/download-app")({
  server: {
    handlers: {
      GET: async () => {
        try {
          // The APK is bundled as a private Nitro server asset, never a public URL.
          const asset = await useStorage("assets:plum-apk").getItemRaw("plum-tv-new.apk");
          if (!asset || !(asset instanceof Uint8Array) || asset.byteLength <= 0) {
            return new Response("PLUM TV PLUS APK is temporarily unavailable.", {
              status: 503,
              headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
            });
          }

          const file = Buffer.from(asset);
          const stream = Readable.toWeb(Readable.from([file])) as ReadableStream;
          return new Response(stream, {
            status: 200,
            headers: {
              "Content-Type": "application/vnd.android.package-archive",
              "Content-Length": String(file.byteLength),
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

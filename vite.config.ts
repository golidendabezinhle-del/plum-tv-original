// Shared Vite configuration for the PLUM TV TanStack Start application.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import netlify from "@netlify/vite-plugin-tanstack-start";

const isRailwayBuild = Boolean(process.env["RAILWAY_PROJECT_ID"]);
const isCloudflareBuild = process.env["CLOUDFLARE_BUILD"] === "1";
const isVercelBuild = Boolean(process.env["VERCEL"]);
const isRenderBuild = Boolean(process.env["RENDER"] || process.env["RENDER_SERVICE_ID"]);
const isNetlifyBuild = Boolean(process.env["NETLIFY"]);

// Keep the APK inside the server bundle, not the public/static asset directory.
const privateApkAssets = {
  serverAssets: [
    {
      baseName: "plum-apk",
      dir: "./private-downloads",
      pattern: "plum-tv-new.apk",
    },
  ],
};

export default defineConfig({
  tanstackStart: {
    // Preserve the existing PLUM TV SSR entry.
    server: { entry: "server" },
  },
  ...(isNetlifyBuild
    ? {
        // Netlify adapter owns the TanStack Start server output; disable Nitro here.
        nitro: false,
        vite: {
          plugins: [netlify()],
        },
      }
    : isRenderBuild
    ? { nitro: { preset: "node-server", ...privateApkAssets } as any }
    : isRailwayBuild
      ? { nitro: { preset: "node-server", ...privateApkAssets } as any }
      : isCloudflareBuild
        ? {
            nitro: {
              preset: "cloudflare_module",
              cloudflare: {
                nodeCompat: true,
              },
            },
          }
        : isVercelBuild
          ? { nitro: { ...privateApkAssets } as any }
          : {}),
});

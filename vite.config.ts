// Shared Vite configuration for the PLUM TV TanStack Start application.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const isRailwayBuild = Boolean(process.env["RAILWAY_PROJECT_ID"]);
const isRenderBuild = Boolean(process.env["RENDER_SERVICE_ID"]);
const isCloudflareBuild = process.env["CLOUDFLARE_BUILD"] === "1";

export default defineConfig({
  tanstackStart: {
    // Preserve the existing PLUM TV SSR entry.
    server: { entry: "server" },
  },
  ...(isRailwayBuild || isRenderBuild
    ? { nitro: { preset: "node-server" } }
    : isCloudflareBuild
      ? {
          nitro: {
            preset: "cloudflare_module",
            cloudflare: {
              nodeCompat: true,
            },
          },
        }
      : {}),
});

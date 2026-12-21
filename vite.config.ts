// @lovable.dev/vite-tanstack-config supplies the TanStack Start, React,
// Tailwind, Nitro, and path-alias plugins used by PLUM TV.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const isRailwayBuild = Boolean(process.env["RAILWAY_PROJECT_ID"]);
const isCloudflareBuild = process.env["CLOUDFLARE_BUILD"] === "1";

export default defineConfig({
  // Use TanStack Start's generated server entry. The former custom wrapper
  // dynamically imported server-entry while the Nitro SSR module graph was
  // initializing, which exposed a partially initialized middleware facade
  // during cold starts (createMiddleware was undefined in CSRF setup).
  ...(isRailwayBuild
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

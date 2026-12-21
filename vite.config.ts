// @lovable.dev/vite-tanstack-config supplies the TanStack Start, React,
// Tailwind, Nitro, and path-alias plugins used by PLUM TV.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const isRailwayBuild = Boolean(process.env["RAILWAY_PROJECT_ID"]);
const isCloudflareBuild = process.env["CLOUDFLARE_BUILD"] === "1";

export default defineConfig({
  // Do not force-prebundle TanStack Start's SSR entry points. Start's public
  // APIs are explicitly re-exported by @tanstack/react-start; forcing these
  // packages through Vite's dependency optimizer can create a stale/partial
  // SSR module facade during cold starts (createMiddleware is then undefined).
  tanstackStart: {
    // Preserve the existing PLUM TV SSR entry.
    server: { entry: "server" },
  },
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

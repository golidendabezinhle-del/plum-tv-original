// @lovable.dev/vite-tanstack-config supplies the TanStack Start, React,
// Tailwind, Nitro, and path-alias plugins used by PLUM TV.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const isRailwayBuild = Boolean(process.env["RAILWAY_PROJECT_ID"]);
const isCloudflareBuild = process.env["CLOUDFLARE_BUILD"] === "1";

export default defineConfig({
  // Work around Vite SSR failing to resolve TanStack Start re-exports
  // (createMiddleware/createCsrfMiddleware) on the server module runner.
  ssr: {
    optimizeDeps: {
      include: ["@tanstack/react-start", "@tanstack/start-client-core"],
    },
  },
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
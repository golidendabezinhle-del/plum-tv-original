// @lovable.dev/vite-tanstack-config supplies the TanStack Start, React,
// Tailwind, Nitro, and path-alias plugins used by PLUM TV.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const isRailwayBuild = Boolean(process.env["RAILWAY_PROJECT_ID"]);
const isCloudflareBuild = process.env["CLOUDFLARE_BUILD"] === "1";

export default defineConfig({
  // Bundle the TanStack Start runtime into the SSR output. Leaving these
  // interdependent entry points external lets Node/Vite's SSR module loader
  // expose a partially initialized ESM facade during cold start; Start's
  // CSRF middleware then sees createMiddleware as undefined.
  ssr: {
    noExternal: [
      "@tanstack/react-start",
      "@tanstack/react-start-client",
      "@tanstack/react-start-server",
      "@tanstack/start-client-core",
      "@tanstack/start-server-core",
    ],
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

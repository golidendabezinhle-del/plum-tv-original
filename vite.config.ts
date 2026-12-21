// @lovable.dev/vite-tanstack-config supplies the TanStack Start, React,
// Tailwind, Nitro, and path-alias plugins used by PLUM TV.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const isRailwayBuild = Boolean(process.env["RAILWAY_PROJECT_ID"]);
const isCloudflareBuild = process.env["CLOUDFLARE_BUILD"] === "1";

export default defineConfig({
  // Nitro must bundle the mutually dependent TanStack runtime packages.
  // Vite's ssr.noExternal does not control Nitro's production externals.
  // Leaving Start's CSRF middleware packages external creates a partial
  // ESM facade at cold start, where createMiddleware is undefined.
  nitro: {
    noExternals: [
      "@tanstack/react-start",
      "@tanstack/react-start-client",
      "@tanstack/react-start-server",
      "@tanstack/start-client-core",
      "@tanstack/start-server-core",
    ],
    ...(isRailwayBuild
      ? { preset: "node-server" }
      : isCloudflareBuild
        ? {
            preset: "cloudflare_module",
            cloudflare: { nodeCompat: true },
          }
        : {}),
  },
});

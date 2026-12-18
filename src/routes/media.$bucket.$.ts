import { createFileRoute } from "@tanstack/react-router";

// Uploaded files live in private storage; this turns /media/<bucket>/<path> into a
// short-lived signed link so viewers can watch without accounts.
const BUCKETS = new Set(["posters", "videos"]);

export const Route = createFileRoute("/media/$bucket/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const bucket = params.bucket;
        const path = params._splat ?? "";
        if (!BUCKETS.has(bucket) || !path || path.includes("..")) {
          return new Response("Not found", { status: 404 });
        }

        const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
        // On external hosting (like Vercel) where the private service key is not present,
        // redirect to the primary backend media endpoint so posters and videos work.
        if (!serviceKey) {
          const primaryHost = "https://glowstream-pocket-player.lovable.app";
          return new Response(null, {
            status: 302,
            headers: {
              Location: `${primaryHost}/media/${bucket}/${path}`,
              "Cache-Control": "public, max-age=3600",
            },
          });
        }

        const url = process.env["SUPABASE_URL"]!;
        // Storage is private; the server signs a short-lived link for this one file.
        const { supabaseAdmin: sb } = await import("@/integrations/supabase/client.server");
        const { data, error } = await sb.storage.from(bucket).createSignedUrl(decodeURIComponent(path), 60 * 60 * 12);
        if (error || !data?.signedUrl) return new Response("File not found", { status: 404 });

        // Browser-facing link must use the public backend address.
        let signed = data.signedUrl;
        const publicBase = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
        if (publicBase && signed.startsWith(url)) signed = publicBase.replace(/\/+$/, "") + signed.slice(url.replace(/\/+$/, "").length);
        return new Response(null, {
          status: 302,
          headers: { Location: signed, "Cache-Control": "public, max-age=3600" },
        });
      },
    },
  },
});
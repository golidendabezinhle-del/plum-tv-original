import { createFileRoute } from "@tanstack/react-router";

const UPSTREAMS = [
  { prefix: "live/plumtv/", base: "https://plum-rtmp-hls-ingest-production.up.railway.app" },
  { prefix: "plumseries/", base: "https://plumseries-media-server-production.up.railway.app" },
];
const ALLOWED_ORIGINS = new Set([
  "https://plum.aclclouds.online",
  "https://plum-tv-web-production.up.railway.app",
  "https://glowstream-pocket-player.lovable.app",
  "https://glowstream-pocket-player-git-main-golidendabezinhle-2280.vercel.app",
]);

function corsHeaders(request: Request) {
  const headers = new Headers();
  const origin = request.headers.get("origin");
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Vary", "Origin");
  } else {
    headers.set("Access-Control-Allow-Origin", "*");
  }
  headers.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Range, Content-Type");
  headers.set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges");
  return headers;
}

async function fetchWithSession(initialUrl: URL, originalQuery: URLSearchParams, incomingCookie: string | null) {
  let current = initialUrl;
  const jar = new Map<string, string>();
  for (const part of (incomingCookie ?? "").split(";")) {
    const trimmed = part.trim();
    const index = trimmed.indexOf("=");
    if (index > 0) jar.set(trimmed.slice(0, index), trimmed.slice(index + 1));
  }
  const setCookies: string[] = [];

  for (let attempt = 0; attempt < 6; attempt++) {
    const requestHeaders = new Headers({
      Accept: "application/vnd.apple.mpegurl, video/mp2t, video/mp4, */*",
      "Cache-Control": "no-cache",
    });
    if (jar.size) requestHeaders.set("Cookie", Array.from(jar.entries()).map(([key, value]) => key + "=" + value).join("; "));

    const response = await fetch(current, { method: "GET", redirect: "manual", headers: requestHeaders });
    const responseHeaders = response.headers as Headers & { getSetCookie?: () => string[] };
    const received = responseHeaders.getSetCookie?.() ?? (response.headers.get("set-cookie") ? [response.headers.get("set-cookie") as string] : []);
    for (const cookie of received) {
      setCookies.push(cookie);
      const pair = cookie.split(";")[0];
      if (!pair) continue;
      const index = pair.indexOf("=");
      if (index > 0) jar.set(pair.slice(0, index), pair.slice(index + 1));
    }

    if (![301, 302, 303, 307, 308].includes(response.status)) {
      return { response, jar, setCookies };
    }

    const location = response.headers.get("location");
    if (!location) return { response, jar, setCookies };
    const next = new URL(location, current);
    for (const [key, value] of originalQuery.entries()) {
      if (key !== "cookieCheck" && !next.searchParams.has(key)) next.searchParams.append(key, value);
    }
    current = next;
  }
  throw new Error("Too many redirects from the live-stream origin.");
}

function clientCookies(jar: Map<string, string>, cookiePath: string) {
  return Array.from(jar.entries()).map(([key, value]) =>
    key + "=" + value + "; Path=" + cookiePath + "; Max-Age=3600; SameSite=None; Secure; HttpOnly; Partitioned"
  );
}

export const Route = createFileRoute("/api/plum-hls/$")({
  server: {
    handlers: {
      OPTIONS: async ({ params, request }) => {
        const path = params._splat ?? "";
        const allowed = UPSTREAMS.some((item) => path.startsWith(item.prefix));
        if (!allowed || path.includes("..") || path.includes("\\\\")) return new Response("Not found", { status: 404 });
        const headers = corsHeaders(request);
        headers.set("Access-Control-Max-Age", "86400");
        return new Response(null, { status: 204, headers });
      },
      GET: async ({ params, request }) => {
        const path = params._splat ?? "";
        const upstreamConfig = UPSTREAMS.find((item) => path.startsWith(item.prefix));
        if (!upstreamConfig || path.includes("..") || path.includes("\\\\")) {
          return new Response("Not found", { status: 404 });
        }

        try {
          const incoming = new URL(request.url);
          const upstreamUrl = new URL("/" + path, upstreamConfig.base);
          const originalQuery = new URLSearchParams(incoming.search);
          upstreamUrl.search = originalQuery.toString();

          if (originalQuery.get("selfTest") === "1" && path.startsWith("plumseries/")) {
            originalQuery.delete("selfTest");
            upstreamUrl.search = originalQuery.toString();
            const { response: master, jar } = await fetchWithSession(upstreamUrl, originalQuery, request.headers.get("cookie"));
            const masterText = await master.text();
            const firstChild = "main_stream.m3u8";
            if (!firstChild) {
              return Response.json({ masterStatus: master.status, childStatus: null, segmentStatus: null, error: "No child playlist in master manifest", sample: masterText.slice(0, 300) }, { status: 200 });
            }
            const childUrl = new URL(firstChild.replace(/\\\\_/g, "_"), upstreamUrl);
            const cookieHeader = Array.from(jar.entries()).map(([key, value]) => key + "=" + value).join("; ");
            const { response: child } = await fetchWithSession(childUrl, new URLSearchParams(childUrl.search), cookieHeader);
            const childText = await child.text();
            const segmentLine = childText.split(/\n/).map((line) => line.replace(/\r/g, "").trim()).find((line) => line && !line.startsWith("#") && !line.toLowerCase().includes(".m3u8"));
            let segmentStatus = null;
            let segmentType = null;
            if (segmentLine) {
              const segmentUrl = new URL(segmentLine, childUrl);
              const { response: segment } = await fetchWithSession(segmentUrl, new URLSearchParams(segmentUrl.search), cookieHeader);
              segmentStatus = segment.status;
              segmentType = segment.headers.get("content-type");
              await segment.body?.cancel();
            }
            return Response.json({ masterStatus: master.status, childStatus: child.status, segmentStatus, segmentType, hasCookie: jar.size > 0, childSample: childText.slice(0, 180) }, { status: 200 });
          }

          const { response: upstream, jar } = await fetchWithSession(upstreamUrl, originalQuery, request.headers.get("cookie"));
          const headers = corsHeaders(request);
          const contentType = upstream.headers.get("content-type");
          if (contentType) headers.set("Content-Type", contentType);
          headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
          for (const cookie of clientCookies(jar, "/api/plum-hls/" + upstreamConfig.prefix)) {
            headers.append("Set-Cookie", cookie);
          }
          const body = upstream.body ? await upstream.arrayBuffer() : null;
          console.log("[PLUM HLS proxy]", path, upstream.status);
          return new Response(body, { status: upstream.status, headers });
        } catch (error) {
          console.error("[PLUM HLS proxy]", error);
          return new Response("Live stream origin is unavailable.", {
            status: 502,
            headers: { "Cache-Control": "no-store" },
          });
        }
      },
    },
  },
});
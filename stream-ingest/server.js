import http from "node:http";
import { spawn } from "node:child_process";

const port = Number(process.env.PORT || 3000);
const media = spawn("/usr/local/bin/mediamtx", ["/etc/mediamtx.yml"], {
  stdio: ["ignore", "inherit", "inherit"]
});
media.on("exit", (code) => {
  console.error("MediaMTX exited", code);
  process.exit(code || 1);
});

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, HEAD, OPTIONS",
  "access-control-allow-headers": "*"
};

const server = http.createServer((req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, cors);
    return res.end();
  }
  const parsed = new URL(req.url || "/", "http://localhost");
  if (parsed.pathname === "/health") {
    res.writeHead(200, { ...cors, "content-type": "application/json" });
    return res.end(JSON.stringify({ ok: true, service: "Siya Studios + PLUM LIVE ingest" }));
  }
  if (parsed.pathname === "/config") {
    const channel = (parsed.searchParams.get("channel") || "plumtv").toLowerCase();
    if (!["plumtv", "siya-studios"].includes(channel)) {
      res.writeHead(400, { ...cors, "content-type": "application/json" });
      return res.end(JSON.stringify({ error: "unsupported_channel" }));
    }
    const domain = process.env.RAILWAY_PUBLIC_DOMAIN;
    const tcpDomain = process.env.RAILWAY_TCP_PROXY_DOMAIN;
    const tcpPort = process.env.RAILWAY_TCP_PROXY_PORT;
    const host = domain ? (domain.startsWith("http") ? domain : `https://${domain}`) : null;
    const rtmpUrl = tcpDomain && tcpPort ? `rtmp://${tcpDomain}:${tcpPort}/live/${channel}` : null;
    const hlsUrl = host ? `${host}/hls/live/${channel}/index.m3u8` : null;
    res.writeHead(200, { ...cors, "cache-control": "no-store", "content-type": "application/json" });
    return res.end(JSON.stringify({ service: channel === "plumtv" ? "PLUM LIVE" : "Siya Studios LIVE", channel, rtmpUrl, hlsUrl }));
  }
  if (parsed.pathname.startsWith("/hls/") || parsed.pathname.startsWith("/live/") || parsed.pathname.startsWith("/plumtv/")) {
    const upstreamPath = (parsed.pathname.startsWith("/hls/") ? parsed.pathname.slice(4) : parsed.pathname) + parsed.search;
    const headers = { ...req.headers, host: "127.0.0.1:8888" };
    const proxy = http.request({ hostname: "127.0.0.1", port: 8888, path: upstreamPath, method: req.method, headers }, (upstream) => {
      res.writeHead(upstream.statusCode || 502, { ...cors, ...upstream.headers });
      upstream.pipe(res);
    });
    proxy.on("error", (err) => {
      if (!res.headersSent) res.writeHead(502, { ...cors, "content-type": "text/plain" });
      res.end("Media server unavailable: " + err.message);
    });
    req.pipe(proxy);
    return;
  }
  res.writeHead(404, { ...cors, "content-type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
});

server.listen(port, "0.0.0.0", () => console.log(`Live config and HLS proxy listening on ${port}`));
process.on("SIGTERM", () => { server.close(); media.kill("SIGTERM"); });
process.on("SIGINT", () => { server.close(); media.kill("SIGINT"); });
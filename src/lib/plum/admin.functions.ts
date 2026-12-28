import { createServerFn } from "@tanstack/react-start";
import { requirePlumAdmin } from "@/integrations/plum/auth-middleware";
import { getDb } from "@/lib/db.server";
import { classifySource, sniffMediaSignature, typeFromContentType, type SourceType } from "./source";
import { getAllTermuxMovies } from "./catalog.functions";

function isPrivateHost(host: string) {
  const h = host.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (h === "[::1]" || h.startsWith("[fc") || h.startsWith("[fd")) return true;
  return false;
}

export type ProbeResult = { type: SourceType; contentType: string | null; status: number | null; message: string };

/** Admin-only: check what a link actually serves so the player picks the right method. */
export const probeVideoUrl = createServerFn({ method: "POST" })
  .middleware([requirePlumAdmin])
  .inputValidator((d: { url: string }) => ({ url: String(d.url ?? "").trim().slice(0, 8000) }))
  .handler(async ({ data }): Promise<ProbeResult> => {

    let u: URL;
    try {
      u = new URL(data.url);
    } catch {
      return { type: "invalid", contentType: null, status: null, message: "This is not a valid web address." };
    }
    if (!/^https?:$/.test(u.protocol) || isPrivateHost(u.hostname)) {
      return { type: "invalid", contentType: null, status: null, message: "Only public http(s) links are allowed." };
    }

    // Google Drive shared videos use Google's preview iframe. Do not probe the
    // share page as a raw media URL: Drive intentionally serves an HTML wrapper.
    const localSource = classifySource(u.href, "https://plum.tv");
    if ((u.hostname === "drive.google.com" || u.hostname === "docs.google.com") && localSource.type === "embed") {
      return {
        type: "embed",
        contentType: "text/html",
        status: null,
        message: "Google Drive video link recognised – it will play in Google's embedded player. Set General access to Anyone with the link (Viewer); playback remains subject to Google Drive limits.",
      };
    }

    // Facebook pages are public-player embeds, not downloadable MP4 files.
    if (localSource.type === "embed" && /(^|\\.)facebook\\.com$|(^|\\.)fb\\.watch$/i.test(u.hostname)) {
      return { type: "embed", contentType: "text/html", status: null, message: "Facebook video link recognised – it will open in Facebook's embedded player. The video must be public and embeddable." };
    }

    const attempt = async (method: "HEAD" | "GET") => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      try {
        const res = await fetch(u.href, {
          method,
          redirect: "follow",
          signal: ctrl.signal,
          headers: method === "GET" ? { Range: "bytes=0-1023", "Accept-Encoding": "identity" } : {},
        });
        let signature = new Uint8Array();
        if (method === "GET" && res.body) {
          const reader = res.body.getReader();
          const first = await reader.read();
          if (first.value) signature = first.value.slice(0, 1024);
          await reader.cancel().catch(() => {});
        }
        return { res, signature };
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      let probe = await attempt("HEAD");
      let res = probe.res;
      let headerType = typeFromContentType(res.headers.get("content-type"));
      // Some hosts lie in HEAD/Content-Type. Inspect only the first KB of a
      // ranged GET, never downloading the movie into the analyzer.
      if (!res.ok || headerType === "unknown" || headerType === "embed") {
        probe = await attempt("GET");
        res = probe.res;
        headerType = typeFromContentType(res.headers.get("content-type"));
      }
      const ct = res.headers.get("content-type");
      if (!res.ok && res.status !== 206) {
        return { type: "unknown", contentType: ct, status: res.status, message: `The link answered with error ${res.status}. Check it is public.` };
      }
      // Followed redirects often move signed links to a CDN with a different
      // extension; inspect the final URL and the actual response signature.
      const finalUrl = res.url || u.href;
      const pathType = classifySource(finalUrl, "https://plum.tv").type;
      const signatureType = sniffMediaSignature(probe.signature);
      const type = signatureType !== "unknown"
        ? signatureType
        : headerType === "unknown" && ["video", "hls", "dash"].includes(pathType)
          ? pathType
          : headerType;
      const msg =
        type === "video"
          ? "Direct video file – plays in the PLUM TV player."
          : type === "hls"
            ? "HLS stream – plays in the PLUM TV player with quality options."
            : type === "embed"
              ? "This is a web page, not a video file. It will open in an embedded external player with limited controls."
              : type === "dash"
                ? "DASH (.mpd) streams are not supported. Use MP4 or HLS (.m3u8)."
                : "Could not recognise the format. PLUM TV will try to play it directly.";
      return { type, contentType: ct, status: res.status, message: msg };
    } catch {
      return { type: "unknown", contentType: null, status: null, message: "The link could not be reached from our server. It may still play in the browser." };
    }
  });

export const saveStudioStream=createServerFn({method:"POST"}).middleware([requirePlumAdmin]).inputValidator((d:{url:string})=>({url:String(d.url??"").trim().slice(0,2000)})).handler(async({data})=>{
 let parsed:URL;try{parsed=new URL(data.url)}catch{throw new Error("Enter a valid HLS playlist address.")}
 if(!/^https?:$/.test(parsed.protocol)||!parsed.pathname.toLowerCase().endsWith(".m3u8")||isPrivateHost(parsed.hostname))throw new Error("Use a public HTTP(S) HLS playlist address ending in .m3u8.");
 const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),8000);
 try{let response=await fetch(parsed.href,{method:"HEAD",redirect:"follow",signal:controller.signal});if(!response.ok||!response.headers.get("content-type")){response=await fetch(parsed.href,{method:"GET",headers:{Range:"bytes=0-1023"},redirect:"follow",signal:controller.signal});await response.body?.cancel().catch(()=>{})}const contentType=response.headers.get("content-type")?.toLowerCase()??"";if(!response.ok&&response.status!==206)throw new Error(`The playlist returned HTTP ${response.status}. Check the broadcaster is running.`);if(!contentType.includes("mpegurl")&&!parsed.pathname.toLowerCase().endsWith(".m3u8"))throw new Error("The address did not return an HLS playlist.");}catch(error){if(error instanceof Error&&error.message.includes("HTTP "))throw error;throw new Error("PLUM could not reach that playlist. The broadcaster may be stopped or its temporary tunnel expired.")}finally{clearTimeout(timeout)}
 const sql=getDb();const rows=await sql`insert into public.plum_channels (name,slug,description,is_realtime,is_published,sort_order) values ('prumSport Exclusive','prumsport-exclusive','Exclusive live sports broadcast powered by PLUM TV.',true,true,8) on conflict(slug) do update set name=excluded.name,description=excluded.description,is_realtime=true,is_published=true,sort_order=8 returning id`;
 const channelId=rows[0]?.["id"] as string|undefined;if(!channelId)throw new Error("Could not create the PLUM TV live channel.");
 await sql`delete from public.plum_channel_items where channel_id=${channelId}::uuid`;
 await sql`insert into public.plum_channel_items (channel_id,title,video_url,source_type,position) values (${channelId}::uuid,'prumSport Exclusive',${parsed.href},'hls',0)`;
 return {channelId,url:parsed.href};
});
export const stopStudioStream=createServerFn({method:"POST"}).middleware([requirePlumAdmin]).handler(async()=>{
 const sql=getDb();const rows=await sql`select id from public.plum_channels where slug='prumsport-exclusive' limit 1`;if(!rows[0])return {ok:true};await sql`delete from public.plum_channel_items where channel_id=${rows[0]["id"]}::uuid`;return {ok:true};
});
export const listTermuxUnimportedMovies=createServerFn({method:"GET"}).middleware([requirePlumAdmin]).handler(async()=>{
 const [existing,external]=await Promise.all([getDb()`select title from public.plum_titles`,getAllTermuxMovies()]);const known=new Set(existing.map(row=>String(row["title"]??"").trim().toLowerCase()));return external.filter(movie=>movie.category==="movie"&&movie.video_url&&!known.has(movie.title.trim().toLowerCase()));
});

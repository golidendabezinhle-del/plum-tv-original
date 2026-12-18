import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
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
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { url: string }) => ({ url: String(d.url ?? "").trim().slice(0, 8000) }))
  .handler(async ({ data, context }): Promise<ProbeResult> => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) throw new Error("Only the administrator can check links.");

    let u: URL;
    try {
      u = new URL(data.url);
    } catch {
      return { type: "invalid", contentType: null, status: null, message: "This is not a valid web address." };
    }
    if (!/^https?:$/.test(u.protocol) || isPrivateHost(u.hostname)) {
      return { type: "invalid", contentType: null, status: null, message: "Only public http(s) links are allowed." };
    }

    // Facebook pages are public-player embeds, not downloadable MP4 files.
    const localSource = classifySource(u.href, "https://plum.tv");
    if (localSource.type === "embed" && /(^|\.)facebook\.com$|(^|\.)fb\.watch$/i.test(u.hostname)) {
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


export const saveStudioStream = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { url: string }) => ({ url: String(d.url ?? "").trim().slice(0, 2000) }))
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError || !isAdmin) throw new Error("Administrator permission is required to publish prumSport Exclusive.");

    let parsed: URL;
    try {
      parsed = new URL(data.url);
    } catch {
      throw new Error("Enter a valid HLS playlist address.");
    }
    if (!/^https?:$/.test(parsed.protocol) || !parsed.pathname.toLowerCase().endsWith(".m3u8") || isPrivateHost(parsed.hostname)) {
      throw new Error("Use a public HTTP(S) HLS playlist address ending in .m3u8.");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      let response = await fetch(parsed.href, { method: "HEAD", redirect: "follow", signal: controller.signal });
      if (!response.ok || !response.headers.get("content-type")) {
        response = await fetch(parsed.href, { method: "GET", headers: { Range: "bytes=0-1023" }, redirect: "follow", signal: controller.signal });
        await response.body?.cancel().catch(() => {});
      }
      const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
      if (!response.ok && response.status !== 206) {
        throw new Error(`The playlist returned HTTP ${response.status}. Check that your broadcaster is running and the address is current.`);
      }
      if (!contentType.includes("mpegurl") && !parsed.pathname.toLowerCase().endsWith(".m3u8")) {
        throw new Error("The address did not return an HLS playlist.");
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("HTTP ")) throw error;
      throw new Error("PLUM could not reach that playlist. The broadcaster may be stopped or its temporary tunnel address may have expired.");
    } finally {
      clearTimeout(timeout);
    }

    const { data: channel, error: channelError } = await context.supabase
      .from("channels")
      .upsert({
        name: "prumSport Exclusive",
        slug: "prumsport-exclusive",
        description: "Exclusive live sports broadcast powered by PLUM TV.",
        is_realtime: true,
        is_published: true,
        sort_order: 8,
      }, { onConflict: "slug" })
      .select("id")
      .single();
    if (channelError || !channel) throw new Error(channelError?.message || "Could not create the PLUM TV Live channel.");

    const { data: existing, error: existingError } = await context.supabase
      .from("channel_items")
      .select("id")
      .eq("channel_id", channel.id)
      .order("position")
      .limit(1)
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);

    if (existing?.id) {
      const { error } = await context.supabase
        .from("channel_items")
        .update({ title: "prumSport Exclusive", video_url: parsed.href, source_type: "hls", position: 0 })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await context.supabase
        .from("channel_items")
        .insert({ channel_id: channel.id, title: "prumSport Exclusive", video_url: parsed.href, source_type: "hls", position: 0 });
      if (error) throw new Error(error.message);
    }

    return { channelId: channel.id, url: parsed.href };
  });


export const stopStudioStream = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError || !isAdmin) throw new Error("Administrator permission is required to take prumSport Exclusive off air.");
    const { data: channel, error: channelError } = await context.supabase
      .from("channels")
      .select("id")
      .eq("slug", "prumsport-exclusive")
      .maybeSingle();
    if (channelError) throw new Error(channelError.message);
    if (!channel) return { ok: true };
    const { error } = await context.supabase.from("channel_items").delete().eq("channel_id", channel.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });


/** Admin-only list of movies from the connected Termux catalogue that are not in Supabase yet. */
export const listTermuxUnimportedMovies = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId, _role: "admin",
    });
    if (roleError || !isAdmin) throw new Error("Only the administrator can view Termux imports.");
    const [{ data: existing, error }, external] = await Promise.all([
      context.supabase.from("titles").select("title"),
      getAllTermuxMovies(),
    ]);
    if (error) throw new Error("Could not check existing PLUM titles.");
    const known = new Set((existing ?? []).map((row) => row.title.trim().toLowerCase()));
    return external.filter((movie) => movie.category === "movie" && movie.video_url &&
      !known.has(movie.title.trim().toLowerCase()));
  });
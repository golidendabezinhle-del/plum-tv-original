import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Channel, ChannelItem, Episode, Title } from "./types";
import { STATIC_IMPORTED_MOVIES } from "./static-imported-movies";
import { isBrowserPlayableSourceUrl } from "./source";
import { isValidChannelSlug } from "./channel-utils";
import { applyMetadataOverride, applyMetadataOverrides } from "./metadata-overrides";


// Static imports can contain expiring signed Wambia links. Never present an expired link as playable.
function getUsableStaticImportedMovies(): Title[] {
  return STATIC_IMPORTED_MOVIES.map((item) => {
    const token = item.video_url?.match(/\/f\/([A-Za-z0-9_-]+)/)?.[1];
    if (!token) return item;
    try {
      const payload = Buffer.from(token, "base64url").toString("utf8");
      const expiresAt = Number(payload.match(/(?:^|[&?])exp=(\d+)/)?.[1]);
      if (Number.isFinite(expiresAt) && expiresAt * 1000 <= Date.now()) {
        return { ...item, video_url: null };
      }
    } catch {
      // Keep non-expiring or unrecognised source URLs unchanged.
    }
    return item;
  });
}

const STATIC_SERIES = [
  { name: "The Body", id: "plum-series-the-body" },
  { name: "See", id: "plum-series-see" },
  { name: "The Walking Dead", id: "plum-series-the-walking-dead" },
] as const;

function groupImportedSeries(items: Title[]): Title[] {
  const grouped = new Map<string, Title>();
  const singles: Title[] = [];
  for (const item of items) {
    const match = item.title.match(/^(.*?) S(\d+)E(\d+)\s*-\s*(.*)$/i);
    if (!match) {
      singles.push(item);
      continue;
    }
    const seriesName = match[1]?.trim();
    if (!seriesName) { singles.push(item); continue; }
    const known = STATIC_SERIES.find((series) => series.name.toLowerCase() === seriesName.toLowerCase());
    const id = known?.id ?? `plum-series-${seriesName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
    if (grouped.has(id)) continue;
    grouped.set(id, {
      ...item,
      id,
      title: seriesName,
      description: `${seriesName} — complete imported episode collection. Select to browse episodes and play from Season 1, Episode 1.`,
      category: "series",
      video_url: null,
      is_featured: false,
    });
  }
  return [...singles, ...grouped.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

function importedSeriesEpisodes(seriesId: string): Episode[] {
  const series = STATIC_SERIES.find((item) => item.id === seriesId);
  if (!series) return [];
  return getUsableStaticImportedMovies()
    .map((item) => {
      const match = item.title.match(/^(.*?) S(\d+)E(\d+)\s*-\s*(.*)$/i);
      if (!match || match[1]?.trim().toLowerCase() !== series.name.toLowerCase()) return null;
      return {
        id: item.id,
        title_id: seriesId,
        season: Number(match[2]),
        episode_number: Number(match[3]),
        name: match[4]?.trim() ?? "",
        description: item.description,
        video_url: item.video_url ?? "",
        thumbnail_url: item.poster_url,
        subtitle_url: null,
        source_type: item.source_type,
        created_at: item.created_at,
      } as Episode;
    })
    .filter((episode): episode is Episode => episode !== null)
    .sort((a, b) => a.season - b.season || a.episode_number - b.episode_number);
}

// Public read-only catalogue. Uses the publishable key, so RLS limits it to published rows.
const TERMUX_MOVIE_SERVER_URL =
  typeof process !== "undefined" ? process.env["PLUM_MOVIE_SERVER_URL"] : undefined;

async function getTermuxMovies(): Promise<Title[]> {
  // Do not call an expired Quick Tunnel by default. It caused noisy gateway failures;
  // static imports remain available unless the owner configures a stable movie API URL.
  if (!TERMUX_MOVIE_SERVER_URL) return groupImportedSeries(getUsableStaticImportedMovies());
  try {
    const response = await fetch(`${TERMUX_MOVIE_SERVER_URL.replace(/\/+$/, "")}/api/movies`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) return groupImportedSeries(getUsableStaticImportedMovies());
    const payload = (await response.json()) as {
      movies?: Array<{
        id?: string;
        title?: string;
        year?: number;
        description?: string;
        genres?: string[];
        poster?: string;
        video?: string;
        category?: string;
      }>;
    };
    const expiredVideoTitles = new Set(["the odyssey","the vanished","faces of death","bone cold","coffin 2","fatal affair","jeepers creepers reborn","ma","trick","the town that dreaded sundown","dasher","detective conan: one-eyed flashback","kingdom","labor day","fifty shades of grey","fifty shades darker"]);
    const liveMovies = (payload.movies ?? [])
      .filter((movie) => movie.title)
      .map((movie) => {
        const id = `termux-${String(movie.id || movie.title)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")}`;
        const now = new Date().toISOString();
        return {
          id,
          title: movie.title!,
          description: movie.description ?? "",
          category: movie.category || "movie",
          genres: movie.genres ?? [],
          release_year: movie.year ?? null,
          poster_url: movie.poster ?? null,
          backdrop_url: movie.poster ?? null,
          video_url: movie.video && !expiredVideoTitles.has(movie.title!.trim().toLowerCase()) ? movie.video : null,
          subtitle_url: null,
          source_type: null,
          is_african: false,
          is_featured: false,
          is_published: true,
          views: 0,
          created_at: now,
          updated_at: now,
        } as Title;
      });
    // Only replace an imported movie when the Termux API actually supplied a playable
    // video URL. Catalogue-only rows must never hide a working imported playback link.
    const liveUrls = new Set(liveMovies.map((movie) => movie.video_url).filter((url): url is string => Boolean(url)));
    return groupImportedSeries([...getUsableStaticImportedMovies().filter((movie) => !movie.video_url || !liveUrls.has(movie.video_url)), ...liveMovies]);
  } catch (error) {
    console.warn("PLUM Termux movie server is unavailable; using imported catalogue", error);
    return groupImportedSeries(STATIC_IMPORTED_MOVIES);
  }
}

export function getAllTermuxMovies(): Promise<Title[]> {
  return getTermuxMovies();
}
function enrichFromStaticImport(title: Title): Title {
  const match = STATIC_IMPORTED_MOVIES.find(
    (item) => item.title.trim().toLowerCase() === title.title.trim().toLowerCase(),
  );
  if (!match) return title;
  return {
    ...title,
    description: title.description?.trim() ? title.description : match.description,
    release_year: title.release_year ?? match.release_year,
    genres: title.genres?.length ? title.genres : match.genres,
    poster_url: title.poster_url || match.poster_url,
    backdrop_url: title.backdrop_url || match.backdrop_url || match.poster_url,
  };
}

const EXPIRED_VIDEO_TITLES = new Set(["the odyssey","the vanished","faces of death","bone cold","coffin 2","fatal affair","jeepers creepers reborn","ma","trick","the town that dreaded sundown","dasher","detective conan: one-eyed flashback","kingdom","labor day","fifty shades of grey","fifty shades darker"]);

function removeExpiredVideoLink<T extends Title>(title: T): T {
  return EXPIRED_VIDEO_TITLES.has(title.title.trim().toLowerCase())
    ? { ...title, video_url: null }
    : title;
}

function mergeExternalMovies(databaseMovies: Title[], externalMovies: Title[]): Title[] {
  const externalByTitle = new Map(
    externalMovies.map((movie) => [movie.title.trim().toLowerCase(), movie]),
  );
  const enrichedDatabase = databaseMovies.map((movie) =>
    removeExpiredVideoLink(enrichFromStaticImport({
      ...movie,
      ...(externalByTitle.has(movie.title.trim().toLowerCase())
        ? {
            description: movie.description || externalByTitle.get(movie.title.trim().toLowerCase())!.description,
            video_url: movie.video_url || externalByTitle.get(movie.title.trim().toLowerCase())!.video_url || null,
            poster_url: movie.poster_url || externalByTitle.get(movie.title.trim().toLowerCase())!.poster_url,
          }
        : {}),
    })),
  );
  const existing = new Set(enrichedDatabase.map((movie) => movie.title.trim().toLowerCase()));
  return [
    ...enrichedDatabase,
    ...externalMovies.filter((movie) => !existing.has(movie.title.trim().toLowerCase())),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

// Public catalogue responses never expose private play totals.
function withoutPublicViews<T extends { views: number }>(title: T): T {
  return { ...title, views: 0 };
}
function withoutPublicViewsList<T extends { views: number }>(titles: T[]): T[] {
  return titles.map(withoutPublicViews);
}

function publicClient() {
  const url = process.env["SUPABASE_URL"]!;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

type PlumCloudItem = {
  id: string;
  title: string;
  item_type: "movie" | "series" | "episode";
  category: string;
  description?: string | null;
  poster_url?: string | null;
  video_url?: string | null;
  playback_url?: string | null;
  source_type?: string | null;
  release_year?: number | null;
  genres?: string[];
  is_african?: boolean;
  is_featured?: boolean;
  is_published?: boolean;
  views?: number;
  series_id?: string | null;
  season?: number | null;
  episode_number?: number | null;
  name?: string | null;
  created_at: string;
  updated_at?: string;
};

async function getPlumCloudItems(): Promise<PlumCloudItem[]> {
  let base = process.env["PLUM_CLOUD_API_URL"] || "https://plum-cloud-production.up.railway.app";
  while (base.endsWith("/")) base = base.slice(0, -1);
  try {
    const response = await fetch(`${base}/api/v1/catalog/plum-tv`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return [];
    const payload = (await response.json()) as { items?: PlumCloudItem[] };
    return Array.isArray(payload.items) ? payload.items.filter((item) => item?.id && item?.title) : [];
  } catch (error) {
    console.warn("PLUM CLOUD catalogue is temporarily unavailable", error);
    return [];
  }
}

function plumCloudTitle(item: PlumCloudItem): Title {
  return {
    id: item.id,
    title: item.title,
    description: item.description ?? "",
    category: item.item_type === "series" ? "series" : "movie",
    genres: item.genres ?? [],
    release_year: item.release_year ?? null,
    poster_url: item.poster_url ?? null,
    backdrop_url: item.poster_url ?? null,
    video_url: item.item_type === "series" ? null : (item.playback_url || item.video_url || null),
    subtitle_url: null,
    source_type: item.source_type ?? (item.playback_url ? "video" : null),
    is_african: item.is_african ?? false,
    is_featured: item.is_featured ?? false,
    is_published: true,
    views: 0,
    created_at: item.created_at,
    updated_at: item.updated_at ?? item.created_at,
  } as Title;
}

function plumCloudEpisodes(items: PlumCloudItem[], seriesId: string): Episode[] {
  return items
    .filter((item) => item.item_type === "episode" && item.series_id === seriesId)
    .map((item) => ({
      id: item.id,
      title_id: seriesId,
      season: item.season ?? 1,
      episode_number: item.episode_number ?? 1,
      name: item.name || item.title,
      description: item.description ?? "",
      video_url: item.playback_url || item.video_url || "",
      thumbnail_url: item.poster_url ?? null,
      subtitle_url: null,
      source_type: item.source_type ?? "video",
      created_at: item.created_at,
    } as Episode))
    .sort((a, b) => a.season - b.season || a.episode_number - b.episode_number);
}

export const BUILTIN_CHANNELS: { channel: Channel; streamUrl: string }[] = [
  {
    channel: {
      id: "builtin-plumseries-broadcast",
      name: "PLUMSERIES",
      slug: "plumseries-broadcast",
      description: "PLUMSERIES 24/7 broadcast — scheduled movies and episodes, playing continuously.",
      logo_url: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?q=80&w=400&auto=format&fit=crop",
      is_realtime: true,
      is_published: true,
      sort_order: 0,
      schedule_started_at: "2026-12-08T00:00:00Z",
      created_at: "2026-12-08T00:00:00Z",
    },
    streamUrl: "https://plum-tv-web-production.up.railway.app/api/plum-hls/plumseries/index.m3u8",
  },
  {
    channel: {
      id: "builtin-bein-sports-xtra",
      name: "beIN SPORTS XTRA",
      slug: "bein-sports-xtra",
      description: "Live soccer, international football, combat sports, and sports highlights 24/7.",
      logo_url: "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c5/BeIN_Sports_logo.svg/512px-BeIN_Sports_logo.svg.png",
      is_realtime: true,
      is_published: true,
      sort_order: 1,
      schedule_started_at: "2024-01-01T00:00:00Z",
      created_at: "2024-01-01T00:00:00Z",
    },
    streamUrl: "https://bein-beinxtrasports-firetv.amagi.tv/playlist.m3u8",
  },
  {
    channel: {
      id: "builtin-plum-sports-live",
      name: "PLUM SPORTS LIVE",
      slug: "plum-sports-live",
      description: "PLUM TV football and live sports channel. Broadcast feed pending connection.",
      logo_url: "https://images.unsplash.com/photo-1522778119026-d647f0596c20?q=80&w=800&auto=format&fit=crop",
      is_realtime: true,
      is_published: true,
      sort_order: 2,
      schedule_started_at: "2026-12-11T00:00:00Z",
      created_at: "2026-12-11T00:00:00Z",
    },
    streamUrl: "",
  },
  {
    channel: {
      id: "builtin-red-bull-tv",
      name: "Red Bull TV",
      slug: "red-bull-tv",
      description: "Live extreme sports, Formula 1 racing, mountain biking, surfing, and live global action.",
      logo_url: "https://upload.wikimedia.org/wikipedia/en/thumb/e/ee/Red_Bull_TV_logo.svg/512px-Red_Bull_TV_logo.svg.png",
      is_realtime: true,
      is_published: true,
      sort_order: 2,
      schedule_started_at: "2024-01-01T00:00:00Z",
      created_at: "2024-01-01T00:00:00Z",
    },
    streamUrl: "https://rbmn-live.akamaized.net/hls/live/590964/BoRB-AT/master.m3u8",
  },
  {
    channel: {
      id: "builtin-sportsgrid-live",
      name: "SportsGrid Live",
      slug: "sportsgrid-live",
      description: "24/7 live sports network with real-time match analysis, stats, and expert commentary.",
      logo_url: "https://upload.wikimedia.org/wikipedia/commons/thumb/f/f6/SportsGrid_logo.png/512px-SportsGrid_logo.png",
      is_realtime: true,
      is_published: true,
      sort_order: 3,
      schedule_started_at: "2024-01-01T00:00:00Z",
      created_at: "2024-01-01T00:00:00Z",
    },
    streamUrl: "https://sportsgrid-klowdtv.amagi.tv/playlist.m3u8",
  },
  {
    channel: {
      id: "builtin-amc-thrillers",
      name: "AMC Thrillers & Action",
      slug: "amc-thrillers",
      description: "24/7 non-stop movies featuring high-octane action, suspense, thrillers, and blockbusters.",
      logo_url: "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/AMC_logo_2019.svg/512px-AMC_logo_2019.svg.png",
      is_realtime: true,
      is_published: true,
      sort_order: 4,
      schedule_started_at: "2024-01-01T00:00:00Z",
      created_at: "2024-01-01T00:00:00Z",
    },
    streamUrl: "https://amc-rushbyamc-1-us.vizio.wurl.tv/playlist.m3u8",
  },
  {
    channel: {
      id: "builtin-24-hour-movies",
      name: "24 Hour Free Movies",
      slug: "24-hour-movies",
      description: "Continuous 24/7 full-length feature film broadcast running movie after movie.",
      logo_url: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?q=80&w=400&auto=format&fit=crop",
      is_realtime: true,
      is_published: true,
      sort_order: 5,
      schedule_started_at: "2024-01-01T00:00:00Z",
      created_at: "2024-01-01T00:00:00Z",
    },
    streamUrl: "https://d1j2u714xk898n.cloudfront.net/scheduler/scheduleMaster/145.m3u8",
  },
  {
    channel: {
      id: "builtin-prumsport-exclusive",
      name: "prumSport Exclusive",
      slug: "prumsport-exclusive",
      description: "Exclusive live sports broadcast powered by PLUM TV.",
      logo_url: "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?q=80&w=400&auto=format&fit=crop",
      is_realtime: true,
      is_published: true,
      sort_order: 7,
      schedule_started_at: "2024-01-01T00:00:00Z",
      created_at: "2024-01-01T00:00:00Z",
    },
    streamUrl: "https://plum-rtmp-hls-ingest-production.up.railway.app/hls/live/plumtv/index.m3u8",
  },
  {
    channel: {
      id: "builtin-30a-classic-cinema",
      name: "30A Classic Cinema",
      slug: "30a-classic-cinema",
      description: "Classic Hollywood movies, vintage detective mysteries, and retro cinema marathons.",
      logo_url: "https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?q=80&w=400&auto=format&fit=crop",
      is_realtime: true,
      is_published: true,
      sort_order: 6,
      schedule_started_at: "2024-01-01T00:00:00Z",
      created_at: "2024-01-01T00:00:00Z",
    },
    streamUrl: "https://30a-tv.com/feeds/pzaz/30atvmovies.m3u8",
  },
];

function mergeChannels(dbChannels: Channel[]): Channel[] {
  // Older imports can leave duplicate rows with the same slug. Keep the first
  // stable database row so the home page and channel directory never repeat it.
  const orderedDatabase = [...dbChannels].sort(
    (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at),
  );
  const seenSlugs = new Set<string>();
  const seenNames = new Set<string>();
  const uniqueDatabase = orderedDatabase.filter((channel) => {
    const slug = channel.slug.trim().toLowerCase();
    const name = channel.name.trim().toLowerCase().replace(/\s+/g, " ");
    if (!isValidChannelSlug(slug) || !name || seenSlugs.has(slug) || seenNames.has(name)) return false;
    seenSlugs.add(slug);
    seenNames.add(name);
    return true;
  });
  const existingSlugs = new Set(uniqueDatabase.map((channel) => channel.slug.toLowerCase()));
  const filtered = BUILTIN_CHANNELS
    .filter((builtin) => !existingSlugs.has(builtin.channel.slug.toLowerCase()))
    .map((builtin) => builtin.channel);
  const featuredOrder = ["amc-thrillers", "sportsgrid-live", "red-bull-tv", "bein-sports-xtra"];
  const featuredRank = new Map(featuredOrder.map((slug, index) => [slug, index]));
  return [...uniqueDatabase, ...filtered].sort((a, b) => {
    const aRank = featuredRank.get(a.slug.toLowerCase());
    const bRank = featuredRank.get(b.slug.toLowerCase());
    if (aRank !== undefined || bRank !== undefined) {
      return (aRank ?? Number.MAX_SAFE_INTEGER) - (bRank ?? Number.MAX_SAFE_INTEGER);
    }
    return a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at);
  });
}

export type HomeData = {
  featured: Title[];
  trending: Title[];
  recent: Title[];
  popularMovies: Title[];
  african: Title[];
  series: Title[];
  drama: Title[];
  sports: Title[];
  shorts: Title[];
  featuredSoaps: Title[];
  channels: Channel[];
};

export const getHome = createServerFn({ method: "GET" }).handler(async (): Promise<HomeData> => {
  const sb = publicClient();
  const [{ data: titles, error }, { data: channels }, externalMovies, cloudItems] = await Promise.all([
    sb.from("titles").select("*").eq("is_published", true).order("created_at", { ascending: false }).limit(600),
    sb.from("channels").select("*").eq("is_published", true).order("sort_order").order("created_at"),
    getAllTermuxMovies(),
    getPlumCloudItems(),
  ]);
  if (error) {
    console.error("getHome catalogue query failed; showing Termux movies and live-channel fallback", error);
  }
  const cloudTitles = cloudItems.filter((item) => item.item_type !== "episode").map(plumCloudTitle);
  const all = applyMetadataOverrides(mergeExternalMovies(error ? cloudTitles : (titles ?? []), [...externalMovies, ...cloudTitles]));
  const byViews = [...all].sort((a, b) => b.views - a.views);
  const take = (list: Title[]) => list.slice(0, 24);
  return {
    featured: withoutPublicViewsList(all.filter((t) => t.is_featured).slice(0, 8)),
    trending: withoutPublicViewsList(take(byViews.filter((t) => t.views > 0))),
    recent: withoutPublicViewsList(take(all)),
    popularMovies: withoutPublicViewsList(take(byViews.filter((t) => t.category === "movie"))),
    african: withoutPublicViewsList(take(all.filter((t) => t.is_african))),
    series: withoutPublicViewsList(take(all.filter((t) => t.category === "series"))),
    drama: withoutPublicViewsList(take(all.filter((t) => t.category === "drama"))),
    sports: withoutPublicViewsList(take(all.filter((t) => t.category === "sports"))),
    shorts: withoutPublicViewsList(take(all.filter((t) => t.category === "shorts"))),
    featuredSoaps: withoutPublicViewsList(all.filter((t) => /^(uzalo|generations(?: the legacy)?|skeem saam)\b/i.test(t.title.trim())).sort((a, b) => b.created_at.localeCompare(a.created_at))),
    channels: mergeChannels(channels ?? []),
  };
});

export const getBrowse = createServerFn({ method: "GET" })
  .inputValidator((d: { category: string | null; african: boolean }) => d)
  .handler(async ({ data }): Promise<Title[]> => {
    let q = publicClient().from("titles").select("*").eq("is_published", true);
    if (data.category) q = q.eq("category", data.category);
    if (data.african) q = q.eq("is_african", true);
    const [{ data: rows, error }, externalMovies, cloudItems] = await Promise.all([
      q.order("created_at", { ascending: false }).limit(500),
      getAllTermuxMovies(),
      getPlumCloudItems(),
    ]);
    if (error && !externalMovies.length && !cloudItems.length) throw new Error("Could not load this category.");
    const cloudTitles = cloudItems.filter((item) => item.item_type !== "episode").map(plumCloudTitle);
    return withoutPublicViewsList(applyMetadataOverrides(mergeExternalMovies(rows ?? [], [...externalMovies, ...cloudTitles])).filter((title) =>
      (data.category ? title.category === data.category : true) &&
      (data.african ? title.is_african : true)
    ));
  });

export type TitleDetail = { title: Title; episodes: Episode[]; related: Title[] } | null;

export const getTitle = createServerFn({ method: "GET" })
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data }): Promise<TitleDetail> => {
    if (data.id.startsWith("plum-series-")) {
      const title = (await getAllTermuxMovies()).find((movie) => movie.id === data.id);
      return title ? { title: withoutPublicViews(title), episodes: importedSeriesEpisodes(data.id), related: [] } : null;
    }
    if (data.id.startsWith("termux-") || data.id.startsWith("plum-import-")) {
      const title = (await getAllTermuxMovies()).find((movie) => movie.id === data.id);
      return title ? { title: withoutPublicViews(title), episodes: [], related: [] } : null;
    }
    if (!/^[0-9a-f-]{36}$/i.test(data.id)) return null;
    const cloudItems = await getPlumCloudItems();
    const cloudItem = cloudItems.find((item) => item.id === data.id && item.item_type !== "episode");
    if (cloudItem) {
      const title = plumCloudTitle(cloudItem);
      return {
        title: withoutPublicViews(title),
        episodes: cloudItem.item_type === "series" ? plumCloudEpisodes(cloudItems, cloudItem.id) : [],
        related: [],
      };
    }
    const sb = publicClient();
    const { data: title } = await sb.from("titles").select("*").eq("id", data.id).maybeSingle();
    if (!title) return null;
    const enrichedTitle = withoutPublicViews(removeExpiredVideoLink(applyMetadataOverride(enrichFromStaticImport(title))));
    const [{ data: episodes }, { data: related }] = await Promise.all([
      sb.from("episodes").select("*").eq("title_id", title.id).order("season").order("episode_number"),
      sb
        .from("titles")
        .select("*")
        .eq("is_published", true)
        .eq("category", enrichedTitle.category)
        .neq("id", enrichedTitle.id)
        .order("views", { ascending: false })
        .limit(18),
    ]);
    return { title: enrichedTitle, episodes: episodes ?? [], related: withoutPublicViewsList(applyMetadataOverrides(related ?? [])) };
  });

export const searchTitles = createServerFn({ method: "GET" })
  .inputValidator((d: { q: string }) => ({ q: String(d.q ?? "").slice(0, 80) }))
  .handler(async ({ data }): Promise<Title[]> => {
    const term = data.q.trim().replace(/[%_,()]/g, " ");
    if (!term) return [];
    const [{ data: rows, error }, externalMovies, cloudItems] = await Promise.all([
      publicClient()
        .from("titles")
        .select("*")
        .eq("is_published", true)
        .or(`title.ilike.%${term}%,description.ilike.%${term}%`)
        .order("views", { ascending: false })
        .limit(60),
      getAllTermuxMovies(),
      getPlumCloudItems(),
    ]);
    if (error && !externalMovies.length && !cloudItems.length) throw new Error("Search is unavailable right now.");
    const cloudTitles = cloudItems.filter((item) => item.item_type !== "episode").map(plumCloudTitle);
    const matches = [...externalMovies, ...cloudTitles].filter((movie) =>
      `${movie.title} ${movie.description}`.toLowerCase().includes(term.toLowerCase())
    );
    return withoutPublicViewsList(applyMetadataOverrides(mergeExternalMovies(rows ?? [], matches)));
  });

export const listChannels = createServerFn({ method: "GET" }).handler(async (): Promise<Channel[]> => {
  const { data, error } = await publicClient()
    .from("channels")
    .select("*")
    .eq("is_published", true)
    .order("sort_order")
    .order("created_at");
  if (error) {
    // Built-in channels remain visible even if the database is temporarily unavailable.
    console.error("listChannels database query failed; showing built-in channels", error);
    return mergeChannels([]);
  }
  return mergeChannels(data ?? []);
});

export type ChannelDetail = { channel: Channel; items: ChannelItem[]; others: Channel[] } | null;

export const getChannel = createServerFn({ method: "GET" })
  .inputValidator((d: { slug: string }) => d)
  .handler(async ({ data }): Promise<ChannelDetail> => {
    const slug = data.slug.toLowerCase();

    // Keep the PLUM Exclusive Siya LIVE page independent of stale or malformed
    // database channel rows. Its viewer URL is refreshed from the Railway config
    // endpoint in the browser before the player is mounted.
    if (slug === "prumsport-exclusive") {
      const builtin = BUILTIN_CHANNELS.find((entry) => entry.channel.slug.toLowerCase() === slug)!;
      const streamItem: ChannelItem = {
        id: `item-${builtin.channel.id}`,
        channel_id: builtin.channel.id,
        title: "Siya Studios LIVE",
        video_url: "https://plum-rtmp-hls-ingest-production.up.railway.app/hls/live/plumtv/index.m3u8",
        duration_seconds: null,
        position: 0,
        source_type: "hls",
        created_at: builtin.channel.created_at,
      };
      return {
        channel: builtin.channel,
        items: [streamItem],
        others: mergeChannels([]).filter((entry) => entry.slug.toLowerCase() !== slug),
      };
    }

    const sb = publicClient();
    const { data: channel } = await sb.from("channels").select("*").ilike("slug", slug).order("created_at", { ascending: true }).limit(1).maybeSingle();

    if (channel) {
      const [{ data: items }, { data: others }] = await Promise.all([
        sb.from("channel_items").select("*").eq("channel_id", channel.id).order("position"),
        sb.from("channels").select("*").eq("is_published", true).neq("id", channel.id).order("sort_order"),
      ]);
      // Drop RTMP publish addresses accidentally saved as viewer URLs; browsers only play HTTP(S) MP4/HLS.
      const channelItems = (items ?? []).filter((item) => isBrowserPlayableSourceUrl(item.video_url));
      // Keep the built-in PLUM screen-broadcast channel playable even when an older
      // Supabase row exists without channel_items. The live HLS URL is resolved
      // client-side from Edge Config because the phone's Quick Tunnel hostname rotates.
      const builtin = BUILTIN_CHANNELS.find((b) => b.channel.slug.toLowerCase() === slug);
      const recoveredItems: ChannelItem[] = channelItems.length
        ? channelItems
        : builtin?.streamUrl
          ? [{
              id: `item-${builtin.channel.id}`,
              channel_id: channel.id,
              title: `${builtin.channel.name} (Built-in Live Fallback)`,
              video_url: builtin.streamUrl,
              duration_seconds: null,
              position: 0,
              source_type: "hls",
              created_at: channel.created_at,
            }]
          : builtin?.channel.slug === "prumsport-exclusive"
            ? [{
                id: `item-${builtin.channel.id}`,
                channel_id: channel.id,
                title: "prumSport Exclusive (Live Broadcast)",
                video_url: "",
                duration_seconds: null,
                position: 0,
                source_type: "hls",
                created_at: channel.created_at,
              }]
            : [];
      return { channel, items: recoveredItems, others: mergeChannels(others ?? []).filter((c) => c.id !== channel.id) };
    }

    const builtin = BUILTIN_CHANNELS.find((b) => b.channel.slug.toLowerCase() === slug);
    if (!builtin) return null;

    const streamItem: ChannelItem = {
      id: `item-${builtin.channel.id}`,
      channel_id: builtin.channel.id,
      title: `${builtin.channel.name} (Live Broadcast)`,
      video_url: builtin.streamUrl,
      duration_seconds: null,
      position: 0,
      source_type: "hls",
      created_at: builtin.channel.created_at,
    };

    const { data: dbOthers } = await sb.from("channels").select("*").eq("is_published", true).order("sort_order");
    const allOthers = mergeChannels(dbOthers ?? []).filter((c) => c.slug.toLowerCase() !== slug);

    return {
      channel: builtin.channel,
      items: builtin.streamUrl ? [streamItem] : [],
      others: allOthers,
    };
  });
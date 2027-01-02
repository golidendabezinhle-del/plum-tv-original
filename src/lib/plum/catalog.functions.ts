import {createServerFn} from "@tanstack/react-start";
import {getDb} from "@/lib/db.server";
import type {Channel,ChannelItem,Episode,Title} from "./types";
import {isValidChannelSlug} from "./channel-utils";
import {applyMetadataOverride,applyMetadataOverrides} from "./metadata-overrides";
import {STATIC_IMPORTED_MOVIES} from "./static-imported-movies";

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
    // The old Railway playlist currently returns HTTP 404. Keep this channel hidden
    // until a working broadcast feed is configured rather than showing a dead LIVE tile.
    streamUrl: "",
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
    // This Railway HLS endpoint currently returns HTTP 404. Hide until the
    // broadcast publisher is restored; do not show a non-working LIVE channel.
    streamUrl: "",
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

function sortableTimestamp(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  const parsed = Date.parse(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function mergeChannels(dbChannels: Channel[]): Channel[] {
  // Older imports can leave duplicate rows with the same slug. Keep the first
  // stable database row so the home page and channel directory never repeat it.
  const orderedDatabase = [...dbChannels].sort(
    (a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) ||
      sortableTimestamp(a.created_at) - sortableTimestamp(b.created_at),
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
  // Never advertise a built-in channel as live when its feed is not configured.
  const filtered = BUILTIN_CHANNELS
    .filter((builtin) => (Boolean(builtin.streamUrl) || builtin.channel.slug === "prumsport-exclusive") && !existingSlugs.has(builtin.channel.slug.toLowerCase()))
    .map((builtin) => builtin.channel);
  const featuredOrder = ["amc-thrillers", "sportsgrid-live", "red-bull-tv", "bein-sports-xtra"];
  const featuredRank = new Map(featuredOrder.map((slug, index) => [slug, index]));
  return [...uniqueDatabase, ...filtered].sort((a, b) => {
    const aRank = featuredRank.get(a.slug.toLowerCase());
    const bRank = featuredRank.get(b.slug.toLowerCase());
    if (aRank !== undefined || bRank !== undefined) {
      return (aRank ?? Number.MAX_SAFE_INTEGER) - (bRank ?? Number.MAX_SAFE_INTEGER);
    }
    return Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) ||
      sortableTimestamp(a.created_at) - sortableTimestamp(b.created_at);
  });
}

function withoutPublicViews<T extends {views:number}>(title:T):T{return {...title,views:0}}
function withoutPublicViewsList<T extends {views:number}>(items:T[]):T[]{return items.map(withoutPublicViews)}
const TERMUX_MOVIE_SERVER_URL=process.env["PLUM_MOVIE_SERVER_URL"]??"";
export async function getAllTermuxMovies():Promise<Title[]>{
 const fallback=STATIC_IMPORTED_MOVIES;
 if(!TERMUX_MOVIE_SERVER_URL)return fallback;
 try{
  const response=await fetch(`${TERMUX_MOVIE_SERVER_URL.replace(/\/+$/,"")}/api/movies`,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(7000),cache:"no-store"});
  if(!response.ok)return fallback;
  const payload=await response.json() as {movies?:Array<{id?:string;title?:string;year?:number;description?:string;genres?:string[];poster?:string;video?:string;category?:string}>};
  const expired=new Set(["the odyssey","the vanished","faces of death","bone cold","coffin 2","fatal affair","jeepers creepers reborn","ma","trick","the town that dreaded sundown","dasher","detective conan: one-eyed flashback","kingdom","labor day","fifty shades of grey","fifty shades darker"]);
  const live=(payload.movies??[]).filter(movie=>movie.title).map(movie=>{const now=new Date().toISOString();const id=`termux-${String(movie.id||movie.title).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}`;return{id,title:movie.title!,description:movie.description??"",category:movie.category||"movie",genres:movie.genres??[],release_year:movie.year??null,poster_url:movie.poster??null,backdrop_url:movie.poster??null,video_url:movie.video&&!expired.has(movie.title!.trim().toLowerCase())?movie.video:null,subtitle_url:null,source_type:null,is_african:false,is_featured:false,is_published:true,views:0,created_at:now,updated_at:now} as Title});
  const urls=new Set(live.map(movie=>movie.video_url).filter((url):url is string=>Boolean(url)));
  return [...fallback.filter(movie=>!movie.video_url||!urls.has(movie.video_url)),...live];
 }catch(error){console.warn("PLUM Termux movie server unavailable:",error);return fallback;}
}
function createdAtTimestamp(value: unknown): number {
 if (value instanceof Date) return value.getTime();
 if (typeof value === "number") return value;
 const parsed = Date.parse(String(value ?? ""));
 return Number.isFinite(parsed) ? parsed : 0;
}
function mergeExternalMovies(database:Title[],external:Title[]):Title[]{
 const byTitle=new Map(external.map(movie=>[movie.title.trim().toLowerCase(),movie]));
 const enriched=database.map(movie=>{const extra=byTitle.get(movie.title.trim().toLowerCase());return extra?{...movie,description:movie.description||extra.description,video_url:movie.video_url||extra.video_url||null,poster_url:movie.poster_url||extra.poster_url,backdrop_url:movie.backdrop_url||extra.backdrop_url}:movie});
 const existing=new Set(enriched.map(movie=>movie.title.trim().toLowerCase()));
 return [...enriched,...external.filter(movie=>!existing.has(movie.title.trim().toLowerCase()))].sort((a,b)=>createdAtTimestamp(b.created_at)-createdAtTimestamp(a.created_at));
}

export type HomeData={featured:Title[];trending:Title[];recent:Title[];popularMovies:Title[];dailySoaps:Title[];african:Title[];series:Title[];drama:Title[];sports:Title[];shorts:Title[];featuredSoaps:Title[];channels:Channel[]};
export const getHome=createServerFn({method:"GET"}).handler(async():Promise<HomeData>=>{
 let titles: readonly unknown[] = [];
 let channelRows: readonly unknown[] = [];
 try {
  const db=getDb();
  const [titleResult,channelResult]=await Promise.all([
   db`select id,title,description,category,genres,release_year,poster_url,backdrop_url,video_url,source_type,subtitle_url,is_african,is_featured,is_published,views,created_at,updated_at from public.plum_titles where is_published=true order by created_at desc limit 120`,
   db`select * from public.plum_channels where is_published=true order by sort_order,created_at`
  ]);
  titles=[...titleResult];
  channelRows=[...channelResult];
 } catch(error) {
  // Keep the public home page available if Neon is temporarily unreachable
  // or its schema has not been initialized. Auth/admin actions still report
  // their own database errors; this fallback does not grant access.
  console.error("PLUM home catalogue database unavailable; using local fallback catalogue:",error);
 }
 const all=applyMetadataOverrides([...titles] as unknown as Title[]);
 const views=[...all].sort((a,b)=>b.views-a.views);
 const take=(items:Title[])=>items.slice(0,16);
 const recent=all.slice(0,8);
 const recentIds=new Set(recent.map(title=>title.id));
 const soapNames=["uzalo","generations","skeem saam","skeem sami","isitha","the four of us"];
 const dailySoaps=soapNames.map(name=>all.find(title=>title.title.toLowerCase().includes(name))).filter((title):title is Title=>Boolean(title)).filter((title,index,items)=>items.findIndex(item=>item.id===title.id)===index);
 return {featured:withoutPublicViewsList(all.filter(t=>t.is_featured).slice(0,12)),trending:withoutPublicViewsList(take(views.filter(t=>t.views>0))),recent:withoutPublicViewsList(recent),popularMovies:withoutPublicViewsList(take(views.filter(t=>t.category==="movie"&&!recentIds.has(t.id)))),dailySoaps:withoutPublicViewsList(dailySoaps),african:withoutPublicViewsList(take(all.filter(t=>t.is_african))),series:withoutPublicViewsList(take(all.filter(t=>t.category==="series"))),drama:withoutPublicViewsList(take(all.filter(t=>t.category==="drama"))),sports:withoutPublicViewsList(take(all.filter(t=>t.category==="sports"))),shorts:withoutPublicViewsList(take(all.filter(t=>t.category==="shorts"))),featuredSoaps:withoutPublicViewsList(take(all.filter(t=>t.category==="series"&&t.is_featured))),channels:mergeChannels(channelRows as unknown as Channel[]).filter(channel=>{
  const builtin=BUILTIN_CHANNELS.find(entry=>entry.channel.slug.toLowerCase()===channel.slug.toLowerCase());
  return !builtin||Boolean(builtin.streamUrl)||builtin.channel.slug==="prumsport-exclusive";
 })};
});
export const getBrowse=createServerFn({method:"GET"}).inputValidator((d:{category:string|null;african:boolean})=>d).handler(async({data}):Promise<Title[]>=>{
 let rows: readonly unknown[] = [];
 try { const db=getDb(); rows=data.category&&data.african?await db`select * from public.plum_titles where is_published=true and category=${data.category} and is_african=true order by created_at desc limit 500`:data.category?await db`select * from public.plum_titles where is_published=true and category=${data.category} order by created_at desc limit 500`:data.african?await db`select * from public.plum_titles where is_published=true and is_african=true order by created_at desc limit 500`:await db`select * from public.plum_titles where is_published=true order by created_at desc limit 500`; } catch(error) { console.error("PLUM browse catalogue database unavailable; using local catalogue fallback:",error); }
 const external=STATIC_IMPORTED_MOVIES.filter(t=>(!data.category||t.category===data.category)&&(!data.african||t.is_african));
 return withoutPublicViewsList(applyMetadataOverrides(mergeExternalMovies(rows as unknown as Title[],external)));
});

export type TitleDetail={title:Title;episodes:Episode[];related:Title[]}|null;
export const getTitle=createServerFn({method:"GET"}).inputValidator((d:{id:string})=>d).handler(async({data}):Promise<TitleDetail>=>{
 if(data.id.startsWith("termux-")||data.id.startsWith("plum-import-")){const list=await getAllTermuxMovies();const title=list.find(t=>t.id===data.id);return title?{title:withoutPublicViews(title),episodes:[],related:withoutPublicViewsList(list.filter(t=>t.id!==title.id).slice(0,18))}:null;}
 if(!/^[0-9a-f-]{36}$/i.test(data.id))return null;
 const db=getDb();const rows=await db`select * from public.plum_titles where id=${data.id}::uuid and is_published=true limit 1`;if(!rows[0])return null;
 const title=applyMetadataOverride(rows[0] as unknown as Title);
 const [episodeRows,related]=await Promise.all([db`select * from public.plum_episodes where title_id=${data.id}::uuid`,db`select * from public.plum_titles where is_published=true and category=${title.category} and id<>${data.id}::uuid order by views desc limit 18`]);
 // Prefer an explicit E## source label when imported episode_number metadata is wrong.
 const episodes=(episodeRows as unknown as Episode[]).map((episode)=>{
  const label=String(episode.name??"").match(/(?:^|\b)E(?:P(?:ISODE)?)?\s*0*(\d+)\b/i);
  return label?{...episode,episode_number:Number(label[1])}:episode;
 }).sort((a,b)=>Number(a.season??1)-Number(b.season??1)||Number(a.episode_number??0)-Number(b.episode_number??0));
 return {title:withoutPublicViews(title),episodes,related:withoutPublicViewsList(applyMetadataOverrides(related as unknown as Title[]))};
});

export const searchTitles=createServerFn({method:"GET"}).inputValidator((d:{q:string})=>({q:String(d.q??"").slice(0,80)})).handler(async({data}):Promise<Title[]>=>{
 const term=data.q.trim();if(!term)return[];const pattern=`%${term.replace(/[\\%_,()]/g," ")}%`;
 const [rows,external]=await Promise.all([getDb()`select * from public.plum_titles where is_published=true and (title ilike ${pattern} or description ilike ${pattern}) order by views desc,created_at desc limit 100`,getAllTermuxMovies()]);
 const matches=external.filter(t=>t.title.toLowerCase().includes(term.toLowerCase())||t.description.toLowerCase().includes(term.toLowerCase()));
 return withoutPublicViewsList(applyMetadataOverrides(mergeExternalMovies(rows as unknown as Title[],matches)));
});

export const listChannels=createServerFn({method:"GET"}).handler(async():Promise<Channel[]>=>{
 const rows=await getDb()`select * from public.plum_channels where is_published=true order by sort_order,created_at`;
 return mergeChannels(rows as unknown as Channel[]).filter(channel=>{
  const builtin=BUILTIN_CHANNELS.find(entry=>entry.channel.slug.toLowerCase()===channel.slug.toLowerCase());
  return !builtin||Boolean(builtin.streamUrl);
 });
});

export type ChannelDetail={channel:Channel;items:ChannelItem[];others:Channel[]}|null;
export const getChannel=createServerFn({method:"GET"}).inputValidator((d:{slug:string})=>({slug:String(d.slug??"").toLowerCase()})).handler(async({data}):Promise<ChannelDetail>=>{
 const slug=data.slug;
 const builtin=BUILTIN_CHANNELS.find(entry=>entry.channel.slug.toLowerCase()===slug);
 if(slug==="prumsport-exclusive"&&builtin){
  // This channel is served directly by the same-phone Termux MediaMTX instance.
  // Do not make opening the live page depend on Neon or saved channel rows.
  return {channel:builtin.channel,items:[],others:[]};
 }
 if(builtin&&!builtin.streamUrl)return null;
 try {
  const db=getDb();
  const rows=await db`select * from public.plum_channels where lower(slug)=${slug} and is_published=true order by created_at limit 1`;
  const channel=(rows[0] as unknown as Channel|undefined)??builtin?.channel;
  if(!channel)return null;
  let items:ChannelItem[]=[];
  if(slug==="prumsport-exclusive"){
   const saved=rows[0]?await db`select * from public.plum_channel_items where channel_id=${channel.id}::uuid order by position`:[];
   items=(saved as unknown as ChannelItem[]).filter(item=>item.video_url&&!/\\.trycloudflare\\.com\\//i.test(item.video_url));
  } else if(builtin?.streamUrl){
   items=[{id:`item-${channel.id}`,channel_id:channel.id,title:channel.name,video_url:builtin.streamUrl,duration_seconds:null,position:0,source_type:"hls",created_at:channel.created_at}];
  } else if(rows[0]){
   const found=await db`select * from public.plum_channel_items where channel_id=${channel.id}::uuid order by position`;
   items=found as unknown as ChannelItem[];
  }
  const others=mergeChannels((await db`select * from public.plum_channels where is_published=true and lower(slug)<>${slug} order by sort_order,created_at`) as unknown as Channel[]).filter(c=>c.slug.toLowerCase()!==slug);
  return {channel,items,others};
 } catch(error) {
  // Keep the same-phone Termux live channel route available even if Neon is temporarily unreachable.
  if(slug==="prumsport-exclusive"&&builtin) {
   console.warn("PLUM TV Exclusive using its built-in channel fallback because the catalogue database is unavailable:",error);
   return {channel:builtin.channel,items:[],others:[]};
  }
  throw error;
 }
});
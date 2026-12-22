import {createServerFn} from "@tanstack/react-start";
import {getDb} from "@/lib/db.server";
import type {Channel,ChannelItem,Episode,Title} from "./types";
import {isValidChannelSlug} from "./channel-utils";
import {applyMetadataOverride,applyMetadataOverrides} from "./metadata-overrides";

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

function mergeChannels(dbChannels:Channel[]):Channel[]{
 const ordered=[...dbChannels].sort((a,b)=>a.sort_order-b.sort_order||a.created_at.localeCompare(b.created_at));
 const seen=new Set<string>();
 const unique=ordered.filter(channel=>{const slug=channel.slug.trim().toLowerCase();if(!slug||!isValidChannelSlug(slug)||seen.has(slug))return false;seen.add(slug);return true});
 const existing=new Set(unique.map(c=>c.slug.toLowerCase()));
 const fallback=BUILTIN_CHANNELS.filter(b=>!existing.has(b.channel.slug.toLowerCase())).map(b=>b.channel);
 const rank=new Map(["amc-thrillers","sportsgrid-live","red-bull-tv","bein-sports-xtra"].map((slug,index)=>[slug,index]));
 return [...unique,...fallback].sort((a,b)=>(rank.get(a.slug.toLowerCase())??999)-(rank.get(b.slug.toLowerCase())??999)||a.sort_order-b.sort_order||a.created_at.localeCompare(b.created_at));
}
function withoutPublicViews<T extends {views:number}>(title:T):T{return {...title,views:0}}
function withoutPublicViewsList<T extends {views:number}>(items:T[]):T[]{return items.map(withoutPublicViews)}
export async function getAllTermuxMovies():Promise<Title[]>{return []}

export type HomeData={featured:Title[];trending:Title[];recent:Title[];popularMovies:Title[];african:Title[];series:Title[];drama:Title[];sports:Title[];shorts:Title[];featuredSoaps:Title[];channels:Channel[]};
export const getHome=createServerFn({method:"GET"}).handler(async():Promise<HomeData>=>{
 const db=getDb();
 const [titles,channelRows]=await Promise.all([
  db`select * from public.plum_titles where is_published=true order by created_at desc limit 600`,
  db`select * from public.plum_channels where is_published=true order by sort_order,created_at`
 ]);
 const all=applyMetadataOverrides(titles as unknown as Title[]);
 const views=[...all].sort((a,b)=>b.views-a.views);
 const take=(items:Title[])=>items.slice(0,24);
 return {featured:withoutPublicViewsList(all.filter(t=>t.is_featured).slice(0,8)),trending:withoutPublicViewsList(take(views.filter(t=>t.views>0))),recent:withoutPublicViewsList(take(all)),popularMovies:withoutPublicViewsList(take(views.filter(t=>t.category==="movie"))),african:withoutPublicViewsList(take(all.filter(t=>t.is_african))),series:withoutPublicViewsList(take(all.filter(t=>t.category==="series"))),drama:withoutPublicViewsList(take(all.filter(t=>t.category==="drama"))),sports:withoutPublicViewsList(take(all.filter(t=>t.category==="sports"))),shorts:withoutPublicViewsList(take(all.filter(t=>t.category==="shorts"))),featuredSoaps:withoutPublicViewsList(take(all.filter(t=>t.category==="series"&&t.is_featured))),channels:mergeChannels(channelRows as unknown as Channel[])};
});

export const getBrowse=createServerFn({method:"GET"}).inputValidator((d:{category:string|null;african:boolean})=>d).handler(async({data}):Promise<Title[]>=>{
 const db=getDb();
 const rows=data.category&&data.african?await db`select * from public.plum_titles where is_published=true and category=${data.category} and is_african=true order by created_at desc limit 500`:data.category?await db`select * from public.plum_titles where is_published=true and category=${data.category} order by created_at desc limit 500`:data.african?await db`select * from public.plum_titles where is_published=true and is_african=true order by created_at desc limit 500`:await db`select * from public.plum_titles where is_published=true order by created_at desc limit 500`;
 return withoutPublicViewsList(applyMetadataOverrides(rows as unknown as Title[]));
});

export type TitleDetail={title:Title;episodes:Episode[];related:Title[]}|null;
export const getTitle=createServerFn({method:"GET"}).inputValidator((d:{id:string})=>d).handler(async({data}):Promise<TitleDetail>=>{
 if(!/^[0-9a-f-]{36}$/i.test(data.id))return null;
 const db=getDb();const rows=await db`select * from public.plum_titles where id=${data.id}::uuid and is_published=true limit 1`;if(!rows[0])return null;
 const title=applyMetadataOverride(rows[0] as unknown as Title);
 const [episodes,related]=await Promise.all([db`select * from public.plum_episodes where title_id=${data.id}::uuid order by season,episode_number`,db`select * from public.plum_titles where is_published=true and category=${title.category} and id<>${data.id}::uuid order by views desc limit 18`]);
 return {title:withoutPublicViews(title),episodes:episodes as unknown as Episode[],related:withoutPublicViewsList(applyMetadataOverrides(related as unknown as Title[]))};
});

export const searchTitles=createServerFn({method:"GET"}).inputValidator((d:{q:string})=>({q:String(d.q??"").slice(0,80)})).handler(async({data}):Promise<Title[]>=>{
 const term=data.q.trim();if(!term)return[];const pattern=`%${term.replace(/[\\%_,()]/g," ")}%`;
 const rows=await getDb()`select * from public.plum_titles where is_published=true and (title ilike ${pattern} or description ilike ${pattern}) order by views desc,created_at desc limit 100`;
 return withoutPublicViewsList(applyMetadataOverrides(rows as unknown as Title[]));
});

export const listChannels=createServerFn({method:"GET"}).handler(async():Promise<Channel[]>=>{
 const rows=await getDb()`select * from public.plum_channels where is_published=true order by sort_order,created_at`;
 return mergeChannels(rows as unknown as Channel[]);
});

export type ChannelDetail={channel:Channel;items:ChannelItem[];others:Channel[]}|null;
export const getChannel=createServerFn({method:"GET"}).inputValidator((d:{slug:string})=>({slug:String(d.slug??"").toLowerCase()})).handler(async({data}):Promise<ChannelDetail>=>{
 const slug=data.slug;const builtin=BUILTIN_CHANNELS.find(entry=>entry.channel.slug.toLowerCase()===slug);
 const db=getDb();const rows=await db`select * from public.plum_channels where lower(slug)=${slug} and is_published=true order by created_at limit 1`;
 const channel=(rows[0] as unknown as Channel|undefined)??builtin?.channel;if(!channel)return null;
 let items:ChannelItem[]=[];
 if(slug==="prumsport-exclusive"){items=[{id:"item-prumsport-exclusive",channel_id:channel.id,title:"Siya Studios LIVE",video_url:"https://plum-rtmp-hls-ingest-production.up.railway.app/hls/live/plumtv/index.m3u8",duration_seconds:null,position:0,source_type:"hls",created_at:channel.created_at}];}
 else if(rows[0]){const found=await db`select * from public.plum_channel_items where channel_id=${channel.id}::uuid order by position`;items=found as unknown as ChannelItem[];}
 if(!items.length&&builtin?.streamUrl){items=[{id:`item-${channel.id}`,channel_id:channel.id,title:channel.name,video_url:builtin.streamUrl,duration_seconds:null,position:0,source_type:"hls",created_at:channel.created_at}];}
 const others=mergeChannels((await db`select * from public.plum_channels where is_published=true and lower(slug)<>${slug} order by sort_order,created_at`) as unknown as Channel[]).filter(c=>c.slug.toLowerCase()!==slug);
 return {channel,items,others};
});

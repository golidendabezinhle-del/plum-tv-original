import {createFileRoute,Link} from "@tanstack/react-router";
import {queryOptions,useQuery} from "@tanstack/react-query";
import {getHome} from "@/lib/plum/catalog.functions";
import {getPlumWatchHistory} from "@/lib/plum/watch-history.functions";
import {PageShell} from "@/components/plum/PageShell";
import {ChannelCard,PosterCard,Row} from "@/components/plum/Media";
import type {PlumWatchHistoryItem} from "@/lib/plum/watch-history.functions";

const homeQuery=queryOptions({queryKey:["home"],queryFn:async()=>{try{return await getHome()}catch(error){console.error("PLUM home catalogue request failed:",error);return EMPTY_HOME}},staleTime:60_000});
const historyQuery=queryOptions({queryKey:["watch-history"],queryFn:()=>getPlumWatchHistory(),staleTime:30_000});
const EMPTY_HOME={featured:[],trending:[],recent:[],popularMovies:[],african:[],series:[],drama:[],sports:[],shorts:[],featuredSoaps:[],channels:[]} as Awaited<ReturnType<typeof getHome>>;
export const Route=createFileRoute("/")({head:()=>({meta:[{title:"PLUM TV — Movies, Series, African Films & Live TV"},{name:"description",content:"Watch movies, series, African films, drama, sports, shorts and live TV on PLUM TV."},{property:"og:title",content:"PLUM TV — Stream movies, series and live TV"},{property:"og:description",content:"Movies, series, African films, sports and live TV channels."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary_large_image"}]}),loader:async({context})=>{try{return await context.queryClient.ensureQueryData(homeQuery)}catch(error){console.error("PLUM home route loader failed:",error);return context.queryClient.setQueryData(homeQuery.queryKey,EMPTY_HOME)}},component:Home});
function ContinueCard({item}:{item:PlumWatchHistoryItem}){const progress=item.duration_seconds?Math.min(100,Math.max(0,item.position_seconds/item.duration_seconds*100)):0;return <Link to="/watch/$id" params={{id:item.title_id}} search={{ep:undefined}} className="block w-52 shrink-0 overflow-hidden rounded-xl border border-border bg-card"><div className="relative aspect-video bg-secondary"><img src={item.backdrop_url||item.poster_url||"/icons/plumtv-siya-logo.webp"} alt={item.title} className="h-full w-full object-cover"/><div className="absolute inset-x-0 bottom-0 h-1 bg-white/20"><div className="h-full bg-white" style={{width:`${progress}%`}}/></div></div><p className="truncate p-3 text-sm font-semibold">{item.title}</p></Link>}
function Home(){const {data}=useQuery({...homeQuery,initialData:EMPTY_HOME});const {data:history=[]}=useQuery(historyQuery);return <PageShell padTop><div className="mx-auto max-w-[1800px] px-4 pb-10 md:px-8"><section className="mt-8 overflow-hidden rounded-2xl border border-white/15 bg-black px-5 py-8 text-white md:px-10 md:py-12"><div className="flex flex-wrap items-end justify-between gap-5"><div><p className="text-xs font-bold uppercase tracking-[.25em] text-white/60">Your entertainment home</p><h1 className="mt-3 font-display text-4xl font-black tracking-tight md:text-6xl">Stream on <span className="text-white">PLUM.</span></h1><p className="mt-3 max-w-xl text-sm text-white/65 md:text-base">Movies, series, African stories and live channels — all in one place.</p></div><Link to="/explore" className="rounded-full border border-white/40 px-5 py-3 text-sm font-semibold transition hover:bg-white hover:text-black">Explore PLUM TV</Link></div></section>
{data.channels.length>0&&<Row heading="Live on PLUM"><>{data.channels.map(channel=><ChannelCard key={channel.id} channel={channel}/>)}</></Row>}
{history.length>0&&<Row heading="Continue watching"><>{history.map(item=><ContinueCard key={item.title_id} item={item}/>)}</></Row>}
{data.featured.length>0&&<Row heading="Featured"><>{data.featured.map(title=><PosterCard key={title.id} title={title}/>)}</></Row>}
{data.recent.length>0&&<Row heading="Recently added"><>{data.recent.map(title=><PosterCard key={title.id} title={title}/>)}</></Row>}
{data.popularMovies.length>0&&<Row heading="Popular movies"><>{data.popularMovies.map(title=><PosterCard key={title.id} title={title}/>)}</></Row>}
{data.series.length>0&&<Row heading="Series"><>{data.series.map(title=><PosterCard key={title.id} title={title}/>)}</></Row>}
{data.african.length>0&&<Row heading="African stories"><>{data.african.map(title=><PosterCard key={title.id} title={title}/>)}</></Row>}
{data.drama.length>0&&<Row heading="Drama"><>{data.drama.map(title=><PosterCard key={title.id} title={title}/>)}</></Row>}
{data.sports.length>0&&<Row heading="Sports"><>{data.sports.map(title=><PosterCard key={title.id} title={title}/>)}</></Row>}
{data.shorts.length>0&&<Row heading="Shorts"><>{data.shorts.map(title=><PosterCard key={title.id} title={title}/>)}</></Row>}
</div></PageShell>}

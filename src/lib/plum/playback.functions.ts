import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {getDb} from "@/lib/db.server";
import {getPlumSession} from "./auth.server";
import {readViewer} from "./viewer-auth.server";
import {requirePlumAdmin} from "@/integrations/plum/auth-middleware";

const presenceInput=z.object({visitorId:z.string().uuid(),sessionId:z.string().uuid(),mediaType:z.enum(["title","live"]),mediaId:z.string().min(1).max(200),active:z.boolean()});
export const recordPlumPageView=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({visitorId:z.string().uuid(),path:z.string().min(1).max(500)}).parse(v)).handler(async({data})=>{
 const sql=getDb();
 const metadata=JSON.stringify({visitorId:data.visitorId,path:data.path});
 await sql`insert into public.plum_analytics_events(event_name,metadata) values('page_view',${metadata}::jsonb)`;
 return {ok:true};
});

export const recordPlaybackPresence=createServerFn({method:"POST"}).inputValidator((v:unknown)=>presenceInput.parse(v)).handler(async({data})=>{
 const session=await getPlumSession();
 const sql=getDb();
 if(data.active){
  await sql`insert into public.plum_playback_presence (visitor_id,session_id,user_id,media_type,media_id,is_active,started_at,last_seen_at)
   values (${data.visitorId}::uuid,${data.sessionId}::uuid,${(session?.["id"] as string|undefined)??null}::uuid,${data.mediaType},${data.mediaId},true,now(),now())
   on conflict(session_id) do update set is_active=true,last_seen_at=now(),media_id=excluded.media_id,media_type=excluded.media_type,user_id=coalesce(excluded.user_id,plum_playback_presence.user_id)`;
 }else{
  await sql`update public.plum_playback_presence set is_active=false,last_seen_at=now(),ended_at=now() where session_id=${data.sessionId}::uuid`;
 }
 return {ok:true};
});

export const recordPlumView=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({titleId:z.string().uuid()}).parse(v)).handler(async({data})=>{
 const [adminSession,viewer]=await Promise.all([getPlumSession(),readViewer()]);
 const sql=getDb();
 let viewerUserId:string|null=(adminSession?.["id"] as string|undefined)??null;
 if(!viewerUserId&&viewer?.phone){
  const viewerRows=await sql`select id from public.plum_users where phone_e164=${viewer.phone} and disabled_at is null limit 1`;
  viewerUserId=viewerRows[0]?.["id"]?String(viewerRows[0]["id"]):null;
 }
 const rows=await sql`update public.plum_titles set views=views+1,updated_at=now() where id=${data.titleId}::uuid and is_published=true returning id`;
 if(rows[0])await sql`insert into public.plum_analytics_events(user_id,event_name,title_id,metadata) values (${viewerUserId}::uuid,'play_started',${data.titleId}::uuid,'{}'::jsonb)`;
 return {recorded:Boolean(rows[0])};
});

export const getPlumAdminAnalytics=createServerFn({method:"GET"}).middleware([requirePlumAdmin]).handler(async()=>{
 const sql=getDb();
 const [summary,topMovies,topSeries,recentVisitors]=await Promise.all([
  sql`select
   (select count(distinct metadata->>'visitorId')::int from public.plum_analytics_events where event_name='page_view' and created_at>now()-interval '30 days') as visitors,
   (select count(distinct metadata->>'visitorId')::int from public.plum_analytics_events where event_name='page_view' and created_at>now()-interval '5 minutes') as active_visitors,
   (select count(*)::int from public.plum_playback_presence where is_active=true and media_type='title' and last_seen_at>now()-interval '90 seconds') as watching_now,
   (select count(*)::int from public.plum_playback_presence where is_active=true and media_type='live' and last_seen_at>now()-interval '90 seconds') as live_viewers,
   (select count(*)::int from public.plum_playback_presence where last_seen_at>now()-interval '5 minutes') as browsing_players,
   (select count(*)::int from public.plum_analytics_events where event_name='play_started' and created_at>now()-interval '30 days') as plays,
   (select count(*)::int from public.plum_analytics_events where event_name='play_started' and user_id is null and created_at>now()-interval '30 days') as guest_plays,
   (select count(*)::int from public.plum_analytics_events e where e.event_name='play_started' and e.user_id is not null and e.created_at>now()-interval '30 days' and not exists(select 1 from public.plum_user_roles r where r.user_id=e.user_id and r.role='admin')) as registered_plays,
   (select count(*)::int from public.plum_analytics_events where event_name='page_view' and created_at>now()-interval '30 days') as page_views,
   (select count(*)::int from public.plum_users u where not exists (select 1 from public.plum_user_roles r where r.user_id=u.id and r.role='admin')) as signups,
   (select count(*)::int from public.plum_analytics_events where event_name='viewer_signin' and created_at>now()-interval '30 days') as signins,
   (select count(*)::int from public.plum_channels where is_published=true) as published_channels`,
  sql`select id,title,category,views from public.plum_titles where is_published=true and category='movie' order by views desc limit 20`,
  sql`select id,title,category,views from public.plum_titles where is_published=true and category='series' order by views desc limit 20`,
  sql`select visitor_id,max(last_seen_at) as last_seen_at,count(*)::int as sessions from public.plum_playback_presence where started_at>now()-interval '7 days' group by visitor_id order by last_seen_at desc limit 20`
 ]);
 const row=summary[0]??{};
 return {visitors:Number(row["visitors"]??0),activeVisitors:Number(row["active_visitors"]??0),watchingNow:Number(row["watching_now"]??0),liveViewers:Number(row["live_viewers"]??0),browsingPlayers:Number(row["browsing_players"]??0),plays:Number(row["plays"]??0),guestPlays:Number(row["guest_plays"]??0),registeredPlays:Number(row["registered_plays"]??0),pageViews:Number(row["page_views"]??0),signups:Number(row["signups"]??0),signins:Number(row["signins"]??0),publishedChannels:Number(row["published_channels"]??0),topMovies:topMovies.map(r=>({id:r["id"],title:r["title"],category:r["category"],views:Number(r["views"]??0)})),topSeries:topSeries.map(r=>({id:r["id"],title:r["title"],category:r["category"],views:Number(r["views"]??0)})),recentVisitors:recentVisitors.map(r=>({visitorId:r["visitor_id"],lastSeenAt:r["last_seen_at"],sessions:Number(r["sessions"]??0)}))};
});

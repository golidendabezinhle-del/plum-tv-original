import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {getDb} from "@/lib/db.server";
import {requirePlumAdmin} from "@/integrations/plum/auth-middleware";
const posterImage=z.string().max(650000).nullable().optional().refine((value)=>value==null||/^https?:\/\/\S+$/i.test(value)||/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/i.test(value),"Poster must be a web image URL or an uploaded JPG, PNG or WebP image.");
const publicVideoUrl=z.string().url().max(8000).refine((value)=>{const url=new URL(value);return ["http:","https:"].includes(url.protocol)&&!url.username&&!url.password;},"Use a public HTTP or HTTPS video URL.");

export const addExternalVideoToCatalog=createServerFn({method:"POST"}).middleware([requirePlumAdmin]).inputValidator((v:unknown)=>z.object({
 title:z.string().trim().min(1).max(240),description:z.string().max(5000).optional(),
 category:z.enum(["movie","series","drama","sports","shorts"]),
 releaseYear:z.number().int().min(1880).max(2200).nullable().optional(),
 posterUrl:posterImage,backdropUrl:posterImage,
 videoUrl:publicVideoUrl,sourceType:z.enum(["external","vcdn","backblaze","termux","cloudzet"]).optional(),genres:z.array(z.string().trim().min(1).max(60)).max(30).optional(),
 subtitleUrl:z.string().url().nullable().optional(),isAfrican:z.boolean().optional()
}).parse(v)).handler(async({data})=>{
 const db=getDb();
 const duplicate=await db`select id from public.plum_titles where video_url=${data.videoUrl} limit 1`;
 if(duplicate[0])return{id:String(duplicate[0]["id"]),duplicate:true};
 const rows=await db`insert into public.plum_titles(title,description,category,genres,release_year,poster_url,backdrop_url,video_url,subtitle_url,source_type,is_african,is_published) values(${data.title},${data.description??""},${data.category},${data.genres??[]},${data.releaseYear??null},${data.posterUrl??null},${data.backdropUrl??data.posterUrl??null},${data.videoUrl},${data.subtitleUrl??null},${data.sourceType??"external"},${data.isAfrican??false},true) returning id`;
 if(!rows[0])throw new Error("Could not add this video to PLUM.");return{id:rows[0]["id"] as string,duplicate:false};
});

export const listExternalSeriesForUpload=createServerFn({method:"GET"}).middleware([requirePlumAdmin]).inputValidator((v:unknown)=>z.object({}).parse(v)).handler(async()=>{
 const rows=await getDb()`select t.id,t.title,coalesce((select max(e.episode_number) from public.plum_episodes e where e.title_id=t.id and e.season=1),0)+1 as next_episode_number from public.plum_titles t where t.category in ('series','drama') order by t.title asc`;
 return rows.map((row)=>({id:String(row["id"]),title:String(row["title"]),nextEpisodeNumber:Number(row["next_episode_number"]??1)}));
});
export const addExternalSeriesToCatalog=createServerFn({method:"POST"}).middleware([requirePlumAdmin]).inputValidator((v:unknown)=>z.object({
 title:z.string().trim().min(1).max(240),existingSeriesId:z.string().uuid().optional(),description:z.string().max(5000).optional(),
 releaseYear:z.number().int().min(1880).max(2200).nullable().optional(),
 posterUrl:posterImage,backdropUrl:posterImage,
 genres:z.array(z.string().trim().min(1).max(60)).max(30).optional(),
 episodes:z.array(z.object({name:z.string().trim().max(240).optional(),videoUrl:publicVideoUrl})).min(1).max(100)
}).parse(v)).handler(async({data})=>{
 const db=getDb();
 const existing=data.existingSeriesId
  ? await db`select id from public.plum_titles where id=${data.existingSeriesId}::uuid and category in ('series','drama') limit 1`
  : await db`select id from public.plum_titles where title=${data.title} and category in ('series','drama') order by created_at desc limit 1`;
 if(data.existingSeriesId && !existing[0]) throw new Error("The selected series no longer exists. Refresh the series list and try again.");
 let titleId:string;
 if(existing[0]){
  titleId=String(existing[0]["id"]);
  await db`update public.plum_titles set description=case when ${data.description??""}='' then description else ${data.description??""} end,release_year=coalesce(${data.releaseYear??null},release_year),poster_url=coalesce(${data.posterUrl??null},poster_url),backdrop_url=coalesce(${data.backdropUrl??data.posterUrl??null},backdrop_url),genres=case when ${data.genres?.length??0}>0 then ${data.genres??[]} else genres end,is_published=true,updated_at=now() where id=${titleId}::uuid`;
 }else{
  const parent=await db`insert into public.plum_titles(title,description,category,genres,release_year,poster_url,backdrop_url,video_url,source_type,is_african,is_published) values(${data.title},${data.description??""},'series',${data.genres??[]},${data.releaseYear??null},${data.posterUrl??null},${data.backdropUrl??data.posterUrl??null},null,'external',false,true) returning id`;
  if(!parent[0])throw new Error("Could not create the series in PLUM.");
  titleId=String(parent[0]["id"]);
 }
 let added=0;let skipped=0;const addedUrls:string[]=[];const skippedUrls:string[]=[];const addedEpisodeNumbers:number[]=[];
 const numberRows=await db`select coalesce(max(episode_number),0) as max_number from public.plum_episodes where title_id=${titleId}::uuid and season=1`;
 let nextEpisodeNumber=Number(numberRows[0]?.["max_number"]??0)+1;
 for(let index=0;index<data.episodes.length;index++){
  const episode=data.episodes[index]!;
  const found=await db`select id from public.plum_episodes where title_id=${titleId}::uuid and video_url=${episode.videoUrl} limit 1`;
  if(found[0]){skipped++;skippedUrls.push(episode.videoUrl);continue;}
  let inserted:Record<string,unknown>[]=[];
  while(!inserted[0]){
   inserted=await db`insert into public.plum_episodes(title_id,season,episode_number,name,description,video_url,source_type,thumbnail_url) values(${titleId}::uuid,1,${nextEpisodeNumber},${episode.name?.trim() || `Episode ${nextEpisodeNumber}`},${data.description??""},${episode.videoUrl},'external',${data.posterUrl??data.backdropUrl??null}) on conflict (title_id,season,episode_number) do nothing returning id`;
   if(!inserted[0])nextEpisodeNumber++;
  }
  addedEpisodeNumbers.push(nextEpisodeNumber);
  nextEpisodeNumber++;
  added++;addedUrls.push(episode.videoUrl);
 }
 return{id:titleId,episodesAdded:added,episodesSkipped:skipped,addedUrls,skippedUrls,addedEpisodeNumbers};
});

const unavailable=()=>{throw new Error("Direct video-file import is paused because PLUM has not connected a media-storage provider. Add a public video URL instead; the movie record is saved in Neon.")};
export const startVideoImport=createServerFn({method:"POST"}).middleware([requirePlumAdmin]).inputValidator((v:unknown)=>z.object({url:z.string().url()}).parse(v)).handler(async()=>unavailable());
export const copyVideoImportPart=createServerFn({method:"POST"}).middleware([requirePlumAdmin]).inputValidator((v:unknown)=>z.unknown().parse(v)).handler(async()=>unavailable());
export const cancelVideoImport=createServerFn({method:"POST"}).middleware([requirePlumAdmin]).inputValidator((v:unknown)=>z.unknown().parse(v)).handler(async()=>({cancelled:true}));


// Lists playable video files in a publicly shared Google Drive folder.
// Configure GOOGLE_DRIVE_API_KEY in Vercel with the Google Drive API enabled.
export const scanGoogleDriveSeriesFolder=createServerFn({method:"POST"}).middleware([requirePlumAdmin]).inputValidator((v:unknown)=>z.object({folderUrl:z.string().url()}).parse(v)).handler(async({data})=>{
 const folderUrl=new URL(data.folderUrl);
 if(!["drive.google.com","www.drive.google.com"].includes(folderUrl.hostname)) throw new Error("Paste a Google Drive folder link.");
 const folderId=folderUrl.pathname.match(/\/folders\/([a-zA-Z0-9_-]+)/)?.[1];
 if(!folderId) throw new Error("That link does not look like a Google Drive folder link.");
 const apiKey=process.env["GOOGLE_DRIVE_API_KEY"];
 if(!apiKey) throw new Error("Google Drive folder scanning is not configured yet. Add GOOGLE_DRIVE_API_KEY to the PLUM TV Vercel project and redeploy.");
 const files: Array<{id:string,name:string,mimeType:string}>=[];
 let pageToken="";
 do {
  const params=new URLSearchParams({q:`'${folderId}' in parents and trashed=false`,fields:"nextPageToken,files(id,name,mimeType,webViewLink)",pageSize:"100",orderBy:"name"});
  params.set("key",apiKey); if(pageToken) params.set("pageToken",pageToken);
  const response=await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
  if(!response.ok){const detail=await response.text();throw new Error(response.status===403?"Google Drive cannot read this folder. Enable the Drive API and make sure the folder is shared as Anyone with the link · Viewer.":`Google Drive folder scan failed (${response.status}): ${detail.slice(0,240)}`);}
  const payload=await response.json() as {files?:Array<{id?:string,name?:string,mimeType?:string}>,nextPageToken?:string};
  for(const file of payload.files??[]){
   const mime=file.mimeType??"";
   const name=file.name??"";
   if(file.id && mime.startsWith("video/")) files.push({id:file.id,name,mimeType:mime});
  }
  pageToken=payload.nextPageToken??"";
  if(files.length>1000) throw new Error("This folder contains more than 1,000 video files. Split it into smaller season folders.");
 } while(pageToken);
 const natural=(a:{name:string},b:{name:string})=>a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:"base"});
 files.sort(natural);
 if(!files.length) throw new Error("No video files were found. Put the episodes directly inside the shared folder and try again.");
 return files.map((file,index)=>({id:file.id,name:file.name,episodeNumber:index+1,videoUrl:`https://drive.google.com/file/d/${file.id}/preview`}));
});

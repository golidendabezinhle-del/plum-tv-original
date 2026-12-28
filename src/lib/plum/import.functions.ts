import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {getDb} from "@/lib/db.server";
import {requirePlumAdmin} from "@/integrations/plum/auth-middleware";
const posterImage=z.string().max(650000).nullable().optional().refine((value)=>value==null||/^https?:\/\/\S+$/i.test(value)||/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/i.test(value),"Poster must be a web image URL or an uploaded JPG, PNG or WebP image.");
export const addExternalVideoToCatalog=createServerFn({method:"POST"}).middleware([requirePlumAdmin]).inputValidator((v:unknown)=>z.object({
 title:z.string().trim().min(1).max(240),description:z.string().max(5000).optional(),
 category:z.enum(["movie","series","drama","sports","shorts"]),
 releaseYear:z.number().int().min(1880).max(2200).nullable().optional(),
 posterUrl:posterImage,backdropUrl:posterImage,
 videoUrl:z.string().url().max(8000),sourceType:z.enum(["external","vcdn","backblaze","termux","cloudzet"]).optional(),genres:z.array(z.string().trim().min(1).max(60)).max(30).optional(),
 subtitleUrl:z.string().url().nullable().optional(),isAfrican:z.boolean().optional()
}).parse(v)).handler(async({data})=>{
 const url=new URL(data.videoUrl);if(!["http:","https:"].includes(url.protocol)||url.username||url.password)throw new Error("Use a public HTTP or HTTPS video URL.");
 const rows=await getDb()`insert into public.plum_titles(title,description,category,genres,release_year,poster_url,backdrop_url,video_url,subtitle_url,source_type,is_african,is_published) values(${data.title},${data.description??""},${data.category},${data.genres??[]},${data.releaseYear??null},${data.posterUrl??null},${data.backdropUrl??data.posterUrl??null},${data.videoUrl},${data.subtitleUrl??null},${data.sourceType??'external'},${data.isAfrican??false},true) returning id`;
 if(!rows[0])throw new Error("Could not add this video to PLUM.");return{id:rows[0]["id"] as string};
});
const unavailable=()=>{throw new Error("Direct video-file import is paused because PLUM has not connected a media-storage provider. Add a public video URL instead; the movie record is saved in Neon.")};
export const startVideoImport=createServerFn({method:"POST"}).middleware([requirePlumAdmin]).inputValidator((v:unknown)=>z.object({url:z.string().url()}).parse(v)).handler(async()=>unavailable());
export const copyVideoImportPart=createServerFn({method:"POST"}).middleware([requirePlumAdmin]).inputValidator((v:unknown)=>z.unknown().parse(v)).handler(async()=>unavailable());
export const cancelVideoImport=createServerFn({method:"POST"}).middleware([requirePlumAdmin]).inputValidator((v:unknown)=>z.unknown().parse(v)).handler(async()=>({cancelled:true}));

export const getVcdnPublicToken=createServerFn({method:"POST"}).middleware([requirePlumAdmin]).inputValidator((v:unknown)=>z.object({}).parse(v)).handler(async()=>{
 const token=process.env["VCDN_PUBLIC_TOKEN"];
 if(!token)throw new Error("VCDN_PUBLIC_TOKEN is missing from the PLUM TV Render environment.");
 const baseUrl=(process.env["VCDN_UPLOAD_BASE_URL"]||"https://cdn.vcdn.me").replace(/\/+$/,"");
 return {token,baseUrl};
});

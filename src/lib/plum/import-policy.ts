import {z} from "zod";
export const IMPORT_CHUNK_BYTES=8*1024*1024;
export const importUrlSchema=z.object({url:z.string().url().max(2048).refine(v=>/^https?:\/\//i.test(v),"Only HTTP and HTTPS sources can be imported.")});
export const transferSchema=z.object({url:z.string().url(),uploadUrl:z.string().url(),path:z.string().min(1).max(1024),size:z.number().int().positive(),contentType:z.string().min(1),validator:z.string().nullable().optional()});
export function videoFormat(bytes:Uint8Array){const text=String.fromCharCode(...bytes.slice(4,12));if(text.includes("ftyp"))return{extension:"mp4",contentType:"video/mp4"};if(bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3)return{extension:"webm",contentType:"video/webm"};if(bytes[0]===0x47&&bytes[1]===0x49&&bytes[2]===0x46)return{extension:"gif",contentType:"image/gif"};throw new Error("The source does not appear to be a supported video file.");}

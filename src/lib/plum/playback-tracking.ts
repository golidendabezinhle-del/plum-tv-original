import {recordPlaybackPresence} from "@/lib/plum/playback.functions";
function storedUuid(storage:Storage,key:string):string{try{const existing=storage.getItem(key);if(existing)return existing;const created=crypto.randomUUID();storage.setItem(key,created);return created}catch{return crypto.randomUUID()}}
export function beginPlaybackTracking(mediaType:"title"|"live",mediaId:string):()=>void{
 const visitorId=storedUuid(window.localStorage,"plumtv.analytics.visitor");
 const sessionId=crypto.randomUUID();let stopped=false;
 const record=(active:boolean)=>{void recordPlaybackPresence({data:{visitorId,sessionId,mediaType,mediaId,active}}).catch(error=>console.warn("PLUM playback presence unavailable:",error))};
 record(true);const heartbeat=window.setInterval(()=>{if(!stopped)record(true)},30_000);
 return()=>{if(stopped)return;stopped=true;window.clearInterval(heartbeat);record(false)};
}

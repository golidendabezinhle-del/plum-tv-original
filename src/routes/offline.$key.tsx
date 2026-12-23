import {createFileRoute,useNavigate} from "@tanstack/react-router";
import {useEffect,useState} from "react";
import {Loader2,WifiOff} from "lucide-react";
import {VideoPlayer} from "@/components/plum/VideoPlayer";
import {getOfflineVideo,type OfflineDownload} from "@/lib/plum/offline";
export const Route=createFileRoute("/offline/$key")({
  head: () => ({ meta: [
    { title: "Offline player — PLUM TV" },
    { name: "description", content: "Play a saved PLUM TV video on this device." },
    { property: "og:title", content: "PLUM TV offline player" },
    { property: "og:description", content: "Watch saved PLUM TV videos offline." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component:OfflinePlayback,
});
function OfflinePlayback(){const {key}=Route.useParams();const navigate=useNavigate();const [item,setItem]=useState<OfflineDownload|null>(null);const [missing,setMissing]=useState(false);useEffect(()=>{let active=true;let objectUrl:string|undefined;getOfflineVideo(key).then(value=>{if(!active)return;if(value){objectUrl=value.url;setItem(value);}else setMissing(true);}).catch(()=>setMissing(true));return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};},[key]);if(!item&&!missing)return <div className="fixed inset-0 flex items-center justify-center bg-background"><Loader2 className="h-8 w-8 animate-spin text-primary"/></div>;if(missing||!item)return <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center"><WifiOff className="h-10 w-10 text-muted-foreground"/><h1 className="mt-4 text-2xl font-semibold">Download not found</h1><p className="mt-2 text-sm text-muted-foreground">This video may have been removed from this device.</p><button onClick={()=>navigate({to:"/downloads"})} className="mt-5 rounded bg-primary px-5 py-2.5 font-semibold text-primary-foreground">My Downloads</button></div>;return <VideoPlayer key={item.key} src={item.url} storedType="video" title={item.title} subtitle={item.subtitle} startAt={0} onBack={()=>navigate({to:"/downloads"})}/>;}
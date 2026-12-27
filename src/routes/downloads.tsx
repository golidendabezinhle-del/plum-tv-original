import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useState} from "react";
import {Download,Trash2,Play,WifiOff,Loader2} from "lucide-react";
import {toast} from "sonner";
import {PageShell} from "@/components/plum/PageShell";
import {listOfflineVideos,removeOfflineVideo,type OfflineDownload} from "@/lib/plum/offline";

declare global {
  interface Window {
    __plumUploadCallbacks?: Record<string, (message: { type: "progress" | "done" | "error"; percent?: number; data?: { status?: string; storage?: { internal?: boolean; sd?: boolean } }; body?: string; message?: string }) => void>;
    PlumNative?: {
      downloadVideo: (url: string, title: string, subtitle: string) => string;
      getDownloads: () => string;
      playDownload: (id: number) => void;
      removeDownload: (id: number) => void;
      pickAndPlayVideo: () => void;
      checkUploadHealth: (baseUrl: string, callbackId: string) => boolean;
      uploadVideo: (baseUrl: string, fileName: string, fileSize: number, storage: string, title: string, contentKind: string, callbackId: string) => boolean;
    };
  }
}
type NativeDownload = {id:number;title:string;subtitle:string;status:number;totalBytes:number;downloadedBytes:number;uri:string};
export const Route=createFileRoute("/downloads")({
  head: () => ({ meta: [
    { title: "My Downloads — PLUM TV" },
    { name: "description", content: "Your PLUM TV videos saved on this device." },
    { property: "og:title", content: "PLUM TV downloads" },
    { property: "og:description", content: "Videos saved for offline viewing on PLUM TV." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component:DownloadsPage,
});

function size(n:number){return n?n>=1024**3?`${(n/1024**3).toFixed(1)} GB`:`${(n/1024**2).toFixed(0)} MB`:"Saved video";}
function statusLabel(status:number){
  if(status===8)return "Ready offline";
  if(status===16)return "Download failed";
  if(status===4)return "Paused";
  return "Downloading…";
}
function DownloadsPage(){
  const [items,setItems]=useState<OfflineDownload[]>([]);
  const [nativeItems,setNativeItems]=useState<NativeDownload[]>([]);
  const [loading,setLoading]=useState(true);
  const [offline,setOffline]=useState(false);
  const refreshNative=()=>{
    try{setNativeItems(window.PlumNative?JSON.parse(window.PlumNative.getDownloads()):[]);}catch{setNativeItems([]);}
  };
  useEffect(()=>{
    setOffline(!navigator.onLine);
    const update=()=>setOffline(!navigator.onLine);
    window.addEventListener("online",update);window.addEventListener("offline",update);
    void listOfflineVideos().then(setItems).catch(()=>toast.error("Could not read browser downloads."));
    refreshNative();
    const timer=window.setInterval(refreshNative,1500);
    setLoading(false);
    return()=>{window.removeEventListener("online",update);window.removeEventListener("offline",update);window.clearInterval(timer);};
  },[]);
  const remove=async(key:string)=>{
    try{await removeOfflineVideo(key);setItems(v=>v.filter(x=>x.key!==key));toast.success("Download removed");}
    catch{toast.error("Could not remove this download.");}
  };
  const removeNative=(id:number)=>{
    window.PlumNative?.removeDownload(id);
    setNativeItems(v=>v.filter(x=>x.id!==id));
  };
  return <PageShell><section className="mx-auto min-h-[65vh] max-w-[1200px] px-4 py-10 md:px-8">
    <div className="mb-8 flex items-center gap-3"><div className="rounded-xl bg-primary/15 p-3"><Download className="h-6 w-6 text-primary"/></div><div><h1 className="font-display text-4xl">My Downloads</h1><p className="mt-1 text-sm text-muted-foreground">Videos saved on this device for offline viewing</p></div></div>
    {typeof window !== "undefined" && window.PlumNative?.pickAndPlayVideo && <div className="mb-5"><button type="button" onClick={()=>window.PlumNative?.pickAndPlayVideo()} className="rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground hover:bg-secondary">Play a video from Gallery</button></div>}
    {offline&&<div className="mb-5 flex items-center gap-2 rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-300"><WifiOff className="h-4 w-4"/> You are offline. Saved videos are listed below.</div>}
    {nativeItems.length>0&&<div className="mb-8"><h2 className="mb-3 text-xl font-semibold">Android downloads</h2><div className="grid gap-3 sm:grid-cols-2">
      {nativeItems.map(item=><article key={item.id} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3"><div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-secondary">{item.status===8?<Play className="h-6 w-6 text-primary"/>:<Loader2 className="h-6 w-6 animate-spin text-primary"/>}</div><div className="min-w-0 flex-1"><h3 className="truncate font-semibold">{item.title}</h3><p className="truncate text-xs text-muted-foreground">{item.subtitle||statusLabel(item.status)} · {item.totalBytes>0?size(item.totalBytes):statusLabel(item.status)}</p>{item.status===8?<button type="button" onClick={()=>window.PlumNative?.playDownload(item.id)} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary"><Play className="h-3.5 w-3.5"/> Play offline</button>:<p className="mt-2 text-xs text-primary">{statusLabel(item.status)} {item.totalBytes>0?`· ${Math.round(item.downloadedBytes/item.totalBytes*100)}%`:""}</p>}</div><button type="button" onClick={()=>removeNative(item.id)} aria-label={`Delete ${item.title}`} className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-4 w-4"/></button></article>)}
    </div></div>}
    <h2 className="mb-3 text-xl font-semibold">Browser offline saves</h2>
    {loading?<p className="text-muted-foreground">Loading downloads…</p>:items.length===0&&nativeItems.length===0?<div className="rounded-xl border border-dashed border-border px-6 py-16 text-center"><Download className="mx-auto h-10 w-10 text-muted-foreground"/><h2 className="mt-4 text-xl font-semibold">No downloads yet</h2><p className="mt-2 text-sm text-muted-foreground">Open a movie or episode and tap Download to save it to this device.</p><Link to="/" className="mt-5 inline-flex rounded bg-primary px-5 py-2.5 font-semibold text-primary-foreground">Browse PLUM TV</Link></div>:items.length===0?<p className="text-sm text-muted-foreground">No browser-based downloads. Your Android downloads are listed above.</p>:<div className="grid gap-3 sm:grid-cols-2">{items.map(item=><article key={item.key} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3"><div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-secondary"><Download className="h-6 w-6 text-primary"/></div><div className="min-w-0 flex-1"><h2 className="truncate font-semibold">{item.title}</h2><p className="truncate text-xs text-muted-foreground">{item.subtitle||"Movie"} · {size(item.size)}</p><Link to="/offline/$key" params={{key:item.key}} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary"><Play className="h-3.5 w-3.5"/> Watch offline</Link></div><button type="button" onClick={()=>void remove(item.key)} aria-label={`Delete ${item.title}`} className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-4 w-4"/></button></article>)}</div>}
  </section></PageShell>;
}
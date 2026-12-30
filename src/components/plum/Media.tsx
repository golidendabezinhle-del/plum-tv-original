import * as React from "react"; import {Link} from "@tanstack/react-router"; import type {Title,Channel} from "@/lib/plum/types"; import {cn} from "@/lib/utils"; export function Img({src,alt,className,...props}:{src?:string|null;alt:string;className?:string;[key:string]:any}){return <img src={src||"/icons/plumtv-siya-logo.webp"} alt={alt} loading="lazy" decoding="async" className={cn("object-cover",className)} {...props}/>}; export function Spinner({className}:{className?:string}){return <div className={cn("h-8 w-8 animate-spin rounded-full border-2 border-current border-t-transparent",className)} role="status" aria-label="Loading"/>}; export function EmptyState({title,body}:{title:string;body:string}){return <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center"><h3 className="text-lg font-semibold">{title}</h3><p className="mt-2 text-sm text-muted-foreground">{body}</p></div>}; export function PosterCard({title,compact=false}:{title:Title;compact?:boolean}){return <Link to="/title/$id" params={{id:title.id}} className={cn("block shrink-0 overflow-hidden border border-border bg-card",compact?"w-full min-w-0 rounded-lg":"w-36 rounded-xl")}><div className="aspect-[2/3]"><Img src={title.poster_url??title.backdrop_url} alt={title.title} className="h-full w-full"/></div><p className={cn("truncate font-semibold",compact?"px-1.5 py-1.5 text-[11px] leading-tight":"p-2 text-sm")}>{title.title}</p></Link>}; export function Row({heading,children}:{heading:string;children:React.ReactNode}){return <section className="my-8"><h2 className="mb-4 font-display text-2xl">{heading}</h2><div className="scrollbar-none flex gap-4 overflow-x-auto pb-2">{children}</div></section>}; export function TitleGrid({titles}:{titles:Title[]}){return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">{titles.map(title=><PosterCard key={title.id} title={title}/>)}</div>}; const CHANNEL_POSTERS: Record<string, string> = {
  "plumseries-broadcast": "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=1000&auto=format&fit=crop",
  "bein-sports-xtra": "https://images.unsplash.com/photo-1522778119026-d647f0596c20?w=1000&auto=format&fit=crop",
  "plum-sports-live": "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=1000&auto=format&fit=crop",
  "red-bull-tv": "https://images.unsplash.com/photo-1530549387789-4c1017266635?w=1000&auto=format&fit=crop",
  "sportsgrid-live": "https://images.unsplash.com/photo-1517649763962-0c623066013b?w=1000&auto=format&fit=crop",
  "amc-thrillers": "https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?w=1000&auto=format&fit=crop",
  "24-hour-movies": "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=1000&auto=format&fit=crop",
  "30a-classic-cinema": "https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?w=1000&auto=format&fit=crop",
  "prumsport-exclusive": "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=1000&auto=format&fit=crop",
};
export function ChannelCard({channel}:{channel:Channel}) {
  const poster = CHANNEL_POSTERS[channel.slug] ?? channel.logo_url ?? "/icons/plumtv-siya-logo.webp";
  return (
    <Link to="/live/$slug" params={{slug:channel.slug}} className="group block w-full shrink-0 overflow-hidden rounded-xl border border-border bg-card transition-transform hover:-translate-y-1 hover:border-foreground/30 sm:w-72">
      <div className="relative aspect-[16/9] overflow-hidden bg-charcoal">
        <img src={poster} alt={channel.name + " live poster"} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/25 to-black/10" />
        <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-red-600 px-2.5 py-1 text-[10px] font-extrabold tracking-widest text-white">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> LIVE
        </div>
        {channel.logo_url && <div className="absolute right-3 top-3 flex h-10 w-14 items-center justify-center rounded-md bg-black/65 p-1.5 backdrop-blur-sm"><img src={channel.logo_url} alt="" loading="lazy" className="max-h-full max-w-full object-contain" /></div>}
        <div className="absolute inset-x-0 bottom-0 p-4">
          <p className="font-display text-xl font-bold leading-tight text-white drop-shadow md:text-2xl">{channel.name}</p>
          <p className="mt-1 line-clamp-1 text-xs text-white/80">{channel.is_realtime ? "Live broadcast" : "24/7 channel"}</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 p-3">
        <p className="line-clamp-2 min-w-0 flex-1 text-xs text-muted-foreground">{channel.description}</p>
        <span className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-semibold">Watch <span aria-hidden="true">›</span></span>
      </div>
    </Link>
  );
}
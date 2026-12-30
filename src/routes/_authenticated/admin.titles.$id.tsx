import {createFileRoute,Link} from "@tanstack/react-router";
import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {useEffect,useState} from "react";
import {toast} from "sonner";
import {PageShell} from "@/components/plum/PageShell";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Textarea} from "@/components/ui/textarea";
import {PhonePosterUpload} from "@/components/plum/admin/PhonePosterUpload";
import {listAdminTitles,updateAdminTitle} from "@/lib/plum/admin-catalog.functions";
import {CATEGORIES,CATEGORY_LABEL,type Category,type Title} from "@/lib/plum/types";
export const Route=createFileRoute("/_authenticated/admin/titles/$id")({component:TitleEditor});
function TitleEditor(){
 const {id}=Route.useParams();const qc=useQueryClient();
 const {data:titles=[],isLoading,error}=useQuery({queryKey:["admin","titles"],queryFn:()=>listAdminTitles()});
 const item=titles.find(row=>row.id===id) as Title|undefined;
 const [title,setTitle]=useState("");const [description,setDescription]=useState("");const [category,setCategory]=useState<Category>("movie");const [year,setYear]=useState("");const [poster,setPoster]=useState("");const [backdrop,setBackdrop]=useState("");const [video,setVideo]=useState("");const [subtitle,setSubtitle]=useState("");const [genres,setGenres]=useState("");const [african,setAfrican]=useState(false);const [featured,setFeatured]=useState(false);const [published,setPublished]=useState(false);
 useEffect(()=>{if(!item)return;setTitle(item.title);setDescription(item.description||"");setCategory(item.category as Category);setYear(item.release_year?String(item.release_year):"");setPoster(item.poster_url||"");setBackdrop(item.backdrop_url||"");setVideo(item.video_url||"");setSubtitle(item.subtitle_url||"");setGenres((item.genres||[]).join(", "));setAfrican(item.is_african);setFeatured(item.is_featured);setPublished(item.is_published);},[item?.id]);
 const save=useMutation({mutationFn:()=>updateAdminTitle({data:{id,patch:{title:title.trim(),description,category,release_year:year?Number(year):null,poster_url:poster||null,backdrop_url:backdrop||null,video_url:video||null,subtitle_url:subtitle||null,genres:genres.split(",").map(x=>x.trim()).filter(Boolean),is_african:african,is_featured:featured,is_published:published}}}),onSuccess:()=>{toast.success("Content details updated.");void qc.invalidateQueries({queryKey:["admin","titles"]});void qc.invalidateQueries({queryKey:["home"]});},onError:e=>toast.error(e instanceof Error?e.message:"Could not update this title.")});
 if(isLoading)return <PageShell><div className="mx-auto max-w-3xl px-4 py-12">Loading content…</div></PageShell>;
 if(error||!item)return <PageShell><div className="mx-auto max-w-3xl px-4 py-12"><p className="text-destructive">{error instanceof Error?error.message:"Content item not found."}</p><Button asChild className="mt-4"><Link to="/admin">Back to Content</Link></Button></div></PageShell>;
 return <PageShell><div className="mx-auto max-w-3xl px-4 py-8"><div className="mb-6 flex items-center justify-between gap-3"><div><h1 className="font-display text-3xl">Edit content</h1><p className="mt-1 text-sm text-muted-foreground">Update the title, artwork, category and video source.</p></div><Button variant="outline" asChild><Link to="/admin">Back</Link></Button></div>
 <form className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();save.mutate();}}>
 <div className="space-y-1 sm:col-span-2"><Label>Title</Label><Input value={title} onChange={e=>setTitle(e.target.value)} required/></div>
 <div className="space-y-1"><Label>Category</Label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={category} onChange={e=>setCategory(e.target.value as Category)}>{CATEGORIES.map(c=><option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select></div>
 <div className="space-y-1"><Label>Release year</Label><Input type="number" min="1880" max="2200" value={year} onChange={e=>setYear(e.target.value)}/></div>
 <div className="space-y-1"><Label>Genres · comma separated</Label><Input value={genres} onChange={e=>setGenres(e.target.value)}/></div>
 <div className="space-y-2 sm:col-span-2"><PhonePosterUpload value={poster} onChange={setPoster} id="plum-edit-content-poster"/><div className="space-y-1"><Label>Or poster image URL</Label><Input value={poster.startsWith("data:image/")?"":poster} onChange={e=>setPoster(e.target.value)} placeholder="https://example.com/poster.jpg"/></div></div>
 <div className="space-y-2 sm:col-span-2"><PhonePosterUpload mode="backdrop" value={backdrop} onChange={setBackdrop} id="plum-edit-content-backdrop"/><div className="space-y-1"><Label>Or backdrop image URL</Label><Input value={backdrop.startsWith("data:image/")?"":backdrop} onChange={e=>setBackdrop(e.target.value)} placeholder="https://example.com/backdrop.jpg"/></div></div>
 <div className="space-y-1 sm:col-span-2"><Label>Video source URL</Label><Input value={video} onChange={e=>setVideo(e.target.value)}/></div>
 <div className="space-y-1 sm:col-span-2"><Label>Subtitle URL</Label><Input value={subtitle} onChange={e=>setSubtitle(e.target.value)}/></div>
 <div className="space-y-1 sm:col-span-2"><Label>Description</Label><Textarea rows={5} value={description} onChange={e=>setDescription(e.target.value)}/></div>
 <div className="flex flex-wrap gap-5 sm:col-span-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={african} onChange={e=>setAfrican(e.target.checked)}/> African content</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={featured} onChange={e=>setFeatured(e.target.checked)}/> Feature on home page</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={published} onChange={e=>setPublished(e.target.checked)}/> Published</label></div>
 <div className="sm:col-span-2"><Button type="submit" disabled={save.isPending}>{save.isPending?"Saving…":"Save changes"}</Button></div>
 </form></div></PageShell>;
}

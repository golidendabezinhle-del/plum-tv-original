import {createFileRoute,Link,useNavigate} from "@tanstack/react-router";
import {useEffect,useState} from "react";
import {Loader2,ShieldCheck} from "lucide-react";
import {toast} from "sonner";
import {currentPlumSession,logoutPlum} from "@/lib/plum/auth.functions";
import {AdminPinAccess} from "@/components/plum/AdminPinAccess";
import {Logo} from "@/components/plum/Logo";
import {safeSignInPath} from "@/lib/plum/auth-redirect";
export const Route=createFileRoute("/auth")({validateSearch:(s:Record<string,unknown>)=>({redirect:typeof s["redirect"]==="string"?s["redirect"]:undefined}),head:()=>({meta:[{title:"Administrator sign in — PLUM TV"},{name:"description",content:"Private PLUM TV administrator access."}]}),component:AuthPage});
function AuthPage(){const {redirect}=Route.useSearch(),navigate=useNavigate();const [checking,setChecking]=useState(true);
 useEffect(()=>{let active=true;void currentPlumSession().then(s=>{if(!active)return;if(s?.["is_admin"]===true)void navigate({href:safeSignInPath(redirect),replace:true});else setChecking(false)}).catch(()=>{if(active)setChecking(false)});return()=>{active=false}},[navigate,redirect]);
 const done=async()=>{const s=await currentPlumSession();if(s?.["is_admin"]!==true){await logoutPlum();toast.error("Administrator access could not be confirmed.");return}await navigate({href:safeSignInPath(redirect),replace:true})};
 if(checking)return <div className="flex min-h-screen items-center justify-center gap-2 bg-background px-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin"/>Restoring administrator session…</div>;
 return <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12"><section className="w-full max-w-md space-y-5 rounded-2xl border border-border bg-card p-6 shadow-2xl"><div className="text-center"><Logo className="justify-center"/><h1 className="mt-5 text-xl font-bold">Administrator access</h1><p className="mt-1 text-sm text-muted-foreground">Sign in using your approved email address and six-digit PIN.</p></div><AdminPinAccess onSuccess={()=>void done()}/><p className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4"/>Private administrator account</p><div className="text-center"><Link to="/" className="text-xs text-muted-foreground underline">Back to PLUM TV</Link></div></section></main>;
}
import {createFileRoute,Link,useNavigate} from "@tanstack/react-router";
import {ArrowLeft,ShieldCheck} from "lucide-react";
import {ViewerPhoneAccess} from "@/components/plum/ViewerPhoneAccess";
import {Logo} from "@/components/plum/Logo";
import {safeViewerRedirect} from "@/lib/plum/auth-redirect";

export const Route=createFileRoute("/join")({
  validateSearch:(s:Record<string,unknown>):{redirect?:string|undefined;ref?:string|undefined}=>({redirect:typeof s["redirect"]==="string"?s["redirect"].slice(0,500):undefined,ref:typeof s["ref"]==="string"?s["ref"].slice(0,80):undefined}),
  head:()=>({meta:[{title:"Sign in — PLUM TV"},{name:"description",content:"Create your PLUM TV account or sign in with your mobile number and six-digit PIN."}]}),
  component:JoinPage,
});
function JoinPage(){
  const navigate=useNavigate();
  const {redirect}=Route.useSearch();
  return <main className="min-h-screen bg-background px-4 py-10">
    <div className="mx-auto w-full max-w-md">
      <div className="mb-8 flex items-center justify-between"><Logo/><Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4"/>Home</Link></div>
      <section className="rounded-3xl border border-border bg-card p-6 shadow-2xl md:p-8">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-primary">PLUM TV account</p>
        <h1 className="mt-2 font-display text-3xl font-black">Phone number + PIN</h1>
        <p className="mt-2 text-sm text-muted-foreground">Create an account or sign in using your mobile number and six-digit PIN.</p>
        <ViewerPhoneAccess onSuccess={()=>void navigate({href:safeViewerRedirect(redirect),replace:true})}/>
        <div className="mt-5 flex items-center justify-center gap-2 border-t border-border/60 pt-5 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4"/>Your PIN is securely hashed.</div>
      </section>
    </div>
  </main>;
}
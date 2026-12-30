import {useState} from "react";
import {toast} from "sonner";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {adminPinAccess,recoverAdminPin} from "@/lib/plum/auth.functions";
const ADMIN_EMAIL="sibandanondumiso10@gmail.com",QUESTION="What was the name of your first school?";
export function AdminPinAccess({onSuccess}:{onSuccess?:()=>void}){
 const [mode,setMode]=useState<"login"|"setup"|"recover">("login"),[email,setEmail]=useState(ADMIN_EMAIL),[pin,setPin]=useState(""),[answer,setAnswer]=useState(""),[setupCode,setSetupCode]=useState(""),[busy,setBusy]=useState(false);
 const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);try{if(mode==="recover"){await recoverAdminPin({data:{email,recoveryAnswer:answer,newPin:pin}});toast.success("Administrator PIN reset.");}else{await adminPinAccess({data:{mode,email,pin,...(mode==="setup"?{recoveryAnswer:answer,setupCode}:{})}});toast.success(mode==="setup"?"Administrator account created.":"Administrator signed in.");}window.dispatchEvent(new Event("plum-auth-changed"));onSuccess?.();}catch(err){toast.error(err instanceof Error?err.message:"Administrator sign-in failed.");}finally{setBusy(false)}};
 return <form onSubmit={submit} className="mt-4 space-y-3 rounded-xl border border-border bg-card p-4">
 <div className="space-y-1"><Label htmlFor="admin-email">Administrator email</Label><Input id="admin-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required/></div>
 <div className="space-y-1"><Label htmlFor="admin-pin">{mode==="recover"?"New 6-digit PIN":"6-digit PIN"}</Label><Input id="admin-pin" type="password" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,"").slice(0,6))} autoComplete="off" required/></div>
 {mode==="setup"&&<div className="space-y-1"><Label htmlFor="admin-setup-code">Private first-time setup code</Label><Input id="admin-setup-code" type="password" value={setupCode} onChange={e=>setSetupCode(e.target.value)} autoComplete="off" required/></div>}
 {(mode==="setup"||mode==="recover")&&<div className="space-y-1"><Label htmlFor="admin-recovery">{QUESTION}</Label><Input id="admin-recovery" value={answer} onChange={e=>setAnswer(e.target.value)} autoComplete="off" required/></div>}
 <Button className="w-full" type="submit" disabled={busy||pin.length!==6||(mode!=="login"&&answer.trim().length<2)||(mode==="setup"&&setupCode.length<24)}>{busy?"Please wait…":mode==="setup"?"Set up administrator":mode==="recover"?"Reset PIN":"Admin sign in"}</Button>
 <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs"><button type="button" className="text-primary underline" onClick={()=>{setMode(mode==="setup"?"login":"setup");setPin("");setAnswer("");}}>{mode==="setup"?"I already have an admin account":"First-time admin setup"}</button><button type="button" className="text-primary underline" onClick={()=>{setMode(mode==="recover"?"login":"recover");setPin("");setAnswer("");}}>{mode==="recover"?"Back to sign in":"Forgot PIN?"}</button></div>
 <p className="text-xs text-muted-foreground">The PIN and recovery answer are stored as one-way hashes. Five failed attempts temporarily lock access.</p></form>;
}
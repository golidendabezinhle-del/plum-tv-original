import {useState} from "react";
import {toast} from "sonner";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {signInViewer} from "@/lib/plum/viewer-auth.functions";

export function ViewerPhoneAccess({onSuccess}:{onSuccess?:()=>void}){
  const [phone,setPhone]=useState("");
  const [pin,setPin]=useState("");
  const [signup,setSignup]=useState(false);
  const [busy,setBusy]=useState(false);
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();setBusy(true);
    try{
      await signInViewer({data:{phone,pin,signup}});
      window.dispatchEvent(new Event("plum-auth-changed"));
      toast.success(signup?"Your PLUM TV account is ready.":"You are signed in.");
      onSuccess?.();
    }catch(error){toast.error(error instanceof Error?error.message:"Phone sign-in failed.");}
    finally{setBusy(false);}
  };
  return <form onSubmit={submit} className="mt-4 space-y-3 rounded-xl border border-border bg-card p-4">
    <div className="space-y-1">
      <Label htmlFor="viewer-phone">Mobile number</Label>
      <Input id="viewer-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="068 317 7578" value={phone} onChange={e=>setPhone(e.target.value)} required/>
    </div>
    <div className="space-y-1">
      <Label htmlFor="viewer-pin">6-digit PIN</Label>
      <Input id="viewer-pin" type="password" inputMode="numeric" autoComplete={signup?"new-password":"current-password"} pattern="[0-9]{6}" maxLength={6} minLength={6} placeholder="Enter your 6-digit PIN" value={pin} onChange={e=>setPin(e.target.value.replace(/\\D/g,"").slice(0,6))} required/>
    </div>
    <Button type="submit" className="w-full" disabled={busy||pin.length!==6}>{busy?"Please wait…":signup?"Create account":"Sign in"}</Button>
    <button type="button" className="w-full text-xs text-primary underline" onClick={()=>setSignup(v=>!v)}>{signup?"I already have an account":"Create a new account"}</button>
    <p className="text-xs text-muted-foreground">Your PIN is stored securely as a one-way hash. Five incorrect attempts temporarily lock sign-in. Phone ownership is not verified by SMS in this version.</p>
  </form>;
}

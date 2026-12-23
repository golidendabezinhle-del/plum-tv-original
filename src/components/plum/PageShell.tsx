import * as React from "react";
import {Link,useNavigate} from "@tanstack/react-router";
import {useEffect,useState} from "react";
import {Logo} from "@/components/plum/Logo";
import {currentPlumSession,logoutPlum} from "@/lib/plum/auth.functions";
import {getViewerSession,signOutViewer} from "@/lib/plum/viewer-auth.functions";

type PageSession={is_admin:boolean;phone?:string|null};

export function PageShell({children,padTop=true}:{children:React.ReactNode;padTop?:boolean}){
  const [session,setSession]=useState<PageSession|null>(null);
  const navigate=useNavigate();

  useEffect(()=>{
    let active=true;
    const refresh=()=>{
      void Promise.all([currentPlumSession(),getViewerSession()])
        .then(([admin,viewer])=>{
          if(!active)return;
          if(admin?.is_admin===true)setSession({is_admin:true});
          else if(viewer?.phone)setSession({is_admin:false,phone:viewer.phone});
          else setSession(null);
        })
        .catch(()=>{if(active)setSession(null)});
    };
    refresh();
    window.addEventListener("plum-auth-changed",refresh);
    return()=>{
      active=false;
      window.removeEventListener("plum-auth-changed",refresh);
    };
  },[]);

  const signOut=async()=>{
    if(session?.is_admin)await logoutPlum();
    else await signOutViewer();
    setSession(null);
    window.dispatchEvent(new Event("plum-auth-changed"));
    await navigate({to:"/"});
  };

  return <div className="min-h-screen bg-background text-foreground">
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1800px] items-center justify-between gap-4 px-4 py-3 md:px-8">
        <Logo/>
        <nav className="flex items-center gap-3 overflow-x-auto text-sm">
          <Link to="/">Home</Link>
          <Link to="/explore">Explore</Link>
          <Link to="/live">Live TV</Link>
          <Link to="/my-list">My List</Link>
          <Link to="/downloads">Downloads</Link>
          <Link to={session?.is_admin===true ? "/admin" : "/auth"} className="whitespace-nowrap font-semibold text-primary">Admin</Link>
          {session?.is_admin===true&&<Link to="/admin/support">Support inbox</Link>}
          {session
            ? <button type="button" onClick={()=>void signOut()} className="whitespace-nowrap text-muted-foreground">Sign out</button>
            : <Link to="/join" search={{ref:undefined}}>Sign in</Link>}
        </nav>
      </div>
    </header>
    <main className={padTop?"pb-16 pt-2":"pb-16"}>{children}</main>
  </div>;
}

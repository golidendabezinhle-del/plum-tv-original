import { Link, useNavigate, useLocation } from "@tanstack/react-router";
import { Bookmark, Compass, Crown, Download, Menu, Radio, Search, Settings, ShieldCheck, UserRound, Wifi, WifiOff, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Logo } from "./Logo";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { SubscriptionCard } from "./SubscriptionCard";
import { Dialog, DialogContent, DialogTrigger, DialogTitle } from "@/components/ui/dialog";

const NAV = [
  { to: "/", label: "Home" },
  { to: "/browse/$category", params: { category: "movies" }, label: "Movies" },
  { to: "/browse/$category", params: { category: "series" }, label: "Series" },
  { to: "/browse/$category", params: { category: "african" }, label: "African" },
  { to: "/browse/$category", params: { category: "drama" }, label: "Drama" },
  { to: "/browse/$category", params: { category: "sports" }, label: "Sports" },
  { to: "/browse/$category", params: { category: "shorts" }, label: "Shorts" },
] as const;

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [vipOpen, setVipOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const offlineMode = pathname === "/downloads" || pathname.startsWith("/offline/");

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 20);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  useEffect(() => {
    let mounted = true;
    const checkRole = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        if (mounted) setIsAdmin(false);
        return;
      }
      const { data } = await supabase.rpc("has_role", {
        _user_id: user.id,
        _role: "admin",
      });
      if (mounted) setIsAdmin(!!data);
    };

    void checkRole();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      window.setTimeout(() => { void checkRole(); }, 0);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const closeMenu = () => setOpen(false);
  const iconButton =
    "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-white transition hover:border-purple-300/50 hover:bg-purple-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400";

  const linkCls =
    "rounded-md px-3 py-2 font-serif text-sm font-medium tracking-wide text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground data-[status=active]:text-foreground";

  return (
    <header
      className={cn(
        "plum-classic-header fixed inset-x-0 top-0 z-40 w-full transition-all duration-200",
        scrolled
          ? "border-b border-purple-500/30 bg-[#09050f]/95 px-3 py-2 shadow-[0_8px_35px_rgba(91,33,182,0.22)] backdrop-blur-xl sm:px-5 md:px-8"
          : "border-b border-purple-400/25 bg-gradient-to-r from-[#180726]/95 via-[#100817]/95 to-[#09050f]/95 px-3 py-2.5 shadow-[0_8px_35px_rgba(91,33,182,0.16)] backdrop-blur-xl sm:px-5 md:px-8",
      )}
    >
      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <Logo className="min-w-0" />
          {isAdmin && (
            <Link
              to="/admin"
              aria-label="Open admin dashboard"
              title="Admin dashboard"
              className="hidden h-9 items-center gap-1.5 rounded-lg border border-purple-300/25 bg-purple-500/15 px-2.5 text-xs font-bold text-purple-100 hover:bg-purple-500/25 md:inline-flex"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Admin</span>
            </Link>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link
            to="/explore"
            aria-label="Explore all PLUM TV sections"
            title="Explore PLUM TV"
            className="hidden h-10 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 text-xs font-bold text-white transition hover:bg-white/20 md:inline-flex sm:px-4 sm:text-sm"
          >
            <Compass className="h-4 w-4" /> <span className="hidden sm:inline">EXPLORE</span>
          </Link>

          <Dialog open={vipOpen} onOpenChange={setVipOpen}>
            <DialogTrigger asChild>
              <button
                type="button"
                aria-label="PLUM TV VIP Pass"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-purple-400/50 bg-gradient-to-r from-purple-600/40 via-purple-500/30 to-purple-600/40 px-3 text-xs font-bold text-purple-100 shadow-[0_0_15px_rgba(168,85,247,0.25)] transition hover:brightness-110 sm:px-4 sm:text-sm"
              >
                <Crown className="h-4 w-4 text-purple-300" />
                <span className="hidden sm:inline">VIP</span>
              </button>
            </DialogTrigger>
            <DialogContent className="border-0 bg-transparent p-0 max-w-lg">
              <DialogTitle className="sr-only">PLUM TV VIP Pass</DialogTitle>
              <SubscriptionCard />
            </DialogContent>
          </Dialog>

          <Link
            to="/live"
            aria-label="Watch Live TV"
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-red-400/50 bg-gradient-to-b from-red-500 to-red-700 px-3 text-xs font-extrabold tracking-wide text-white shadow-[0_0_18px_rgba(239,68,68,0.28)] transition hover:brightness-110 sm:px-4 sm:text-sm"
          >
            <span className="h-2 w-2 animate-pulse rounded-full bg-white shadow-[0_0_8px_white]" />
            LIVE
          </Link>
          <Link to="/search" search={{ q: "" }} aria-label="Search PLUM TV" title="Search" className={iconButton}>
            <Search className="h-5 w-5" />
          </Link>
          {isAdmin ? (
            <Link to="/admin" aria-label="Open admin dashboard" title="Admin dashboard" className={cn(iconButton, "md:hidden border-purple-400/40 text-purple-100")}>
              <ShieldCheck className="h-5 w-5" />
            </Link>
          ) : (
            <Link to="/join" search={{ ref: undefined }} aria-label="Profile and sign in" title="Profile" className={cn(iconButton, "border-purple-400/40 text-purple-100")}>
              <UserRound className="h-5 w-5" />
            </Link>
          )}
          <button
            type="button"
            className={iconButton}
            aria-label={open ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="mx-auto mt-3 max-w-7xl border-t border-purple-400/20 pb-2 pt-3" aria-label="Main navigation">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={!offlineMode}
              onClick={() => { navigate({ to: "/" }); closeMenu(); }}
              className={cn("inline-flex h-8 items-center gap-1 rounded-md px-3 text-xs font-bold", !offlineMode ? "bg-purple-600 text-white" : "bg-white/5 text-white/65")}
              title="Browse PLUM TV online"
            >
              <Wifi className="h-3.5 w-3.5" /> Online
            </button>
            <button
              type="button"
              aria-pressed={offlineMode}
              onClick={() => { navigate({ to: "/downloads" }); closeMenu(); }}
              className={cn("inline-flex h-8 items-center gap-1 rounded-md px-3 text-xs font-bold", offlineMode ? "bg-purple-600 text-white" : "bg-white/5 text-white/65")}
              title="Open videos saved on this device"
            >
              <WifiOff className="h-3.5 w-3.5" /> Offline
            </button>
            {isAdmin ? (
              <Link to="/admin" onClick={closeMenu} className={cn(linkCls, "inline-flex items-center gap-2")}>
                <ShieldCheck className="h-4 w-4" /> Admin dashboard
              </Link>
            ) : (
              <Link to="/auth" search={{ redirect: "/admin" }} onClick={closeMenu} className={cn(linkCls, "inline-flex items-center gap-2")}>
                <ShieldCheck className="h-4 w-4" /> Administrator sign in
              </Link>
            )}
          </div>
          <div className="mb-2">
            <Link to="/explore" onClick={closeMenu} className="flex items-center gap-2 rounded-lg border border-foreground/20 bg-secondary/60 px-3 py-3 text-sm font-bold text-foreground">
              <Compass className="h-4 w-4" /> Explore everything in PLUM TV <span className="ml-auto">→</span>
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-4">
            {NAV.map((item) => (
              <Link key={item.label} {...item} onClick={closeMenu} className={linkCls} activeOptions={{ exact: item.to === "/" }}>
                {item.label}
              </Link>
            ))}
            <Link to="/assistance" onClick={closeMenu} className={cn(linkCls, "inline-flex items-center gap-2")}>
              Private Assistance
            </Link>
            <Link to="/live" onClick={closeMenu} className={cn(linkCls, "inline-flex items-center gap-2")}>
              <Radio className="h-4 w-4 text-red-400" /> Live TV
            </Link>
            <Link to="/search" search={{ q: "" }} onClick={closeMenu} className={cn(linkCls, "inline-flex items-center gap-2")}>
              <Search className="h-4 w-4" /> Search
            </Link>
            <Link to="/join" search={{ ref: undefined }} onClick={closeMenu} className={linkCls}>Join / Sign in</Link>
            <Link to="/my-list" onClick={closeMenu} className={cn(linkCls, "inline-flex items-center gap-2")}>
              <Bookmark className="h-4 w-4" /> My List
            </Link>
            <Link to="/settings" onClick={closeMenu} className={cn(linkCls, "inline-flex items-center gap-2")}>
              <Settings className="h-4 w-4" /> Settings
            </Link>
            <Link to="/downloads" onClick={closeMenu} className={cn(linkCls, "inline-flex items-center gap-2")}>
              <Download className="h-4 w-4" /> My Downloads
            </Link>
            <a href="/downloads/plum-tv.apk" download="plum-tv.apk" onClick={closeMenu} className={cn(linkCls, "inline-flex items-center gap-2")}>
              <Download className="h-4 w-4" /> Android APK
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return null;
          }
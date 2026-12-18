import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export function PlumMark({ className }: { className?: string | undefined }) {
  return (
    <div className={cn("inline-flex h-8 items-center justify-center rounded-lg border border-white/20 bg-gradient-to-b from-zinc-800 to-black px-2 font-black tracking-wider text-white shadow-sm", className)}>
      <span className="text-xs font-black tracking-widest text-zinc-100">PLUM</span>
    </div>
  );
}

export function Logo({ className }: { className?: string | undefined }) {
  return (
    <Link to="/" aria-label="PLUM TV home" className={cn("group inline-flex shrink-0 items-center gap-1.5 transition-opacity hover:opacity-90", className)}>
      <div className="flex items-center gap-1">
        <span className="bg-gradient-to-b from-white via-zinc-200 to-zinc-400 bg-clip-text text-xl font-extrabold tracking-wider text-transparent sm:text-2xl">PLUM</span>
        <span className="rounded border border-zinc-600/80 bg-gradient-to-b from-zinc-800 to-black px-1.5 py-0.5 text-[11px] font-black tracking-wider text-white shadow-inner">TV</span>
      </div>
    </Link>
  );
}
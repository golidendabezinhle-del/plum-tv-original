import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export function PlumMark({ className }: { className?: string | undefined }) {
  return (
    <div className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/30 bg-gradient-to-br from-[#f4f5f6] via-[#aeb4bd] to-[#555d68] text-base font-black tracking-tight text-[#090a0c] shadow-[0_0_22px_#c4c9d033]", className)}>
      P+
    </div>
  );
}

export function Logo({ className }: { className?: string | undefined }) {
  return (
    <Link to="/" aria-label="PLUM TV home" className={cn("group inline-flex shrink-0 items-center gap-2 transition-opacity hover:opacity-90", className)}>
      <PlumMark />
      <span className="bg-gradient-to-b from-white via-zinc-200 to-zinc-400 bg-clip-text text-lg font-extrabold tracking-tight text-transparent sm:text-xl">PLUM TV</span>
    </Link>
  );
}
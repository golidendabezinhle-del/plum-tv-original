import { Link } from "@tanstack/react-router";
import { Info, Play, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { Title } from "@/lib/plum/types";
import { CATEGORY_LABEL, type Category } from "@/lib/plum/types";
import { Button } from "@/components/ui/button";

export function Hero({ items }: { items: Title[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (items.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % items.length), 8000);
    return () => clearInterval(t);
  }, [items.length]);
  const item = items[i];
  if (!item) return null;
  const bg = item.backdrop_url ?? item.poster_url;

  return (
    <section className="plum-hero relative h-[68svh] min-h-[440px] max-h-[720px] w-full overflow-hidden md:h-[72svh] md:min-h-[540px]" aria-label="Featured">
      {items.filter((_, idx) => idx === i || idx === (i + 1) % items.length).map((t) => {
        const idx = items.indexOf(t);
        const src = t.backdrop_url ?? t.poster_url;
        return src ? (
          <img
            key={t.id}
            src={src}
            alt=""
            aria-hidden="true"
            fetchPriority={idx === i ? "high" : "low"}
            decoding="async"
            loading={idx === i ? "eager" : "lazy"}
            className={cn(
              "absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-[1200ms]",
              idx === i ? "scale-100 opacity-100" : "scale-105 opacity-0",
            )}
          />
        ) : null;
      })}
      {!bg && <div className="absolute inset-0 bg-gradient-to-br from-[#28103d] via-[#100817] to-background" />}
      <div className="absolute inset-0 bg-gradient-to-r from-black via-black/75 to-black/10" />
      <div className="absolute inset-0 bg-gradient-to-t from-background via-black/25 to-black/10" />
      <div className="pointer-events-none absolute -left-24 top-1/4 h-80 w-80 rounded-full bg-purple-700/20 blur-[110px]" />
      <div className="relative mx-auto flex h-full max-w-[1800px] flex-col justify-end px-5 pb-8 pt-28 md:px-10 md:pb-14 lg:pb-16">
        <div key={item.id} className="max-w-2xl animate-in fade-in slide-in-from-bottom-4 duration-700">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-purple-300/25 bg-purple-950/45 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.24em] text-purple-200 shadow-[0_0_28px_rgba(168,85,247,0.16)] backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5" />
            Plum TV spotlight
          </div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.28em] text-white/65">
            Featured {CATEGORY_LABEL[item.category as Category] ?? ""}
          </p>
          <h1 className="max-w-2xl break-words font-display text-4xl font-semibold leading-[1.04] tracking-tight text-white sm:text-5xl md:text-6xl lg:text-7xl">{item.title}</h1>
          <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-white/75 md:text-sm">
            {[item.release_year, ...item.genres.slice(0, 3)].filter(Boolean).map((value, index) => (
              <span key={String(value)} className="inline-flex items-center gap-2">
                {index > 0 && <span aria-hidden="true" className="h-1 w-1 rounded-full bg-purple-300/80" />}
                {value}
              </span>
            ))}
          </p>
          {item.description && (
            <p className="mt-4 line-clamp-3 max-w-xl text-sm leading-6 text-white/75 md:text-base">{item.description}</p>
          )}
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild size="lg" className="rounded-full bg-primary px-7 font-bold text-primary-foreground shadow-[0_8px_30px_rgba(147,51,234,0.3)] transition-transform hover:-translate-y-0.5 hover:bg-primary/90">
              <Link to="/watch/$id" params={{ id: item.id }} search={{ ep: undefined }}>
                <Play className="h-5 w-5 fill-current" /> Watch now
              </Link>
            </Button>
            <Button asChild variant="secondary" size="lg" className="rounded-full border border-white/15 bg-white/10 px-6 font-semibold text-white backdrop-blur-md hover:bg-white/20">
              <Link to="/title/$id" params={{ id: item.id }}>
                <Info className="h-5 w-5" /> More info
              </Link>
            </Button>
          </div>
        </div>
        {items.length > 1 && (
          <div className="mt-7 flex items-center gap-2" aria-label="Choose featured title">
            {items.map((t, idx) => (
              <Button
                variant="ghost"
                key={t.id}
                aria-label={`Show ${t.title}`}
                aria-pressed={idx === i}
                onClick={() => setI(idx)}
                className="h-7 min-w-0 px-0 hover:bg-transparent"
              >
                <span className={cn("h-1 rounded-full transition-all duration-300", idx === i ? "w-9 bg-primary" : "w-4 bg-white/35 hover:bg-white/70")} />
              </Button>
            ))}
          </div>
        )}
      </div>
      <div className="pointer-events-none absolute bottom-0 right-0 hidden h-1/2 w-1/3 bg-gradient-to-tl from-purple-950/20 to-transparent lg:block" />
    </section>
  );
}
import { useEffect, useState } from "react";

export function PlumSplashScreen() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 2300);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div className="plum-splash fixed inset-0 z-[100] flex min-h-[100svh] flex-col items-center justify-center overflow-hidden bg-[#08090b] px-5 text-center" role="status" aria-label="Loading PLUM TV">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,_#aeb5c018_0%,_transparent_58%)]" />
      <div className="relative mb-8 grid h-36 w-36 place-items-center">
        <div className="plum-splash-orbit absolute inset-0 rounded-full border border-white/25 border-t-white/90 shadow-[0_0_35px_#c4c9d033]" />
        <div className="plum-splash-orbit-reverse absolute inset-3 rounded-full border border-dashed border-white/20" />
        <div className="plum-splash-mark grid h-24 w-24 place-items-center rounded-[1.8rem] border border-white/35 bg-gradient-to-br from-[#f4f5f6] via-[#aeb4bd] to-[#555d68] text-5xl font-black text-[#090a0c] shadow-[0_0_55px_#c4c9d055]">P+</div>
      </div>
      <div className="relative plum-splash-copy">
        <div className="font-display text-4xl font-extrabold tracking-[-.06em] text-white sm:text-5xl">PLUM TV</div>
        <p className="mt-3 text-[10px] font-semibold tracking-[.32em] text-[#b9bec6]">MOVIES <span className="px-1 text-white/50">•</span> SERIES <span className="px-1 text-white/50">•</span> LIVE TV</p>
      </div>
      <div className="relative mt-10 w-36 overflow-hidden rounded-full bg-white/15">
        <div className="plum-splash-progress h-1 w-1/2 rounded-full bg-gradient-to-r from-[#858c96] via-[#f4f5f6] to-[#9da4ad] shadow-[0_0_14px_#e7e9ec]" />
      </div>
      <p className="relative mt-5 text-[10px] font-medium tracking-[.2em] text-white/45">BROUGHT TO YOU BY SIYA STUDIOS</p>
    </div>
  );
}

import { useRouter } from "@tanstack/react-router";
import { useCallback } from "react";

/** Back button / Android back: return to the previous screen, or a sensible fallback. */
export function useBack(fallback: () => void) {
  const router = useRouter();
  return useCallback(() => {
    const idx = (window.history.state as { __TSR_index?: number | undefined; idx?: number | undefined } | null)?.__TSR_index ?? 0;
    if (idx > 0) router.history.back();
    else fallback();
  }, [router, fallback]);
}
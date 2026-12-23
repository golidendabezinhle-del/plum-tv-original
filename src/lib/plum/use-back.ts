import { useCallback, useEffect } from "react";

export function useBack(onBack: (() => void | Promise<void>) | string = "/"): () => void {
  const handler = useCallback(() => {
    if (typeof onBack === "string") {
      if (typeof window !== "undefined") window.location.assign(onBack);
    } else {
      void onBack();
    }
  }, [onBack]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.addEventListener("popstate", handler);
    return () => window.removeEventListener("popstate", handler);
  }, [handler]);

  return handler;
}

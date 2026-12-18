import { supabase } from "@/integrations/supabase/client";

function storedUuid(storage: Storage, key: string): string {
  try {
    const existing = storage.getItem(key);
    if (existing) return existing;
    const created = crypto.randomUUID();
    storage.setItem(key, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

/** Records confirmed playback, refreshing presence while the player remains open. */
export function beginPlaybackTracking(mediaType: "title" | "live", mediaId: string): () => void {
  const visitorId = storedUuid(window.localStorage, "plumtv.analytics.visitor");
  const sessionId = crypto.randomUUID();
  let stopped = false;
  const record = (active: boolean) => {
    void supabase.rpc("record_playback_presence", {
      _visitor_id: visitorId,
      _session_id: sessionId,
      _media_type: mediaType,
      _media_id: mediaId,
      _is_active: active,
    }).then(({ error }) => {
      if (error) console.warn("PLUM TV playback presence unavailable:", error.message);
    });
  };
  record(true);
  const heartbeat = window.setInterval(() => {
    if (!stopped) record(true);
  }, 30_000);
  return () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(heartbeat);
    record(false);
  };
}
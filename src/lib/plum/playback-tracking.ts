/**
 * Playback tracking is intentionally paused while PLUM TV moves from the
 * retired Supabase analytics RPC to the Cloudzet analytics endpoint.
 * Keep this function as a no-op so playback never depends on analytics.
 */
export function beginPlaybackTracking(_mediaType: "title" | "live", _mediaId: string): () => void {
  return () => undefined;
}

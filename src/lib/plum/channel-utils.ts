/**
 * Reject database channel slugs accidentally generated from RTMP/HLS URLs.
 * Viewer-facing channel slugs are stable identifiers, never ingest addresses.
 */
export function isValidChannelSlug(value: string | null | undefined): boolean {
  const slug = String(value ?? "").trim().toLowerCase();
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return false;
  return !/^(?:https?|rtmp)/.test(slug);
}
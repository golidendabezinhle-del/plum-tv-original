/** OAuth destinations are local paths only, never external URLs. */
export function safeSignInPath(path?: string, fallback = "/admin"): string {
  if (!path || !path.startsWith("/") || path.startsWith("//") || /[\\\s\u0000-\u001f]/.test(path)) return fallback;
  return path;
}
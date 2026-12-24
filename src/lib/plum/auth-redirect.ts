/** Only allow local application paths after authentication. */
export function safeSignInPath(value?: string): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\r\n]/.test(value)) return "/admin";
  try {
    const parsed = new URL(value, "https://plum.invalid");
    if (parsed.origin !== "https://plum.invalid") return "/admin";
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return "/admin";
  }
}

/** Only allow a local viewer destination after sign-in. */
export function safeViewerRedirect(value?: string): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\r\n]/.test(value)) return "/";
  try {
    const parsed = new URL(value, "https://plum.invalid");
    if (parsed.origin !== "https://plum.invalid") return "/";
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return "/";
  }
}

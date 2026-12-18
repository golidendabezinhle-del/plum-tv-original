export const MAX_BULK_LINKS = 50;

export type BulkMediaCategory = "movie" | "series" | "drama";
export type BulkLinkMetadata = {
  name?: string;
  title?: string;
  type?: string;
  releaseInfo?: string;
  year?: number;
  description?: string;
  poster?: string;
  background?: string;
  genres?: string[];
};
export type BulkLinkDraft = {
  key: string;
  pageUrl: string;
  title: string;
  year: string;
  description: string;
  genres: string;
  poster: string;
  backdrop: string;
  category: BulkMediaCategory;
  lookup: "searching" | "found" | "unmatched" | "error";
  message?: string;
};

export function parseBulkLinks(raw: string): string[] {
  const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) throw new Error("Paste at least one movie, series, IMDb or video link.");
  if (lines.length > MAX_BULK_LINKS) throw new Error(`Add up to ${MAX_BULK_LINKS} links at a time.`);
  const links = lines.map((line) => {
    let url: URL;
    try { url = new URL(line); } catch { throw new Error(`This is not a valid link: ${line.slice(0, 100)}`); }
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) {
      throw new Error("Every entry must be a public HTTP or HTTPS link without sign-in details.");
    }
    if (url.href.length > 8000) throw new Error("One of the links is too long (maximum 8 KB).");
    return url.href;
  });
  return [...new Set(links)];
}

export function titleFromLink(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    if (/\/title\/tt\d+/i.test(url.pathname)) return "";
    return decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() || "")
      .replace(/\.(mp4|mkv|webm|m3u8|mov|avi|m4v)$/i, "")
      .replace(/[._+\-]+/g, " ")
      .replace(/\b(19|20|21)\d{2}\b/g, " ")
      .replace(/\b(480p|720p|1080p|2160p|4k|8k|bluray|web[- ]?dl|webrip|x264|x265|h264|h265)\b/gi, " ")
      .replace(/\s+/g, " ").trim();
  } catch { return ""; }
}

export function draftFromMetadata(pageUrl: string, meta: BulkLinkMetadata | null): BulkLinkDraft {
  const year = Number(String(meta?.releaseInfo || meta?.year || "").match(/\b(18|19|20|21)\d{2}\b/)?.[0] || 0);
  const fallbackTitle = titleFromLink(pageUrl);
  return {
    key: crypto.randomUUID(),
    pageUrl,
    title: meta?.name || meta?.title || fallbackTitle,
    year: year ? String(year) : "",
    description: meta?.description || "",
    genres: meta?.genres?.join(", ") || "",
    poster: meta?.poster || "",
    backdrop: meta?.background || "",
    category: meta?.type === "series" ? "series" : "movie",
    lookup: meta ? "found" : "unmatched",
    ...(!meta ? { message: fallbackTitle ? "No confident match. Check the title clue and add missing details." : "No confident match. Enter the title and details manually." } : {}),
  };
}
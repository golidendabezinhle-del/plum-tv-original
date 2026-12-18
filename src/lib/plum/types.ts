import type { Tables } from "@/integrations/supabase/types";

export type Title = Tables<"titles">;
export type Episode = Tables<"episodes">;
export type Channel = Tables<"channels">;
export type ChannelItem = Tables<"channel_items">;

export const CATEGORIES = ["movie", "series", "drama", "sports", "shorts"] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  movie: "Movie",
  series: "Series",
  drama: "Drama",
  sports: "Sports",
  shorts: "Short",
};

/** Browse pages: URL segment → heading and filter. */
export const BROWSE = {
  movies: { label: "Movies", category: "movie" as Category | null, african: false },
  series: { label: "Series", category: "series" as Category | null, african: false },
  african: { label: "African Movies", category: null as Category | null, african: true },
  drama: { label: "Drama", category: "drama" as Category | null, african: false },
  sports: { label: "Sports", category: "sports" as Category | null, african: false },
  shorts: { label: "Shorts", category: "shorts" as Category | null, african: false },
} as const;
export type BrowseKey = keyof typeof BROWSE;
export const BROWSE_KEYS = Object.keys(BROWSE) as BrowseKey[];

export function isBrowseKey(v: string): v is BrowseKey {
  return v in BROWSE;
}
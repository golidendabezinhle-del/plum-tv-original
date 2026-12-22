export type MetadataOverride = {
  title?: string;
  poster_url?: string;
  forcePoster?: boolean;
};

export const METADATA_OVERRIDES: Record<string, MetadataOverride> = {
  "833bb771-be6f-40ea-9678-24b467147fa2": {
    title: "Karate Kid: Legends",
    poster_url: "https://www.impawards.com/2025/posters/karate_kid_legends_ver2_xlg.jpg",
    forcePoster: true,
  },
};

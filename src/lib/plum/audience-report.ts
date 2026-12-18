export type TopTitle = { id: string; title: string; category: string; views: number };
export type AudienceReport = {
  visitors: number; activeVisitors: number; pageViews: number; signups: number;
  signins: number; watchingNow: number | null; liveViewers: number | null; browsingPlayers: number; plays: number; publishedChannels: number;
  topMovies: TopTitle[];
};

/** Missing report fields are unavailable, not zero visitors. */
export function parseAudienceReport(raw: unknown): AudienceReport {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Audience counts could not be loaded.");
  const values = raw as Record<string, unknown>;
  const count = (key: string, row = values): number => {
    const value = row[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) throw new Error("Audience counts could not be loaded.");
    return value;
  };
  const top = values["topMovies"];
  if (!Array.isArray(top)) throw new Error("Audience counts could not be loaded.");
  const topMovies = top.map((item): TopTitle => {
    if (!item || typeof item !== "object") throw new Error("Audience counts could not be loaded.");
    const row = item as Record<string, unknown>;
    const id = row["id"], title = row["title"], category = row["category"];
    if (typeof id !== "string" || typeof title !== "string" || typeof category !== "string") throw new Error("Audience counts could not be loaded.");
    return { id, title, category, views: count("views", row) };
  });
  const hasPlaybackPresence = typeof values["liveViewers"] === "number" && typeof values["browsingPlayers"] === "number";
  return {
    visitors: count("visitors"), activeVisitors: count("activeVisitors"), pageViews: count("pageViews"),
    signups: count("signups"), signins: count("signins"),
    watchingNow: hasPlaybackPresence ? count("watchingNow") : null,
    liveViewers: hasPlaybackPresence ? count("liveViewers") : null,
    browsingPlayers: hasPlaybackPresence ? count("browsingPlayers") : count("watchingNow"),
    plays: count("plays"), publishedChannels: count("publishedChannels"), topMovies,
  };
}
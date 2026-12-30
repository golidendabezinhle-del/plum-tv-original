// Continue Watching is stored on the device only (no viewer accounts).
import { savePlumWatchProgress } from "@/lib/plum/watch-history.functions";

const KEY = "plumtv.progress.v1";
const lastSync = new Map<string, number>();

export type ProgressEntry = {
  titleId: string;
  episodeId?: string | undefined;
  position: number;
  duration: number;
  updatedAt: number;
  name: string;
  image?: string | null | undefined;
};

function readAll(): Record<string, ProgressEntry> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Record<string, ProgressEntry>;
  } catch {
    return {};
  }
}

function writeAll(all: Record<string, ProgressEntry>) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage full or blocked */
  }
}

/** Finished = within the last 5% (or 30s). Finished items leave Continue Watching. */
export function isFinished(position: number, duration: number) {
  if (!duration || !isFinite(duration)) return false;
  return position >= duration - Math.max(30, duration * 0.05);
}

export function saveProgress(entry: Omit<ProgressEntry, "updatedAt">) {
  const all = readAll();
  if (isFinished(entry.position, entry.duration)) {
    delete all[entry.titleId];
  } else if (entry.position > 5) {
    all[entry.titleId] = { ...entry, updatedAt: Date.now() };
  }
  writeAll(all);
  if (typeof window !== "undefined" && /^[0-9a-f-]{36}$/i.test(entry.titleId)) {
    const last = lastSync.get(entry.titleId) ?? 0;
    if (Date.now() - last > 15000) {
      lastSync.set(entry.titleId, Date.now());
      void savePlumWatchProgress({ data: { titleId: entry.titleId, episodeId: entry.episodeId && /^[0-9a-f-]{36}$/i.test(entry.episodeId) ? entry.episodeId : null, position: Math.floor(entry.position), duration: Math.floor(entry.duration) } }).catch(() => {});
    }
  }
}

export function getProgress(titleId: string, episodeId?: string | undefined): number {
  const e = readAll()[titleId];
  if (!e) return 0;
  if (episodeId && e.episodeId !== episodeId) return 0;
  return e.position;
}

export function getProgressEntry(titleId: string): ProgressEntry | undefined {
  return readAll()[titleId];
}

export function listProgress(): ProgressEntry[] {
  return Object.values(readAll()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function removeProgress(titleId: string) {
  const all = readAll();
  delete all[titleId];
  writeAll(all);
}
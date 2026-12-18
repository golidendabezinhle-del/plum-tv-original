// Linear TV schedule: every viewer of a channel sees the same programme at the
// same second, worked out from the wall clock. Pure so it can be unit-tested.

/** Used for videos whose length the administrator hasn't set yet. */
export const DEFAULT_SLOT_SECONDS = 60 * 60;

export type ScheduleItem = { duration_seconds?: number | null | undefined };

export type OnAir = {
  /** Index of the programme on air now. */
  index: number;
  /** Seconds into that programme. */
  offset: number;
  /** Wall-clock ms when this programme started / ends. */
  startsAt: number;
  endsAt: number;
};

export function slotLength(item: ScheduleItem): number {
  const d = item.duration_seconds;
  return d && d > 0 ? d : DEFAULT_SLOT_SECONDS;
}

/** What is on air at `nowMs` for a playlist that has looped since `anchorMs`. */
export function onAirAt(items: ScheduleItem[], anchorMs: number, nowMs: number): OnAir | null {
  if (!items.length) return null;
  const lengths = items.map(slotLength);
  const loop = lengths.reduce((a, b) => a + b, 0) * 1000;
  const elapsed = (((nowMs - anchorMs) % loop) + loop) % loop;
  const loopStart = nowMs - elapsed;
  let acc = 0;
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i]! * 1000;
    if (elapsed < acc + len) {
      return { index: i, offset: (elapsed - acc) / 1000, startsAt: loopStart + acc, endsAt: loopStart + acc + len };
    }
    acc += len;
  }
  return { index: 0, offset: 0, startsAt: loopStart, endsAt: loopStart + lengths[0]! * 1000 };
}

export type GuideEntry = { index: number; startsAt: number; endsAt: number };

/** The programme on air now plus the next `count - 1`, for the TV guide. */
export function upcoming(items: ScheduleItem[], anchorMs: number, nowMs: number, count: number): GuideEntry[] {
  const now = onAirAt(items, anchorMs, nowMs);
  if (!now) return [];
  const out: GuideEntry[] = [{ index: now.index, startsAt: now.startsAt, endsAt: now.endsAt }];
  let i = now.index;
  let t = now.endsAt;
  while (out.length < count) {
    i = (i + 1) % items.length;
    const end = t + slotLength(items[i]!) * 1000;
    out.push({ index: i, startsAt: t, endsAt: end });
    t = end;
  }
  return out;
}
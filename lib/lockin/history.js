/**
 * When a live copy of a finished week can be trusted slot by slot (D157). The snapshot job's copies
 * are the record, because Sleeper re-serves past lock-in weeks with recomputed scores (D146). A
 * certified copy matches the week's official totals (D154); an uncertified one counts a slot only if
 * all of its player's games were over before it was taken.
 */
export const SLOTS_PER_WEEK = 7;

/** The moment a game dated `date` (YYYY-MM-DD, Eastern) is taken as over: 09:00 UTC the next day. */
export function overBy(date) {
  const d = new Date(`${date}T09:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.getTime();
}

/**
 * D157: whether an uncertified live copy taken at `takenAt` (ms) can count a slot: all of its
 * player's games that week were over by then. False without a time or without games.
 */
export function slotFinalAt(log, season, week, takenAt) {
  const last = (log || [])
    .filter((g) => g.season === season && g.week === week)
    .map((g) => g.date)
    .sort()
    .pop();
  return last != null && takenAt != null && takenAt >= overBy(last);
}

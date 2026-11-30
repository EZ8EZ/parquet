/**
 * The viewing manager's own record of points left on the table, from past weeks' final
 * slots: banked score against the same player's best game that week. Locked early = the
 * best game came after the banked one; held too long = it came before (or he rode into a
 * DNP). Hindsight, not a grade: nobody could know the later game in advance, and mid-week
 * lineup moves are invisible, so a slot's player may not have held it for every game.
 *
 * D157: the weeks come from the snapshot job's live copies, because Sleeper re-serves past
 * lock-in weeks with recomputed banked scores (D146). A certified copy (it matches the week's
 * totals from the standings, D154) counts every slot; an uncertified one counts a slot only if
 * all of its player's games that week were over before the copy was taken (a game dated D is
 * taken as over by 09:00 UTC on D+1, about 4 AM Eastern). Figures are per 7 slots, so a
 * partly usable week weighs by the slots it gives.
 */
const EPS = 0.011;
const r1 = (x) => Math.round(x * 10) / 10;
export const SLOTS_PER_WEEK = 7;

/** The moment a game dated `date` (YYYY-MM-DD, Eastern) is taken as over: 09:00 UTC the next day. */
export function overBy(date) {
  const d = new Date(`${date}T09:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.getTime();
}

/**
 * weeks (or pastMatchups): [{ week, matchups, live?, certified?, fetchedAt?, unstable?, unconfirmed? }];
 * live copies carry `live: true`. logs: Map pid -> normalized log (current season).
 */
export function managerHistory({ weeks, pastMatchups, rosterId, logs, season }) {
  const list = weeks ?? pastMatchups ?? [];
  const byWeek = [];
  let slotsCounted = 0;
  let slotsMissing = 0;
  let slotsUnfinished = 0;
  let early = 0;
  let late = 0;
  const unstableWeeks = [];
  const unconfirmedWeeks = [];
  for (const wk of [...list].sort((a, b) => a.week - b.week)) {
    const { week, matchups, unstable, unconfirmed, live, certified, fetchedAt } = wk;
    const m = (matchups || []).find((x) => x.roster_id === Number(rosterId));
    if (!m) continue;
    // QA round 3: a week Sleeper reports in more than one version is left out of the figure
    if (unstable) {
      unstableWeeks.push(week);
      continue;
    }
    // read only once (the confirming read failed): left out until a second read agrees
    if (unconfirmed) {
      unconfirmedWeeks.push(week);
      continue;
    }
    const takenAt = fetchedAt ? Date.parse(fetchedAt) : null;
    let wEarly = 0;
    let wLate = 0;
    let wSlots = 0;
    (m.starters || []).forEach((pid, i) => {
      if (!pid || pid === "0") return;
      const log = logs.get(pid);
      if (!log) {
        slotsMissing++;
        return;
      }
      const rows = log.filter((g) => g.season === season && g.week === week && g.complete);
      const played = rows.filter((g) => g.sp > 0);
      if (!played.length) return;
      // an uncertified live copy: only a slot whose games were all over when it was taken
      if (live && !certified) {
        const all = log.filter((g) => g.season === season && g.week === week);
        const last = all.map((g) => g.date).sort().pop();
        if (!(takenAt >= overBy(last))) {
          slotsUnfinished++;
          return;
        }
      }
      wSlots++;
      const banked = m.starters_points?.[i] ?? 0;
      const best = played.reduce((a, g) => (g.fp > a.fp ? g : a), played[0]);
      if (banked >= best.fp - EPS) return;
      const hit = played.find((g) => Math.abs(g.fp - banked) < EPS);
      if (hit && hit.date < best.date) wEarly += best.fp - banked;
      else wLate += best.fp - banked;
    });
    if (!wSlots) continue;
    slotsCounted += wSlots;
    early += wEarly;
    late += wLate;
    // live copies: per 7 slots (a week can be partly usable); Sleeper's weeks: as banked
    const per = live ? SLOTS_PER_WEEK / wSlots : 1;
    byWeek.push({ season, week, slots: wSlots, leftOnTable: r1((wEarly + wLate) * per), lockedEarly: r1(wEarly * per), heldTooLong: r1(wLate * per) });
  }
  if (!byWeek.length && !unstableWeeks.length && !unconfirmedWeeks.length && !slotsUnfinished) return null;
  const n = byWeek.length;
  const isLive = list.some((w) => w.live);
  const per = !n ? null : isLive ? SLOTS_PER_WEEK / slotsCounted : 1 / n;
  return {
    weeks: n,
    n,
    leftOnTablePerWeek: per == null ? null : r1((early + late) * per),
    lockedEarlyPerWeek: per == null ? null : r1(early * per),
    heldTooLongPerWeek: per == null ? null : r1(late * per),
    byWeek,
    slotsCounted,
    slotsMissing,
    slotsUnfinished,
    live: isLive,
    // weeks Sleeper has returned in more than one version: left out of every figure above
    unstableWeeks,
    excludedWeeks: unstableWeeks.length,
    unconfirmedWeeks,
    note: "Hindsight against each player's best game that week, per 7 slots; mid-week lineup moves are not visible.",
  };
}

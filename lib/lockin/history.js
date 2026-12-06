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

/**
 * weeks (or pastMatchups): [{ week, matchups, live?, certified?, fetchedAt?, unstable?, unconfirmed? }];
 * live copies carry `live: true`. logs: Map pid -> normalized log (current season).
 *
 * D159 `official`: { runs: [{ from, to, banked }], startersOf(week) -> starter ids | null }. A run is a
 * span of finished weeks whose banked total is known exactly from the standings. For it, points
 * left on the table are exact: the starters' best games (box scores) minus that total. Weeks in a
 * run take their figure from it; live slots still give the split between locked early and held
 * too long.
 */
export function managerHistory({ weeks, pastMatchups, rosterId, logs, season, official = null }) {
  const list = weeks ?? pastMatchups ?? [];
  // D159: exact spans from the standings
  const runs = [];
  for (const run of official?.runs || []) {
    if (run.banked == null) continue;
    let best = 0;
    let slots = 0;
    let missing = false;
    for (let w = run.from; w <= run.to && !missing; w++) {
      const starters = official.startersOf(w);
      if (!starters) {
        missing = true;
        break;
      }
      for (const pid of starters) {
        if (!pid || pid === "0") continue;
        const log = logs.get(pid);
        if (!log) {
          missing = true;
          break;
        }
        const played = log.filter((g) => g.season === season && g.week === w && g.complete && g.sp > 0);
        if (!played.length) continue;
        slots++;
        best += Math.max(...played.map((g) => g.fp));
      }
    }
    if (!missing && slots) runs.push({ ...run, best, slots, left: Math.max(0, best - run.banked) });
  }
  const inRun = (w) => runs.some((r) => w >= r.from && w <= r.to);
  const byWeek = [];
  let slotsCounted = 0;
  let slotsMissing = 0;
  let slotsUnfinished = 0;
  let early = 0;
  let late = 0;
  let splitEarly = 0;
  let splitLate = 0;
  let splitSlots = 0;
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
        if (!slotFinalAt(log, season, week, takenAt)) {
          // a week the standings cover exactly does not miss it
          if (!inRun(week)) slotsUnfinished++;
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
    splitEarly += wEarly;
    splitLate += wLate;
    splitSlots += wSlots;
    if (inRun(week)) continue;
    slotsCounted += wSlots;
    early += wEarly;
    late += wLate;
    // live copies: per 7 slots (a week can be partly usable); Sleeper's weeks: as banked
    const per = live ? SLOTS_PER_WEEK / wSlots : 1;
    byWeek.push({ season, week, slots: wSlots, leftOnTable: r1((wEarly + wLate) * per), lockedEarly: r1(wEarly * per), heldTooLong: r1(wLate * per) });
  }
  for (const r of runs) {
    slotsCounted += r.slots;
    byWeek.push({ season, week: r.from, to: r.to, slots: r.slots, official: true, leftOnTable: r1((r.left * SLOTS_PER_WEEK) / r.slots), lockedEarly: null, heldTooLong: null });
  }
  byWeek.sort((a, b) => a.week - b.week);
  if (!byWeek.length && !unstableWeeks.length && !unconfirmedWeeks.length && !slotsUnfinished) return null;
  const n = byWeek.reduce((t, w) => t + (w.to ? w.to - w.week + 1 : 1), 0);
  const isLive = list.some((w) => w.live) || runs.length > 0;
  const total = runs.reduce((t, r) => t + r.left, 0) + early + late;
  const per = !slotsCounted ? null : isLive ? SLOTS_PER_WEEK / slotsCounted : 1 / byWeek.length;
  // the early/late split: from the live slots (the standings give totals, not which game was banked)
  const splitTotal = splitEarly + splitLate;
  const share = runs.length ? (splitTotal > 0 ? splitEarly / splitTotal : null) : null;
  return {
    weeks: n,
    n,
    leftOnTablePerWeek: per == null ? null : r1(total * per),
    lockedEarlyPerWeek: per == null ? null : runs.length ? (share == null ? null : r1(total * per * share)) : r1(early * per),
    heldTooLongPerWeek: per == null ? null : runs.length ? (share == null ? null : r1(total * per * (1 - share))) : r1(late * per),
    official: runs.map((r) => ({ from: r.from, to: r.to, banked: r.banked, best: r1(r.best), slots: r.slots })),
    splitSlots: runs.length ? splitSlots : null,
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

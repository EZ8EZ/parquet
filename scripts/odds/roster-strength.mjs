/**
 * A roster's projected banked points per week (D150), shared by the backtest and the board.
 *
 * Each player is valued with the lock engine's model as of `asOf` (his form from games before that
 * date only): the expected banked score of a lineup slot over a 3-game week (r_3), at a per-game
 * play chance `q`. The best seven players are placed in the seven slots they are eligible for
 * (maximum-weight assignment) and their values summed.
 *
 * `q` comes from `availability(pid, log, asOf)`: by default his 40-row play rate, cut to what
 * players with his current run of missed games played over the rest of a season (game logs only).
 * Injury-informed versions replace it (D151).
 */
export async function loadEngine(WT) {
  const { nextGameDistribution, reservationValues, playProbability } = await import(`${WT}/lib/lockin/model.js`);
  const { eligible } = await import(`${WT}/lib/lockin/policy.js`);
  const { maxWeightAssign } = await import(`${WT}/lib/lockin/assign.js`);
  return { nextGameDistribution, reservationValues, playProbability, eligible, maxWeightAssign };
}

export const STREAK_BUCKETS = [0, 1, 2, 3, 6, 11, 21, 41];
export const bucketOf = (s) => STREAK_BUCKETS.filter((b) => s >= b).length - 1;

/** His current run of missed team games before `asOf` (completed rows with no seconds played). */
export function absenceStreak(log, asOf) {
  const done = log.filter((g) => g.complete && g.date < asOf);
  let s = 0;
  for (let i = done.length - 1; i >= 0 && !(done[i].sp > 0); i--) s++;
  return s;
}

/**
 * For each streak bucket, the share of the next 60 team games played, from logs of the given
 * players (same season only). -> [{ from, share, n }]
 */
export function streakAvailability(pids, logOf) {
  const tally = STREAK_BUCKETS.map(() => ({ played: 0, games: 0, n: 0 }));
  for (const pid of pids) {
    const log = logOf(pid).filter((g) => g.complete);
    for (let i = 20; i < log.length - 60; i += 5) {
      let s = 0;
      for (let j = i - 1; j >= 0 && !(log[j].sp > 0); j--) s++;
      const next = log.slice(i, i + 60);
      if (log[i].season !== next.at(-1).season) continue;
      const t = tally[bucketOf(s)];
      t.played += next.filter((g) => g.sp > 0).length;
      t.games += next.length;
      t.n++;
    }
  }
  return tally.map((t, i) => ({ from: STREAK_BUCKETS[i], share: t.games ? Math.round((t.played / t.games) * 1000) / 1000 : null, n: t.n }));
}

/** The default availability: his 40-row rate, cut by his current absence streak. */
export function streakQ(E, table) {
  return (pid, log, asOf) => {
    const q0 = E.playProbability(log, asOf).value;
    const s = absenceStreak(log, asOf);
    return Math.min(q0, s === 0 ? q0 : table[bucketOf(s)].share);
  };
}

/** Projected banked points per week for one roster. -> { total, players: [{ pid, value, q, slot }] } */
export function rosterStrength(E, { roster, asOf, labels, logOf, positions, availability, k = 3 }) {
  const ids = roster.filter((p) => p && p !== "0");
  const vals = ids.map((pid) => {
    const log = logOf(pid);
    if (!log.some((g) => g.date < asOf && g.sp > 0)) return { pid, value: 0, q: 0 };
    const dist = E.nextGameDistribution(log, asOf);
    const q = Math.max(0.02, availability(pid, log, asOf));
    return { pid, value: E.reservationValues(dist.sample, q, Math.max(k, 1)).r[k] ?? 0, q };
  });
  const M = labels.map((lab) => ids.map((p, j) => (E.eligible(positions(p), lab) ? vals[j].value : -Infinity)));
  const A = E.maxWeightAssign(M);
  let total = 0;
  A.assign.forEach((j, i) => {
    if (j >= 0 && Number.isFinite(M[i][j])) {
      total += M[i][j];
      vals[j].slot = labels[i];
    }
  });
  return { total, players: vals };
}

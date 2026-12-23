/**
 * HIDDEN LOCKS FROM THE OFFICIAL TOTAL (D209). A finished lock-in week banks exactly one score per
 * starting slot: the game a lock was set at, or the last game when none was. Sleeper's feed hides
 * which (D189), but the official standings give the week's exact total when two copies bracket it
 * (D159). Every way of picking one candidate per slot that adds up to that total is a possible
 * week; a slot whose pick is the same in all of them is PROVED, whatever the feed says.
 *
 * Measured on 2026 weeks 6-7 (28 roster-weeks): one solution for 5, and 40% of slots proved. So this
 * proves some slots and claims nothing about the rest.
 */
const EPS = 0.011;
const r2 = (x) => Math.round(x * 100) / 100;

/**
 * The scores a slot can have banked: each finished game he played, and 0 when his last game was a
 * DNP (held into it) or he played none. games: his week's rows ({ date, sp, fp, complete }).
 * Null while any game of the week is unfinished.
 */
export function slotCandidates(games) {
  const g = [...(games || [])].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (g.some((x) => !x.complete)) return null;
  const out = [];
  const add = (v) => {
    if (!out.some((x) => Math.abs(x - v) < EPS)) out.push(r2(v));
  };
  for (const x of g) if (x.sp > 0) add(x.fp);
  if (!g.length || !(g[g.length - 1].sp > 0)) add(0);
  return out;
}

/**
 * official: the week's exact banked total; slots: [{ candidates: number[] | null, known?: number }]
 * (`known` is a recorded lock: the slot can only be that). -> null when any slot has no candidates,
 * else { solutions (capped at max), capped, pinned: (number | null)[], possible: number[][] } where
 * pinned[i] is the one score slot i takes in every solution, or null, and possible[i] every score it
 * takes in any of them (all its candidates when the count was capped).
 */
export function reconcileSlots(official, slots, { max = 500 } = {}) {
  if (!Number.isFinite(official) || !slots?.length) return null;
  const cands = [];
  for (const s of slots) {
    let c = s?.candidates;
    if (!c?.length) return null;
    if (Number.isFinite(s.known)) {
      c = c.filter((v) => Math.abs(v - s.known) < EPS);
      if (!c.length) return null; // the record and the box scores disagree: claim nothing
    }
    cands.push(c);
  }
  // the most and least each remaining slot can add, to cut branches that can't reach the total
  const n = cands.length;
  const hiRest = new Array(n + 1).fill(0);
  const loRest = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    hiRest[i] = hiRest[i + 1] + Math.max(...cands[i]);
    loRest[i] = loRest[i + 1] + Math.min(...cands[i]);
  }
  const pinned = new Array(n).fill(undefined);
  let solutions = 0;
  let capped = false;
  const pick = new Array(n);
  const seen = cands.map(() => new Set());
  const walk = (i, sum) => {
    if (capped) return;
    if (sum + loRest[i] > official + EPS || sum + hiRest[i] < official - EPS) return;
    if (i === n) {
      solutions++;
      for (let k = 0; k < n; k++) {
        seen[k].add(pick[k]);
        if (pinned[k] === undefined) pinned[k] = pick[k];
        else if (pinned[k] !== null && Math.abs(pinned[k] - pick[k]) > EPS) pinned[k] = null;
      }
      if (solutions >= max) capped = true;
      return;
    }
    for (const v of cands[i]) {
      pick[i] = v;
      walk(i + 1, sum + v);
    }
  };
  walk(0, 0);
  return { solutions, capped, possible: seen.map((s, k) => (capped ? [...cands[k]] : [...s])), pinned: solutions && !capped ? pinned.map((v) => (v === undefined ? null : v)) : new Array(n).fill(null) };
}

/**
 * One roster's finished week: official total, final starters, logs (Map pid -> normalized log),
 * season, week, lockedScore(pid) -> recorded lock or null. -> Map pid -> proved score (only the
 * slots the total pins), empty when it cannot run.
 */
export function provedLocks(args) {
  const out = new Map();
  for (const [pid, s] of slotFacts(args)) if (s.proved != null) out.set(pid, s.proved);
  return out;
}

/**
 * The same week, every starter: Map pid -> { proved: the one score that fits or null, possible: every
 * score that fits }. Empty when it cannot run.
 */
export function slotFacts({ official, starters, logs, season, week, lockedScore = () => null }) {
  const out = new Map();
  if (!Number.isFinite(official) || !starters?.length) return out;
  const slots = [];
  const pids = [];
  for (const pid of starters) {
    if (!pid || pid === "0") {
      slots.push({ candidates: [0] });
      pids.push(null);
      continue;
    }
    // no log (he has left the roster since): unknown, so the week can't be reconciled
    const log = logs.get(pid);
    const games = (log || []).filter((g) => g.season === season && g.week === week);
    const known = lockedScore(pid);
    slots.push({ candidates: log ? slotCandidates(games) : null, ...(Number.isFinite(known) ? { known } : {}) });
    pids.push(pid);
  }
  const r = reconcileSlots(official, slots);
  if (!r?.solutions) return out;
  pids.forEach((pid, i) => {
    if (pid) out.set(pid, { proved: r.pinned[i], possible: r.possible[i] });
  });
  return out;
}

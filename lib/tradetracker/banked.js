/**
 * TRADE TRACKER, WHAT ONE SLOT BANKED (D183). Pure: no reads.
 *
 * In lock-in a player's score counts only when it is banked in a starter slot, so a player's
 * banked points for a week are his slot's banked score when he is one of the roster's final
 * starters, and 0 otherwise (bench, or a missed week). Sleeper's own past weeks are never read
 * for the score: it recomputes finished lock-in weeks (D146, D157). Starters are read from them,
 * since Sleeper does not rewrite starters (D158).
 *
 * A starter's slot is known, in this order:
 *   1. "copy"     the snapshot job's live copy holds him and the slot is final in it (D157, the
 *                 test lock history uses: a certified copy counts every slot; otherwise all his
 *                 games that week were over when the copy was taken, `slotFinalAt`);
 *   2. "no games" his log shows no game played that week: 0;
 *   3. "one game" every game he played that week scored the same (one game, most often): that
 *                 score, since a slot banks one of its player's games;
 *   4. "official" the standings give the roster's exact total over a span of weeks (D159) and
 *                 every other slot in the span is known: the total minus the rest, kept only when
 *                 it equals one of his games that week.
 * Anything else is unknown, never estimated. When every slot of a span is known and they do not
 * add up to the official total, the span's derived slots (copy, one game) are dropped to unknown:
 * something moved that the copies and box scores cannot see (a mid-week lineup move, or Sleeper
 * settling the week differently from the last copy, D159).
 */
import { slotFinalAt } from "../lockin/history.js";

export const EPS = 0.011;
const r2 = (x) => Math.round(x * 100) / 100;
const empty = (pid) => !pid || pid === "0";

/** A player's played games of one week, from a normalized log (null: log unread or a game not final). */
export function weekGames(log, season, week) {
  if (!log) return null;
  const rows = log.filter((g) => g.season === String(season) && g.week === week);
  if (rows.some((g) => !g.complete)) return null;
  return rows.filter((g) => g.sp > 0);
}

/**
 * One slot, before any official total: { state: "known" | "unknown", banked, how, reason? }.
 * `live`: { takenAt (ms|null), certified, byRoster: Map rid -> { starters, points } } or null.
 */
export function slotBefore({ season, week, rosterId, pid, live, log }) {
  if (empty(pid)) return { state: "known", banked: 0, how: "empty" };
  const copy = live?.byRoster?.get(Number(rosterId));
  const j = copy ? (copy.starters || []).indexOf(pid) : -1;
  if (j >= 0 && copy.points?.[j] != null && (live.certified || slotFinalAt(log, String(season), week, live.takenAt))) {
    return { state: "known", banked: copy.points[j], how: "copy" };
  }
  const games = weekGames(log, season, week);
  if (games == null) return { state: "unknown", banked: null, how: null, reason: log ? "game not final" : "log unread" };
  if (!games.length) return { state: "known", banked: 0, how: "no games" };
  const fps = [...new Set(games.map((g) => g.fp))];
  if (fps.length === 1) return { state: "known", banked: fps[0], how: "one game" };
  return { state: "unknown", banked: null, how: null, reason: live ? "slot not final in the copy" : "no copy of the week" };
}

/**
 * Every starter slot a season's finished weeks hold, resolved.
 *   weeks: Map week -> { starters: Map rid -> string[] (final, Sleeper), live }
 *   logs: Map pid -> normalized log (this season)
 *   runs: [{ from, to }] spans with official totals; officialOf(rid, from, to) -> number | null
 * -> { slot(week, rid, pid) -> { state, banked, how, reason } | null (not a starter), checks }
 */
export function resolveSeasonSlots({ season, weeks, logs, runs = [], officialOf = () => null }) {
  const key = (w, rid, i) => `${w}|${rid}|${i}`;
  const out = new Map();
  for (const [w, wk] of weeks) {
    for (const [rid, starters] of wk.starters || []) {
      (starters || []).forEach((pid, i) => {
        out.set(key(w, rid, i), { pid, ...slotBefore({ season, week: w, rosterId: rid, pid, live: wk.live, log: logs.get(pid) }) });
      });
    }
  }
  // spans with an official total: check, then fill a single unknown
  const checks = [];
  const rids = new Set([...weeks.values()].flatMap((wk) => [...(wk.starters?.keys() || [])]));
  for (const run of runs) {
    for (const rid of rids) {
      const total = officialOf(rid, run.from, run.to);
      if (total == null) continue;
      const cells = [];
      let complete = true;
      for (let w = run.from; w <= run.to; w++) {
        const starters = weeks.get(w)?.starters?.get(rid);
        if (!starters) {
          complete = false;
          break;
        }
        starters.forEach((_, i) => cells.push({ w, i, k: key(w, rid, i), c: out.get(key(w, rid, i)) }));
      }
      if (!complete || !cells.length) continue;
      const unknown = cells.filter((x) => x.c.state !== "known");
      const knownSum = cells.reduce((t, x) => t + (x.c.state === "known" ? x.c.banked : 0), 0);
      const drop = () => {
        for (const x of cells) if (x.c.how === "copy" || x.c.how === "one game") out.set(x.k, { ...x.c, state: "unknown", banked: null, how: null, reason: "does not add up to the official total" });
      };
      if (unknown.length === 0) {
        const ok = Math.abs(knownSum - total) < EPS * 2;
        checks.push({ rosterId: rid, from: run.from, to: run.to, total, sum: r2(knownSum), ok });
        if (!ok) drop();
      } else if (unknown.length === 1) {
        const x = unknown[0];
        const rest = r2(total - knownSum);
        const games = weekGames(logs.get(x.c.pid), season, x.w) || [];
        const fits = games.some((g) => Math.abs(g.fp - rest) < EPS);
        checks.push({ rosterId: rid, from: run.from, to: run.to, total, sum: r2(knownSum), filled: fits ? rest : null, ok: fits });
        if (fits) out.set(x.k, { ...x.c, state: "known", banked: rest, how: "official", reason: undefined });
        else drop();
      }
    }
  }
  return {
    slot(week, rid, pid) {
      const starters = weeks.get(week)?.starters?.get(Number(rid));
      if (!starters) return { state: "unknown", banked: null, how: null, reason: "week unread" };
      const i = starters.indexOf(pid);
      if (i < 0) return null;
      return out.get(key(week, Number(rid), i));
    },
    checks,
  };
}

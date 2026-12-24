/**
 * The app's own calls, recorded and graded (D171).
 *
 * Until 5 Dec 2026 nothing kept the calls the board showed (review.js grades the model's simpler
 * per-player rule instead). From then the snapshot job asks production for this roster's calls
 * every ten minutes (scripts/lockin/calls-and-alerts.mjs) and appends each changed set to
 * snapshots/calls/<season>/week-NN/roster-<id>.jsonl on the data branch. This file holds the pure
 * parts: the compact record of a board's calls, the change test, and the grade.
 *
 * The grade, per decision (player, week, score on the table): the last call recorded for that score
 * before its deadline. A deadline can move during a night (it may be a teammate's tip), so it never
 * tells two decisions apart (D263).
 * "Lock" (lock now, or wait with a lock lean) is right when the score on the table was at least
 * what holding went on to bank; "hold" is right when holding banked more; an exact tie counts for neither. What holding banked is
 * the model's per-player rule replayed over the rest of his week, without hindsight (the same
 * rule and semantics as review.js), so a hold call is not judged by a manager's later choices.
 * Only finished weeks are graded: a player's log holds no future games, so a week still going looks
 * complete too early. A decision whose player has no game log, or no game after the score, is not graded.
 */
import { easternDate } from "./calendar.js";
import { perPlayerRuleLocks } from "./model.js";

/** The first day calls were recorded; shown on the scorecard. */
export const CALL_LOG_START = "2026-12-05";
/** The first season and week with recorded calls: earlier weeks are never fetched. */
export const CALL_LOG_FIRST = Object.freeze({ season: 2026, week: 7 });

/** Whether `week` of `season` can have recorded calls. */
export function callLogCovers(season, week, first = CALL_LOG_FIRST) {
  const s = Number(season);
  return s > first.season || (s === first.season && Number(week) >= first.week);
}

/** Decided calls needed before the scorecard shows a hit rate. */
export const CALL_GRADE_MIN = 15;

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const r1 = (x) => Math.round(x * 10) / 10;
const EPS = 0.011;

/**
 * desk -> { at, season, week, rosterId, tz, calls: [{ pid, name, slot, x, action, lean, conf,
 * conditional, deadline }] } for the slots with a call on the board (lock now, wait, hold), or
 * null outside the season. Plain data, small enough to append every ten minutes.
 */
export function callSnapshot(desk) {
  if (desk?.status !== "in_season") return null;
  const calls = (desk.cards || [])
    .filter((c) => c?.playerId && ["lock_now", "wait", "hold"].includes(c.decision?.action))
    .map((c) => {
      const x = fin(c.stopping?.x) ? c.stopping.x : fin(c.banked) ? c.banked : null;
      return {
        pid: String(c.playerId),
        name: c.name ?? null,
        slot: c.slotIndex ?? null,
        x: x == null ? null : r1(x),
        action: c.decision.action,
        lean: c.lean?.value && c.lean.value !== "none" ? c.lean.value : null,
        conf: c.lean?.confidence ?? null,
        conditional: !!c.lean?.conditional,
        deadline: c.decision.deadline ?? null,
      };
    })
    .sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99) || a.pid.localeCompare(b.pid));
  return { at: desk.generatedAt ?? null, season: desk.season ?? null, week: desk.week ?? null, rosterId: desk.rosterId ?? null, tz: desk.displayTz ?? null, calls };
}

/** Same calls (the time of the read aside)? A missing side is never the same. */
export function sameCalls(a, b) {
  if (!a || !b) return false;
  return a.week === b.week && JSON.stringify(a.calls) === JSON.stringify(b.calls);
}

/** One call's verdict: "lock" | "hold" | null (no call to grade). */
export function callOf(c) {
  if (c?.action === "lock_now") return "lock";
  if (c?.action === "hold") return "hold";
  if (c?.action === "wait") return c.lean === "lock" || c.lean === "hold" ? c.lean : null;
  return null;
}

/**
 * What holding through `games` (his games from tonight on, sorted, all final) banks under the
 * model's per-player rule: tonight's score replaces the one on the table, then at each later
 * deadline lock iff the score is at least the hold value (playing taken as known).
 */
export function heldValue(games, modelAt, pid) {
  let x = null;
  for (let i = 0; i < games.length; i++) {
    if (x !== null) {
      const plays = games[i].sp > 0;
      const m = modelAt(pid, games[i].date);
      const lock = m ? perPlayerRuleLocks(m, x, games.length - i, plays) : !plays;
      if (lock) return x;
    }
    x = games[i].sp > 0 ? games[i].fp : 0;
  }
  return x ?? 0;
}

/**
 * entries: recorded snapshots (any order, any weeks) for one roster; week: the week in progress, whose
 * calls stay pending; logs: Map pid -> normalized game log; modelAt(pid, date) -> model | null. -> { decided: [{ week, pid, name, deadline, call,
 * x, held, right, edge }], pending, even, ungradable, n, right, edge }. `edge` is in points, positive
 * when the call beat the other choice.
 */
export function gradeCalls({ entries, logs, season, week = null, modelAt }) {
  const last = new Map(); // `${week}|${pid}|${score}` -> the last call on that score before its deadline
  for (const e of [...(entries || [])].filter((e) => e?.at && Array.isArray(e.calls)).sort((a, b) => a.at.localeCompare(b.at))) {
    for (const c of e.calls) {
      if (!c?.deadline || !c.pid || !(Date.parse(e.at) < Date.parse(c.deadline))) continue;
      last.set(`${e.week}|${c.pid}|${c.x}`, { ...c, week: e.week, at: e.at });
    }
  }
  const decided = [];
  let pending = 0;
  let even = 0;
  let ungradable = 0;
  for (const c of last.values()) {
    const call = callOf(c);
    if (!call || !fin(c.x)) {
      ungradable += 1;
      continue;
    }
    if (week != null && Number(c.week) >= Number(week)) {
      pending += 1;
      continue;
    }
    const log = logs?.get?.(c.pid);
    if (!log) {
      ungradable += 1;
      continue;
    }
    const from = easternDate(new Date(c.deadline));
    const his = log.filter((g) => String(g.season) === String(season) && g.week === c.week).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    // the game that made the score is not part of holding it, even when the deadline falls on its night
    const source = his.filter((g) => g.sp > 0 && Math.abs(g.fp - c.x) < 0.05 && g.date <= easternDate(new Date(c.at))).at(-1);
    const games = his.filter((g) => (source ? g.date > source.date : g.date >= from));
    if (!games.length) {
      ungradable += 1;
      continue;
    }
    if (games.some((g) => !g.complete)) {
      pending += 1;
      continue;
    }
    const held = r1(heldValue(games, modelAt, c.pid));
    if (Math.abs(c.x - held) <= EPS) {
      even += 1;
      continue;
    }
    const right = call === "lock" ? c.x > held : held > c.x;
    decided.push({ week: c.week, pid: c.pid, name: c.name, deadline: c.deadline, call, x: c.x, held, right, edge: r1(call === "lock" ? c.x - held : held - c.x) });
  }
  decided.sort((a, b) => a.deadline.localeCompare(b.deadline));
  return { decided, pending, even, ungradable, n: decided.length, right: decided.filter((d) => d.right).length, edge: r1(decided.reduce((t, d) => t + d.edge, 0)) };
}

/**
 * Finished weeks as the official totals can grade them (D263): a week with its own total alone, and a
 * run of weeks known only by their joint total as one span. `total(from, to)` is the official points or
 * null, `reviewOf(week)` that week's replay. Sleeper's own copy of a week is never a final figure, so
 * a span without a total, or with a replay missing, is left out.
 */
export function officialSpans({ weeks, reviewOf, total }) {
  const out = [];
  let from = null;
  for (let w = 1; w <= Math.max(0, ...(weeks || [])); w++) {
    // a week with its own total stands alone, even after weeks that have none
    from = from == null || fin(total(w, w)) ? w : from;
    const banked = total(from, w);
    if (!fin(banked)) continue;
    const rs = Array.from({ length: w - from + 1 }, (_, i) => reviewOf(from + i));
    if (rs.every((r) => r && !r.unread && fin(r.modelBanked))) {
      const modelBanked = r1(rs.reduce((t, r) => t + r.modelBanked, 0));
      out.push({ from, week: w, banked: r1(banked), modelBanked, diff: r1(modelBanked - banked) });
    }
    from = null;
  }
  return out;
}

/**
 * The season so far under review.js's replay: per finished week with a live copy, what the
 * manager banked against what the model's rule would have. reviews: weekReview results (nulls
 * dropped). -> { weeks: [{ week, banked, modelBanked, diff }], n, diff, ruleAhead, youAhead } or
 * null without a week.
 */
export function seasonReplay(reviews) {
  const weeks = (reviews || []).filter((r) => r && fin(r.diff)).map((r) => ({ week: r.week, from: r.from ?? r.week, banked: r.banked, modelBanked: r.modelBanked, diff: r.diff })).sort((a, b) => a.week - b.week);
  if (!weeks.length) return null;
  return {
    weeks,
    n: weeks.reduce((t, w) => t + w.week - w.from + 1, 0),
    diff: r1(weeks.reduce((t, w) => t + w.diff, 0)),
    ruleAhead: weeks.filter((w) => w.diff >= 0.05).length,
    youAhead: weeks.filter((w) => w.diff <= -0.05).length,
  };
}

const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const signed = (x) => `${x < 0 ? "−" : "+"}${f1(Math.abs(x))}`;
const startText = (ymd) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(new Date(`${ymd}T12:00:00Z`));

/**
 * The History tab's scorecard: the app's own calls (a hit rate once CALL_GRADE_MIN are decided,
 * a count until then) and the season under the replayed rule. null without either.
 */
export function scorecardView(sc) {
  if (!sc) return null;
  const c = sc.calls;
  const n = c?.n ?? 0;
  const since = `Recording since ${startText(sc.logStart ?? CALL_LOG_START)}`;
  const min = sc.gradeMin ?? CALL_GRADE_MIN;
  const calls =
    n >= min
      ? {
          ready: true,
          headline: `Right on ${c.right} of ${n} calls (${Math.round((100 * c.right) / n)}%)`,
          // design principle 6: the figure stays on the card; when recording began goes in the disclosure (note)
          sub: `${signed(c.edge)} points against the other choice, all calls together.`,
          note: `${since}.`,
          misses: [...new Set(c.decided.filter((d) => !d.right).reverse().map((d) => `${d.name ?? d.pid}: ${d.call === "lock" ? `locked ${f1(d.x)}, holding banked ${f1(d.held)}` : `held ${f1(d.x)}, holding banked ${f1(d.held)}`}`))].slice(0, 3),
        }
      : {
          ready: false,
          headline: n ? `${n} call${n === 1 ? "" : "s"} decided so far` : "No call decided yet",
          sub: c?.pending ? `${c.pending} waiting on games` : null,
          note: `${since}. The hit rate shows from ${min} decided calls.`,
          misses: [],
        };
  const s = sc.season;
  const season = s
    ? {
        headline:
          Math.abs(s.diff) < 0.05
            ? `Across ${s.n} finished week${s.n === 1 ? "" : "s"}, your calls and the rule banked the same.`
            : s.diff > 0
              ? `Across ${s.n} finished week${s.n === 1 ? "" : "s"}, the rule would have banked ${signed(s.diff)} more than your calls.`
              : `Across ${s.n} finished week${s.n === 1 ? "" : "s"}, your calls banked ${signed(-s.diff)} more than the rule.`,
        note: `The rule was ahead in ${s.ruleAhead} week${s.ruleAhead === 1 ? "" : "s"}, you in ${s.youAhead}.`,
        weeks: s.weeks.map((w) => ({ week: w.from != null && w.from < w.week ? `${w.from}-${w.week}` : w.week, text: Math.abs(w.diff) < 0.05 ? "even" : signed(w.diff), tone: w.diff >= 0.05 ? "rule" : w.diff <= -0.05 ? "you" : "even" })),
      }
    : null;
  return { calls, season };
}

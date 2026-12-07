/**
 * TRADE TRACKER, ONE ROW PER TRADE (D183). Pure: everything it reads is handed in.
 *
 * For each side of a trade: what it received, the points those players banked for that roster
 * since the trade (lib/tradetracker/banked.js decides each slot), and the value of what it received
 * today (the app's valuation, D116/D117, picks included). Who is ahead is decided on banked points
 * alone, over the weeks where every player in the trade is known; value now sits beside it and
 * never decides anything. Nothing here is a verdict (D6): a side is "ahead by N banked".
 *
 * Counting rules:
 * - The count starts the week after the trade's week. A trade made before its week's first game
 *   (an offseason trade carries leg 1) counts from that week.
 * - A player counts for the receiving roster until a later transaction drops him from it (traded,
 *   waived, released): that week is the last, and his own later trades get their own rows.
 * - A received pick banks 0 until it becomes a player. If the receiving roster drafted with it, the
 *   player is followed from the draft as if received then; if the pick moved on before the draft,
 *   it banks 0 for this side.
 * - Only the current season's trades are counted: earlier seasons have no copy of what each slot
 *   banked (D183), so their rows show value now and say so.
 */
import { pickRecordMissing } from "../derive/manualTrades.js";
export const COUNTED_FROM = "current";

const r1 = (x) => Math.round(x * 10) / 10;

/** The Eastern calendar date of a timestamp (ms), YYYY-MM-DD. */
export function easternDay(ms) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}

/** First week a move made at `ms` (in leg `leg`) counts: that week if it came before the week's first game day, else the next. */
export function startWeekOf(ms, leg, weekStart) {
  const w = Math.max(1, Number(leg) || 1);
  const first = weekStart?.get(w);
  if (!first || !ms) return w + 1;
  return easternDay(ms) < first ? w : w + 1;
}

/** The week a move made at `ms` first counts in, from the schedule's week start days alone (for a draft). */
export function weekAtTime(ms, weekStart) {
  const day = easternDay(ms);
  const ws = [...(weekStart?.entries() || [])].sort((a, b) => a[0] - b[0]);
  for (const [w, first] of ws) if (day < first) return w;
  return ws.length ? ws[ws.length - 1][0] + 1 : 1;
}

/** Each party of a trade and what it received. */
export function tradeSides(t) {
  const parties = new Set(t.rosterIds || []);
  for (const r of Object.values(t.adds || {})) parties.add(r);
  for (const dp of t.draftPicks || []) parties.add(dp.ownerId);
  return [...parties]
    .sort((a, b) => a - b)
    .map((rid) => ({
      rosterId: rid,
      players: Object.entries(t.adds || {})
        .filter(([, r]) => r === rid)
        .map(([pid]) => pid),
      picks: (t.draftPicks || []).filter((dp) => dp.ownerId === rid).map((dp) => ({ season: String(dp.season), round: dp.round, originalRoster: dp.rosterId })),
    }));
}

/** The first transaction after `fromMs` that drops `pid` from `rid` (complete moves only), or null. */
export function exitOf(transactions, pid, rid, fromMs, excludeId = null) {
  let best = null;
  for (const t of transactions) {
    if (t.transactionId === excludeId || (t.status && t.status !== "complete")) continue;
    if (t.drops?.[pid] !== rid) continue;
    const at = t.statusUpdated || t.created || 0;
    if (at <= fromMs) continue;
    if (!best || at < best.at) best = { at, week: t.week, type: t.type, transactionId: t.transactionId };
  }
  return best;
}

/**
 * Banked for one player on one roster over weeks from..to (finished weeks only).
 * -> { total (known weeks), weeks: [{ week, banked|null, how, reason? }], unknown: number }
 */
export function stintBanked({ pid, rosterId, from, to, slot }) {
  const weeks = [];
  for (let w = from; w <= to; w++) {
    const s = slot(w, rosterId, pid);
    if (s == null) weeks.push({ week: w, banked: 0, how: "bench" });
    else if (s.state === "known") weeks.push({ week: w, banked: s.banked, how: s.how });
    else weeks.push({ week: w, banked: null, how: null, reason: s.reason });
  }
  return { total: r1(weeks.reduce((t, x) => t + (x.banked ?? 0), 0)), weeks, unknown: weeks.filter((x) => x.banked == null).length };
}

/**
 * One trade -> its tracker row.
 * ctx: { season (current), finished: number[] (finished weeks, ascending), weekStart: Map week -> YYYY-MM-DD,
 *        slot(week, rid, pid), transactions, valueOf(pid) -> number|null, pickNow(pick) -> { value, playerId?, label },
 *        pickPlayer(pick) -> { resolved, playerId, usedBy, at } | null, nameOf(rid), playerName(pid), spent(season) }
 */
export function trackTrade(t, ctx) {
  const at = t.statusUpdated || t.created || 0;
  const counted = String(t.season) === String(ctx.season);
  const last = ctx.finished.length ? ctx.finished[ctx.finished.length - 1] : 0;
  const startWeek = counted ? startWeekOf(at, t.week, ctx.weekStart) : null;
  const weeks = counted && startWeek <= last ? ctx.finished.filter((w) => w >= startWeek) : [];

  const sides = tradeSides(t).map((side) => {
    const assets = [];
    for (const pid of side.players) {
      const a = { kind: "player", playerId: pid, name: ctx.playerName(pid), valueNow: ctx.valueOf(pid) };
      if (counted) {
        const exit = exitOf(ctx.transactions, pid, side.rosterId, at, t.transactionId);
        const to = Math.min(last, exit ? exit.week : last);
        a.exit = exit;
        a.banked = startWeek <= to ? stintBanked({ pid, rosterId: side.rosterId, from: startWeek, to, slot: ctx.slot }) : { total: 0, weeks: [], unknown: 0 };
      }
      assets.push(a);
    }
    for (const pk of side.picks) {
      const now = ctx.pickNow(pk);
      const a = { kind: "pick", pick: pk, label: now.label, valueNow: now.value, playerId: now.playerId ?? null, name: now.playerId ? ctx.playerName(now.playerId) : null, spent: ctx.spent(pk.season) };
      if (counted) {
        const res = ctx.pickPlayer(pk);
        if (!res?.resolved) a.pickState = "pending";
        else if (Number(res.usedBy) !== side.rosterId) a.pickState = "moved";
        else {
          a.pickState = "player";
          const fromMs = Math.max(at, res.at || 0);
          const from = Math.max(startWeek, res.at ? weekAtTime(res.at, ctx.weekStart) : startWeek);
          const exit = exitOf(ctx.transactions, res.playerId, side.rosterId, fromMs);
          const to = Math.min(last, exit ? exit.week : last);
          a.exit = exit;
          a.banked = from <= to ? stintBanked({ pid: res.playerId, rosterId: side.rosterId, from, to, slot: ctx.slot }) : { total: 0, weeks: [], unknown: 0 };
        }
        if (a.pickState !== "player") a.banked = { total: 0, weeks: [], unknown: 0 };
      }
      assets.push(a);
    }
    const priced = assets.filter((a) => a.valueNow != null);
    return {
      rosterId: side.rosterId,
      name: ctx.nameOf(side.rosterId),
      assets,
      valueNow: Math.round(priced.reduce((s, a) => s + a.valueNow, 0)),
      unpriced: assets.length - priced.length,
    };
  });

  // coverage: a week counts when every player in the trade is known that week
  const perWeek = weeks.map((w) => {
    const bySide = new Map();
    let covered = true;
    for (const s of sides) {
      let sum = 0;
      for (const a of s.assets) {
        const x = a.banked?.weeks.find((y) => y.week === w);
        if (!x) continue; // not on the roster that week (or a pick): banks nothing
        if (x.banked == null) covered = false;
        else sum += x.banked;
      }
      bySide.set(s.rosterId, r1(sum));
    }
    return { week: w, covered, bySide };
  });
  const coveredWeeks = perWeek.filter((x) => x.covered).map((x) => x.week);
  for (const s of sides) {
    s.bankedCovered = counted ? r1(perWeek.filter((x) => x.covered).reduce((t, x) => t + x.bySide.get(s.rosterId), 0)) : null;
    s.bankedKnown = counted ? r1(s.assets.reduce((t, a) => t + (a.banked?.total ?? 0), 0)) : null;
  }

  const leader = counted && coveredWeeks.length ? lead(sides.map((s) => [s.rosterId, s.bankedCovered])) : null;
  const valueLeader = lead(sides.map((s) => [s.rosterId, s.valueNow]));
  return {
    id: t.transactionId,
    season: String(t.season),
    leg: t.week,
    at,
    counted,
    startWeek,
    commissioner: pickRecordMissing(t),
    recordedByOwners: !!t.recorded,
    sides,
    weeks,
    perWeek,
    coverage: { covered: coveredWeeks.length, total: weeks.length, weeks: coveredWeeks },
    leader,
    valueLeader,
    disagree: !!(leader && valueLeader && leader.rosterId != null && valueLeader.rosterId != null && leader.rosterId !== valueLeader.rosterId),
  };
}

/** [[rid, n], ...] -> { rosterId (null on a tie at the top), by } */
export function lead(pairs) {
  if (!pairs.length) return null;
  const s = [...pairs].sort((a, b) => b[1] - a[1]);
  const by = r1(s[0][1] - (s[1]?.[1] ?? 0));
  return { rosterId: by > 0 ? s[0][0] : null, by };
}

/** Every trade, newest first. */
export function trackTrades(transactions, ctx) {
  return transactions
    .filter((t) => t.type === "trade" && (!t.status || t.status === "complete"))
    .map((t) => trackTrade(t, { ...ctx, transactions }))
    .sort((a, b) => b.at - a.at);
}

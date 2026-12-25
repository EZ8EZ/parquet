/**
 * D262, D278: a lock-or-hold call as a picture and as words. The score on the table against 20 equally
 * likely ways the slot ends if he is held (stopping.heldEnds), and the games he has left. Pure
 * geometry, for a compact client component.
 */
import { availabilityView } from "./matchupView.js";
import { matchupFor } from "./matchups.js";
import { fmt, lockLineView, opponentsAheadView, ordinal, remainingGames } from "./view.js";

const fin = (n) => typeof n === "number" && Number.isFinite(n);
const r1 = (n) => Math.round(n * 10) / 10;
export const lastName = (n) => String(n).trim().split(/\s+/).slice(1).join(" ") || String(n);

/** A live lock-or-hold call: a score on the table and a game left to weigh it against. */
export const isCall = (card) => !!card?.stopping && card.urgencyRank <= 1;

/** Endings out of 20, said roughly: replayed, these odds run 3 to 7 points generous. */
export const outOf20 = (n) => (n <= 0 ? "Almost none" : n >= 20 ? "Almost all" : `About ${n} in 20`);
const beats = (ends, x) => Math.round((ends.filter((y) => y > x).length / ends.length) * 20);

const HOLDS_IT = /^(out|doubtful)$/i;
const dayOf = (date) => new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
const who = (o) => `${lastName(o.name)} ${o.status.toLowerCase()}`;

/** On the call's row (D263): the odds in a few words, and one thing out of the ordinary, or null. */
export function rowFacts(card) {
  const st = card?.stopping;
  const ends = st?.heldEnds?.ends;
  const odds = fin(st?.x) && ends?.length ? `${outOf20(beats(ends, st.x))} beat it` : null;
  // only a starter who shares his position, and only when he is not expected to play
  const g = (card?.gamesAhead || []).find((a) => a.out.some((o) => o.samePosition && HOLDS_IT.test(o.status)));
  const o = g?.out.find((k) => k.samePosition && HOLDS_IT.test(k.status));
  return { odds, flag: o ? `${who(o)} ${dayOf(g.date)}` : null };
}

/** "3rd fastest pace", counted from the nearer end. */
const paceText = (m) => {
  if (!m) return null;
  const slow = m.of + 1 - m.paceRank;
  const [n, word] = slow < m.paceRank ? [slow, "slowest"] : [m.paceRank, "fastest"];
  return `${n === 1 ? "" : `${ordinal(n)} `}${word} pace`;
};

/**
 * The games he has left, one entry each (D263): his average against them with its count, and what is
 * out of the ordinary. Facts beside the forecast, none of them in it. Games after the slot passes to
 * a teammate are left out, as in the figure.
 */
export function gamesAheadView(card) {
  const facts = new Map((card?.gamesAhead || []).map((g) => [g.date, g]));
  const plays = new Map((availabilityView(card)?.games || []).map((g) => [g.date, g]));
  const past = new Map((opponentsAheadView(card).blocks || []).map((b) => [b.date, b]));
  const shown = gamesLeft(card).filter((c) => !c.handover);
  return shown.map((c) => {
    const f = facts.get(c.key);
    const p = plays.get(c.key);
    const b = past.get(c.key);
    return {
      key: c.key,
      title: c.text,
      line: c.line,
      say: c.say,
      isOut: c.mark === "Out",
      last: c.mark === "any",
      past: (b?.rows || []).map((r) => r.fp).filter(fin),
      out: (f?.out || []).map(who),
      facts: [p?.pct ? (p.listed ? p.pct : `plays ${p.pct}`) : null, matchupFor(f?.matchup, card.forecast?.mean)?.text, paceText(f?.matchup), f?.backToBack ? "back-to-back" : null].filter(Boolean),
      // silence would read as healthy
      noReport: !!f && !f.report,
    };
  });
}

/** The games he has left while the slot is his, each with the score worth locking it at, then whoever takes the slot after him. */
function gamesLeft(card) {
  const st = card?.stopping;
  if (!fin(st?.x) || !st.heldEnds?.ends?.length) return [];
  const hc = st.expectedIfHeldBasis === "slot_continuation" && st.heldContinuation?.name ? st.heldContinuation : null;
  const from = typeof hc?.from === "string" ? hc.from.slice(0, 10) : null;
  const lines = new Map((lockLineView(card)?.rows || []).map((l) => [l.date, l]));
  // his games count toward the slot only until it passes to a teammate; his own lock scores do not apply then
  const his = remainingGames(card).filter((g) => !hc || (hc.after === card.playerId && (!from || g.date < from)));
  const games = his.map((g) => {
    const l = lines.get(g.date);
    const line = !hc && fin(l?.line) ? l.line : null;
    const mark = l?.out ? "Out" : !hc && l?.last ? "any" : null;
    return { key: g.date, line, mark, text: `${g.day} ${g.away ? "at" : "vs"} ${g.opponent ?? "unknown"}`, say: mark === "Out" ? "listed out" : line != null ? `lock if he scores ${fmt(line)} or more` : mark ? "last game, score stands" : null };
  });
  if (hc) games.push({ key: "handover", handover: { playerId: hc.playerId, name: hc.name }, line: null, mark: null, text: `${from ? `From ${dayOf(from)}` : "Then"}, ${hc.name}`, say: "takes the slot" });
  return games;
}

/** Marks at their true place along the axis, stacked up from the floor where they would touch. */
function stack(values, at, r, maxH) {
  const ends = [];
  const marks = [...values].sort((a, b) => a - b).map((v) => {
    const cx = at(v);
    let row = ends.findIndex((last) => cx - last >= 2 * r + 0.8);
    if (row < 0) row = ends.length;
    ends[row] = cx;
    return { v, cx: r1(cx), row };
  });
  const rows = Math.max(1, ends.length);
  // a pile taller than the lane overlaps rather than leaving it
  const pitch = rows > 1 ? Math.min(2 * r + 0.8, (maxH - 2 * r) / (rows - 1)) : 0;
  const h = r1(2 * r + (rows - 1) * pitch + 2);
  return { r, h, marks: marks.map(({ v, cx, row }) => ({ v, cx, cy: r1(h - 1 - r - row * pitch) })) };
}

const PAD = 8;
const axis = (vals, W) => {
  const lo = Math.max(0, Math.floor((Math.min(...vals) - 1) / 5) * 5);
  const hi = Math.max(lo + 20, Math.ceil((Math.max(...vals) + 1) / 5) * 5);
  return { lo, hi, at: (v) => PAD + ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (W - 2 * PAD) };
};

/**
 * The Line (D278). Score runs left to right on one axis, and the score on the table is one line down
 * every lane: a mark past it beats it. Lanes: 20 equally likely ways the slot ends if he is held, then
 * each game he has left, with where it becomes worth locking and what he did in past games against them.
 * -> null without a score on the table and a hold to weigh it against.
 */
export function lineView(card) {
  const st = card?.stopping;
  const ends = st?.heldEnds?.ends;
  if (!fin(st?.x) || !ends?.length) return null;
  const W = 350;
  const nights = gamesAheadView(card);
  const then = gamesLeft(card).find((g) => g.handover) ?? null;
  const scored = ends.filter((y) => y > 0);
  const a = axis([st.x, ...scored, ...nights.flatMap((n) => [n.line, ...n.past])].filter(fin), W);
  const step = a.hi - a.lo > 60 ? 20 : 10;
  const ticks = [];
  for (let v = Math.ceil(a.lo / step) * step; v <= a.hi; v += step) ticks.push({ v, cx: r1(a.at(v)) });
  const above = ends.filter((v) => v > st.x).length;
  const none = ends.length - scored.length;
  return {
    W,
    pad: PAD,
    lo: a.lo,
    hi: a.hi,
    x: st.x,
    held: fin(st.expectedIfHeld) ? r1(a.at(st.expectedIfHeld)) : null,
    heldText: fin(st.expectedIfHeld) ? fmt(st.expectedIfHeld) : null,
    ticks,
    ends: { ...stack(scored, a.at, 5.5, 92), of: ends.length, none },
    nights: nights.map(({ past, line, ...n }) => ({ ...n, gate: line == null ? null : r1(a.at(line)), gateText: line == null ? null : fmt(line), past: past.length ? stack(past, a.at, 4, 34) : null })),
    then: then && { ...then.handover, text: then.text, say: then.say },
    alt: `If you hold ${then ? `the slot, which passes to ${then.handover.name}` : card.name}: ${above} of ${ends.length} equally likely endings beat ${fmt(st.x)}${none ? `, and ${none} ${none === 1 ? "is" : "are"} no score` : ""}. ${[...nights.map((n) => `${n.title}: ${[n.say, n.past.length ? `beat it in ${n.past.filter((v) => v > st.x).length} of ${n.past.length} past games` : "never faced"].filter(Boolean).join(", ")}.`), then ? `${then.text}: ${then.say}.` : null].filter(Boolean).join(" ")}`,
  };
}

/** The same picture, small, for a call's row: the endings and the line. */
export function miniLine(card) {
  const st = card?.stopping;
  const scored = (st?.heldEnds?.ends || []).filter((y) => y > 0);
  if (!fin(st?.x) || !scored.length) return null;
  const W = 280;
  const a = axis([st.x, ...scored], W);
  return { W, x: r1(a.at(st.x)), over: st.x, ...stack(scored, a.at, 3, 36) };
}

/** Under the two numbers: where the score came from, and what holding buys. */
export function pairNotes(card) {
  const st = card?.stopping;
  if (!st) return null;
  const from = (card.weekGames || []).filter((g) => g.played && fin(g.fp) && Math.abs(g.fp - st.x) < 0.05).at(-1);
  const hc = st.expectedIfHeldBasis === "slot_continuation" ? st.heldContinuation : null;
  const k = `${st.k} ${st.k === 1 ? "game" : "games"} left`;
  return {
    now: from ? `${from.day} ${from.away ? "at" : "vs"} ${from.opponent ?? "?"}` : null,
    held: hc?.name ? `then ${hc.name}` : st.heldFirst?.name ? `after ${st.heldFirst.name}` : st.availabilityAssumed === "listed_out" ? `out next, ${k}` : k,
  };
}

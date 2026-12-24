/**
 * D262: the hold figure. Two parts on one points axis: the games he has left, each with the score
 * worth locking it at, then 20 equally likely ways the slot's week ends if he is held
 * (stopping.heldEnds). The score on the table runs across both. Pure geometry, for a compact
 * client component; the same facts come back as words (`readouts`, `odds`).
 */
import { availabilityView } from "./matchupView.js";
import { matchupFor } from "./matchups.js";
import { fmt, lockLineView, opponentsAheadView, ordinal, remainingGames } from "./view.js";

const fin = (n) => typeof n === "number" && Number.isFinite(n);
const r1 = (n) => Math.round(n * 10) / 10;
export const lastName = (n) => String(n).trim().split(/\s+/).slice(1).join(" ") || String(n);

/** A live lock-or-hold call: a score on the table and a game left to weigh it against. */
export const isCall = (card) => !!card?.stopping && card.urgencyRank <= 1;

/** Endings out of 20, in the rough words the replay supports (it runs 3 to 7 points generous). */
const SHARE = ["Almost no", "About 1 in 20", "About 1 in 10", "About 1 in 6", "About 1 in 5", "About 1 in 4", "About 1 in 3", "About 1 in 3", "About 2 in 5", "About half the", "About half the", "About half the", "About 3 in 5", "About 2 in 3", "About 2 in 3", "About 3 in 4", "About 4 in 5", "About 5 in 6", "About 9 in 10", "Almost all", "Almost all"];
const size = (n) => (n < 1 ? "by under a point" : `by about ${Math.round(n)}`);

/** "About 1 in 3 endings beat 29.5, by about 5. The rest fall short by about 8." */
export function oddsText(ends, x, h) {
  const n = Math.round((ends.filter((y) => y > x).length / ends.length) * 20);
  const head = `${SHARE[n]} endings beat ${fmt(x)}`;
  if (n === 0) return `${head}. They fall short ${size(h.lowerBy)}.`;
  if (n >= 19) return `${head}, ${size(h.higherBy)}.`;
  return `${head}, ${size(h.higherBy)}. The rest fall short ${size(h.lowerBy)}.`;
}

const HOLDS_IT = /^(out|doubtful)$/i;
const dayOf = (date) => new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
const who = (o) => `${lastName(o.name)} ${o.status.toLowerCase()}`;

/** On the call's row (D263): the odds in a few words, and one thing out of the ordinary, or null. */
export function rowFacts(card) {
  const st = card?.stopping;
  const ends = st?.heldEnds?.ends;
  const odds = fin(st?.x) && ends?.length ? `${SHARE[Math.round((ends.filter((y) => y > st.x).length / ends.length) * 20)].replace(/ the$/, "")} beat it` : null;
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
  const shown = holdFigure(card)?.cols.filter((c) => !c.handover) ?? [];
  return shown.map((c) => {
    const f = facts.get(c.key);
    const p = plays.get(c.key);
    const b = past.get(c.key);
    return {
      key: c.key,
      title: c.text,
      avg: b?.n ? { value: b.avg, n: b.n } : null,
      out: (f?.out || []).map(who),
      facts: [p?.pct ? (p.listed ? p.pct : `plays ${p.pct}`) : null, matchupFor(f?.matchup, card.forecast?.mean)?.text, paceText(f?.matchup), f?.backToBack ? "back-to-back" : null].filter(Boolean),
      // silence would read as healthy
      noReport: !!f && !f.report,
    };
  });
}

const W = 350;
const H = 200;
const X0 = 32;
const BINS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/** -> null without a score on the table and a hold to weigh it against. */
export function holdFigure(card) {
  const st = card?.stopping;
  const ends = st?.heldEnds?.ends;
  if (!fin(st?.x) || !ends?.length) return null;
  const x = st.x;
  const hc = st.expectedIfHeldBasis === "slot_continuation" && st.heldContinuation?.name ? st.heldContinuation : null;
  const from = typeof hc?.from === "string" ? hc.from.slice(0, 10) : null;
  const lines = new Map((lockLineView(card)?.rows || []).map((l) => [l.date, l]));
  const plays = new Map((availabilityView(card)?.games || []).map((g) => [g.date, g]));
  // his games count toward the slot only until it passes to a teammate; his own lock scores do not apply then
  const his = remainingGames(card).filter((g) => !hc || (hc.after === card.playerId && (!from || g.date < from)));
  const cols = his.map((g) => {
    const l = lines.get(g.date);
    const p = plays.get(g.date);
    const line = !hc && fin(l?.line) ? l.line : null;
    const mark = l?.out ? "Out" : !hc && l?.last ? "any" : null;
    const say = l?.out ? "listed out" : [p?.pct ? (p.listed ? p.pct : `plays ${p.pct}`) : null, line != null ? `lock at ${fmt(line)} or more` : mark === "any" ? "his last game, so the score stands" : null].filter(Boolean).join(" · ");
    return { key: g.date, day: g.day, where: `${g.away ? "at" : "vs"} ${g.opponent ?? "?"}`, line, mark, text: `${g.day} ${g.away ? "at" : "vs"} ${g.opponent ?? "unknown"}`, say, read: say.replace(/^plays [^·]+ · /, "") };
  });
  if (hc) {
    const day = from ? new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(new Date(`${from}T12:00:00Z`)) : null;
    cols.push({ key: "handover", at: st.expectedIfHeld, handover: { playerId: hc.playerId, name: hc.name }, day: day ?? "Then", where: lastName(hc.name), line: null, mark: null, text: `${day ? `From ${day}` : "Then"}, ${hc.name}`, say: "takes the slot", read: "takes the slot" });
  }

  const scored = ends.filter((y) => y > 0);
  const vals = [x, ...scored, ...cols.map((c) => c.line ?? c.at)].filter(fin);
  const lo = Math.max(0, Math.floor((Math.min(...vals) - 1) / 10) * 10);
  const hi = Math.max(lo + 20, Math.ceil((Math.max(...vals) + 1) / 10) * 10);
  const y0 = 9;
  const y1 = H - 9;
  const ppp = (y1 - y0) / (hi - lo);
  const y = (v) => r1(Math.min(y1, Math.max(y0, y1 - (v - lo) * ppp)));

  const span = cols.length ? Math.max(hc ? 92 : 76, Math.min(188, cols.length * 56)) : 0;
  const colW = cols.length ? span / cols.length : 0;
  const placed = cols.map((c, i) => {
    const lineY = c.line == null ? null : y(c.line);
    // a lock score just under the violet line carries its label below the step, clear of it
    return { ...c, x0: r1(X0 + i * colW), x1: r1(X0 + (i + 1) * colW), lineY, faceY: c.handover ? Math.min(y1 - 16, Math.max(y0 + 16, y(fin(c.at) ? c.at : x))) : null, labelBelow: lineY != null && lineY - y(x) >= 0 && lineY - y(x) < 18 };
  });
  const endsX = cols.length ? X0 + span + 16 : X0;

  // bins are cut at the score itself, so no dot straddles the line it is read against
  const pack = (r) => {
    const bin = BINS.find((b) => b * ppp >= 2 * r + 0.6) ?? BINS.at(-1);
    const bins = new Map();
    for (const v of scored) {
      const k = v === x ? "tie" : v > x ? Math.floor((v - x) / bin) : -1 - Math.floor((x - v) / bin);
      bins.set(k, [...(bins.get(k) ?? []), v]);
    }
    // endings equal to the score sit on the line, past the rows just above and below it
    const beside = bins.has("tie") ? Math.max(bins.get(0)?.length ?? 0, bins.get(-1)?.length ?? 0) : 0;
    const most = Math.max(1, beside + (bins.get("tie")?.length ?? 0), ...[...bins.values()].map((b) => b.length));
    return { r, bin, bins, beside, most, room: (W - 4 - endsX - 2 * r) / Math.max(1, most - 1) };
  };
  // the largest dots whose longest row fits beside the games; crowded rows overlap only at the smallest
  const { r: R, bin, bins, beside, most, room } = [7.5, 6.5, 5.5, 4.5].map(pack).find((p) => p.most === 1 || p.room >= 2 * p.r + 1.4) ?? pack(4.5);
  const pitch = most > 1 ? Math.min(2 * R + 2, room) : 0;
  const dots = [...bins].flatMap(([k, vs]) => vs.map((v, j) => ({ cx: r1(endsX + R + (j + (k === "tie" ? beside : 0)) * pitch), cy: y(k === "tie" ? x : x + (k + 0.5) * bin), up: v > x })));

  const above = ends.filter((v) => v > x).length;
  const none = ends.length - scored.length;
  const even = scored.filter((v) => v === x).length;
  const below = scored.length - above - even;
  const ticks = [];
  const step = hi - lo > 50 ? 20 : 10;
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) if (Math.abs(y(v) - y(x)) > 11) ticks.push({ value: v, y: y(v) });
  const subject = hc ? `the slot, which passes to ${hc.name}` : card.name;
  return {
    W,
    H,
    x: { value: x, y: y(x), text: fmt(x) },
    plot: { x0: X0, x1: W - 2, y0, y1 },
    r: R,
    ticks,
    cols: placed,
    hasLines: placed.some((c) => c.line != null),
    ends: { x0: r1(endsX), dots, above, even, below, none, of: ends.length },
    odds: oddsText(ends, x, st.heldEnds),
    alt: `If you hold ${subject}: ${above} of ${ends.length} equally likely endings beat ${fmt(x)}${even ? `; equal to it: ${even}` : ""}; below it: ${below}${none ? `; no score: ${none}` : ""}. ${placed.map((c) => `${c.text}: ${c.say}.`).join(" ")}`,
  };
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

/**
 * The Week tab (D264): which nights can still change each slot, and what score is enough. Slots in
 * order, only the nights left, and per game the score worth locking at (lockLines). An Out listing
 * covers his next game only, so it takes that one game off and leaves the rest standing.
 */
import { fmt, lockLineView, remainingGames } from "./view.js";
import { lastName } from "./holdView.js";

const NOT_PLAYING = /^(out|suspended|inactive|doubtful)/i;
/** Points a bench player must add over the slot before he is named. A guess: no cut-off is measured. */
export const SUB_MIN_GAIN = 3;

const dayNum = (date) => String(Number(date.slice(8)));

/**
 * Best free bench player per open slot, each named once, at the slot he adds most to. A slot with a
 * score on the table follows its call (card.reuse), so this tab and the call never name two answers.
 */
function subsFor(desk) {
  const calls = new Map((desk.slots || []).map((s) => [s.index, (desk.cards || []).find((c) => c.playerId === s.playerId)?.reuse]).filter(([, r]) => r));
  const all = Object.entries(desk.slotBench || {}).flatMap(([slot, b]) =>
    (calls.has(Number(slot)) ? [] : b.options || []).filter((o) => o.vsOccupant >= SUB_MIN_GAIN && !o.elsewhere && !NOT_PLAYING.test(o.status ?? "")).map((o) => ({ slot: Number(slot), playerId: o.playerId, name: o.name, gain: o.vsOccupant })),
  );
  const out = new Map();
  const used = new Set();
  for (const [slot, r] of calls) {
    const t = r.verdict === "reuse" ? r.by ?? r.takers?.[0] : null;
    if (!t) continue;
    out.set(slot, { slot, playerId: t.playerId, name: t.name, gain: r.gain, net: true });
    used.add(t.playerId);
  }
  for (const s of all.sort((a, b) => b.gain - a.gain)) {
    if (out.has(s.slot) || used.has(s.playerId)) continue;
    out.set(s.slot, s);
    used.add(s.playerId);
  }
  return out;
}

function rowOf(card, nights, { slot = null, sub = null } = {}) {
  const status = card.injury?.status ?? null;
  const left = remainingGames(card);
  const locked = card.lockState?.state === "locked";
  // no lock score until the game he is in ends
  const inGame = (card.weekGames || []).some((g) => g.status === "in_game");
  const lines = new Map((lockLineView(card)?.rows || []).map((l) => [l.date, l]));
  const cells = nights.map((n) => {
    const i = left.findIndex((g) => g.date === n.date);
    if (i < 0) return { date: n.date, game: false, sr: `${n.day}: no game` };
    const g = left[i];
    const out = i === 0 && NOT_PLAYING.test(status ?? "");
    const last = i === left.length - 1;
    const l = lines.get(n.date);
    // the last game has no score to reach: whatever he posts stands
    const line = !out && !locked && l && !l.out && !l.last ? l.text : null;
    const say = out ? `listed ${status}` : line ? `lock at ${line.replace("+", " or more")}` : last && slot ? "his last game" : null;
    return { date: n.date, game: true, opponent: g.opponent ?? "?", away: g.away, out, last, line, sr: `${n.day} ${g.away ? "at" : "vs"} ${g.opponent ?? "unknown"}${say ? `, ${say}` : ""}` };
  });
  const live = cells.filter((c) => c.game && !c.out).length;
  return { playerId: card.playerId, name: card.name, short: lastName(card.name), slot, score: slot && card.banked != null ? fmt(card.banked) : null, locked, inGame, status, cells, live, sub: sub ? { playerId: sub.playerId, name: lastName(sub.name), gain: fmt(sub.gain), net: !!sub.net } : null };
}

/** -> { nights: [{ date, day, label, today, playing }], rows, bench } or null outside a week. */
export function weekPlan(desk) {
  if (desk?.status !== "in_season" || !desk.cards?.length) return null;
  const dates = [...new Set(desk.cards.flatMap((c) => remainingGames(c).map((g) => g.date)))].sort();
  const dayOf = new Map(desk.cards.flatMap((c) => remainingGames(c).map((g) => [g.date, g.day])));
  const nights = dates.map((date) => ({ date, day: dayOf.get(date), label: dayNum(date), today: date === desk.today }));
  const byId = new Map(desk.cards.map((c) => [c.playerId, c]));
  const subs = subsFor(desk);
  const rows = (desk.slots || []).map((s) => {
    const c = s.playerId ? byId.get(s.playerId) : null;
    if (c) return rowOf(c, nights, { slot: s.label, sub: subs.get(s.index) ?? null });
    const sub = subs.get(s.index);
    return { playerId: null, name: "Empty slot", short: "Empty", slot: s.label, score: null, locked: false, status: null, cells: nights.map((n) => ({ date: n.date, game: false, sr: `${n.day}: no game` })), live: 0, sub: sub ? { playerId: sub.playerId, name: lastName(sub.name), gain: fmt(sub.gain), net: !!sub.net } : null };
  });
  const bench = desk.cards
    .filter((c) => c.role !== "starter")
    .map((c) => rowOf(c, nights))
    .sort((a, b) => b.live - a.live || (byId.get(b.playerId).seasonAverage?.mean ?? 0) - (byId.get(a.playerId).seasonAverage?.mean ?? 0) || a.name.localeCompare(b.name));
  // who can still use the night: not already locked, not listed out for that game
  const playing = (list, i) => list.filter((r) => !r.locked && r.cells[i].game && !r.cells[i].out).length;
  return { nights: nights.map((n, i) => ({ ...n, playing: playing([...rows, ...bench], i) })), rows, bench, benchPlaying: nights.map((_, i) => playing(bench, i)) };
}

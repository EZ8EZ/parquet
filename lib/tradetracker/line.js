/**
 * WHO IS AHEAD, THEN AND SINCE (D282). Pure: price lists in, one line per trade out.
 *
 * A team's NET is what it got minus what it gave, at one set of prices, so a two-team and a three-team
 * trade read the same way and every trade's nets add to zero. Each trade is priced at the prices of the
 * season it was made in, at each season's since, and today's, as if everyone had kept what they got.
 *
 * Every point uses the same price: a player's place in Sleeper's draft order that season (dynasty and redraft
 * blended, D116) on the app's value curve. The app's live value adds age, injuries and production, which
 * no past season has, so using it for today alone would invent a swing. A pick is worth its round's going
 * price until its draft, then the player it became; one with no player on record keeps the round's price, so a
 * gap in the record never reads as a swing. No date uses whose pick it is, because past seasons cannot.
 */
import { baseAtRank, pickValue } from "../valuation/index.js";
import { SMALL } from "./board.js";
import { easternDay, tradeSides } from "./track.js";

/** A gap is called even below this share of everything that moved, or below SMALL points (a bench player). */
const EVEN_SHARE = 0.05;

/** Who is ahead at point i: the top net, or nobody when it is too small to mean anything. */
export function aheadAt({ sides, assets }, i) {
  const top = [...sides].sort((a, b) => b.net[i] - a.net[i])[0];
  const by = Math.max(0, top?.net[i] ?? 0);
  const moved = assets.reduce((s, a) => s + a.values[i], 0);
  return by >= SMALL && by > EVEN_SHARE * moved ? { rosterId: top.rosterId, by } : { rosterId: null, by: 0 };
}

/** An ordered id list as id -> rank. */
export const ranksOf = (ids) => new Map((ids || []).map((id, i) => [String(id), i + 1]));

/** The newest weekly list saved on or before the day a trade was made, at most ten days old; else null. */
export function listOn(weeks, ms) {
  const day = easternDay(ms);
  const hit = (weeks || []).filter((w) => w.day <= day).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  return hit && (Date.parse(day) - Date.parse(hit.day)) / 864e5 <= 10 ? hit : null;
}

/**
 * ctx: { season (current), teams, past: { [season]: ids }, weeks: [{ season, day, ids }] of any season, now: ids,
 *        pickPlayer(pick) -> { playerId } | null, spent(season),
 *        playerName(pid), pickLabel(pick) }
 * -> { points: [{ key, season, ids, dated }] (dated: priced off a week saved by the day itself), skipped: [{ season, name }],
 *      hasThen, assets: [{ from, to, name, became, values }],
 *      sides: [{ rosterId, net: number[] }], size, then, now, swing: { rosterId, by }, flipped }
 */
export function tradeLine(t, ctx) {
  const at = t.statusUpdated || t.created || 0;
  const made = Number(t.season);
  const cur = Number(ctx.season);
  const week = listOn(ctx.weeks, at)?.ids;
  const saved = week ?? (made < cur ? ctx.past[made] : null);
  let points = [];
  if (saved) points.push({ key: "then", season: made, ids: saved, dated: !!week });
  for (let y = made + 1; y < cur; y++) if (ctx.past[y]) points.push({ key: String(y), season: y, ids: ctx.past[y] });
  points.push({ key: "now", season: cur, ids: ctx.now });
  points = points.map((p) => ({ ...p, ranks: ranksOf(p.ids) }));

  // Sleeper leaves a player out of a season he is expected to miss. Listed before (or drafted) and again
  // after, he was hurt, not worthless: that season is left off the line rather than priced at nothing.
  // Only for a player worth something in another season; a bench player's gap moves no line.
  const became = (t.draftPicks || []).map((pk) => ({ y: Number(pk.season), pid: ctx.pickPlayer({ season: String(pk.season), round: pk.round, originalRoster: pk.rosterId })?.playerId }));
  const worth = (pid) => Math.max(0, ...points.map((p) => (p.ranks.has(String(pid)) ? baseAtRank(p.ranks.get(String(pid))) : 0)));
  const hurt = (pid, i, known) => worth(pid) >= 2 * SMALL && !points[i].ranks.has(String(pid)) && known && points.slice(i + 1).some((p) => p.ranks.has(String(pid)));
  const listedBefore = (pid, y) => Object.entries(ctx.past).some(([s, ids]) => Number(s) < y && ids.includes(String(pid)));
  const skipped = [];
  points = points.filter((p, i) => {
    if (p.key === "now") return true;
    const who = [...Object.keys(t.adds || {}).filter((pid) => hurt(pid, i, listedBefore(pid, p.season))), ...(p.key === "then" ? [] : became.filter((b) => b.pid && b.y <= p.season && hurt(b.pid, i, true)).map((b) => b.pid))][0];
    if (who) skipped.push({ season: p.season, name: ctx.playerName(who) });
    return !who;
  });

  const price = (p, pid) => {
    const rank = p.ranks.get(String(pid));
    return rank ? baseAtRank(rank) : 0;
  };
  const assets = [];
  for (const [pid, to] of Object.entries(t.adds || {})) {
    assets.push({ kind: "player", from: t.drops?.[pid] ?? null, to, name: ctx.playerName(pid) ?? "Unknown player", became: null, values: points.map((p) => Math.round(price(p, pid))) });
  }
  for (const pk of t.draftPicks || []) {
    const pick = { season: String(pk.season), round: pk.round, originalRoster: pk.rosterId };
    const got = ctx.pickPlayer(pick);
    const y = Number(pk.season);
    const values = points.map((p) => {
      // a traded pick is an unused one, even in a draft already under way (these run for weeks)
      const drafted = p.key !== "then" && y <= p.season;
      if (drafted && got) return Math.round(price(p, got.playerId));
      return Math.round(pickValue(pk.round, Math.max(0, y - p.season), { teams: ctx.teams, season: pick.season }));
    });
    assets.push({ kind: "pick", from: pk.previousOwnerId ?? null, to: pk.ownerId, name: ctx.pickLabel(pick), pick, became: got ? (ctx.playerName(got.playerId) ?? null) : null, unknown: !got && ctx.spent(pick.season), values });
  }
  const sides = tradeSides(t).map(({ rosterId }) => ({
    rosterId,
    net: points.map((_, i) => assets.reduce((s, a) => s + (a.to === rosterId ? a.values[i] : 0) - (a.from === rosterId ? a.values[i] : 0), 0)),
  }));
  const hasThen = points[0].key === "then";
  const last = points.length - 1;
  // the team whose side of it rose most since the day
  const up = [...sides].sort((a, b) => b.net[last] - b.net[0] - (a.net[last] - a.net[0]))[0];
  const now = aheadAt({ sides, assets }, last);
  const then = hasThen ? aheadAt({ sides, assets }, 0) : null;
  return {
    points: points.map(({ key, season, ids, dated }) => ({ key, season, ids, dated: !!dated })),
    skipped,
    hasThen,
    assets,
    sides,
    size: assets.reduce((s, a) => s + a.values[0], 0),
    now,
    then,
    swing: hasThen && up ? { rosterId: up.rosterId, by: up.net[last] - up.net[0] } : null,
    flipped: !!(then?.rosterId != null && now.rosterId != null && then.rosterId !== now.rosterId),
  };
}

/**
 * A gap in words: the player priced nearest to it, not one of the traded ones. Null for a gap below
 * what the 150th player costs, where a name says nothing.
 */
export function aboutOne(by, ids, nameOf, not = new Set()) {
  if (!(by >= baseAtRank(150))) return null;
  let best = null;
  ids.slice(0, 150).forEach((id, i) => {
    const off = Math.abs(baseAtRank(i + 1) - by);
    if (!not.has(String(id)) && nameOf(id) && (!best || off < best.off)) best = { off, name: nameOf(id), value: baseAtRank(i + 1) };
  });
  // past the dearest player, or between two far apart, no one player is "about" it
  return best && best.off <= 0.15 * by ? best.name : null;
}

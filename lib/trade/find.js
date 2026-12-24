/**
 * FIND A DEAL (D272). Every swap of one or two players for one or two of theirs that is close on price, with
 * every team, that adds points to my lineup this season. Pure; runs on the phone, on the
 * trade page's own daily file and model (shape.js), so a deal opens on the desk with the same numbers.
 *
 * This season only. Replayed over 2022 to 2025, these picks brought what they said (6.8 points a week for
 * 6.0); the same search for later seasons was no better than a coin flip. The other side needs a plain
 * reason to listen: its own lineup gains too, or it gets younger. Picks stay out: the model counts one as its
 * round's average whoever owes it, and a search would live off that.
 *
 * Two passes, because the model is too slow for every pair: a quick look (best seven of each player's
 * average) picks the deals worth a full one.
 */
import { priceSplit } from "./desk.js";
import { EVEN } from "./shape.js";

/** Near even on price: neither side gets more than this share, in percent. */
export const FAIR = 55;
/** Full looks a team. */
const LOOKS = 12;
/** A second player worth less than this share of his side is padding: the deal is as good without him. */
const PADDING = 0.08;
const YOUNGER = 1;

const sum = (xs) => xs.reduce((s, x) => s + x, 0);
const worth = (players) => sum(players.map((p) => p.value));
/** Average age, a dearer player counting for more. */
const ageOf = (players) => sum(players.map((p) => (p.age ?? 26) * p.value)) / worth(players);

/** One or two of these players, cheapest side first. */
export function sides(players) {
  const out = players.map((p) => [p]);
  for (let i = 0; i < players.length; i++) for (let k = i + 1; k < players.length; k++) out.push([players[i], players[k]]);
  return out
    .map((side) => ({ side, value: worth(side) }))
    .filter((s) => s.side.length === 1 || Math.min(...s.side.map((p) => p.value)) >= PADDING * s.value)
    .sort((a, b) => a.value - b.value);
}

/**
 * The best deals with one team, each with a full look. `keep`: ids of mine never offered.
 * players: [{ id, value, age, ownerRosterId, ... }]
 * -> { checked, deals: [{ give, get, partner, you, them, gain, fit, share, younger }] }; you and them are shape.js sides.
 */
export function dealsWith({ reader, players, me, partner, keep = new Set() }) {
  const owned = (id) => players.filter((p) => p.ownerRosterId === id);
  const priced = (list) => list.filter((p) => p.value > 0 && reader.weekPoints(p.id) != null);
  const [mine, theirs] = [owned(me), owned(partner)];
  const [quickMe, quickThem] = [reader.quick(mine.map((p) => p.id)), reader.quick(theirs.map((p) => p.id))];
  const gets = sides(priced(theirs));
  const ids = (list) => list.map((p) => p.id);
  const found = [];
  let checked = 0;
  let from = 0;
  for (const s of sides(priced(mine).filter((p) => !keep.has(p.id)))) {
    while (from < gets.length && gets[from].value < (s.value * (100 - FAIR)) / FAIR) from++;
    for (let i = from; i < gets.length && gets[i].value <= (s.value * FAIR) / (100 - FAIR); i++) {
      checked++;
      const [give, get] = [s.side, gets[i].side];
      const quick = quickMe(ids(give), ids(get));
      if (quick < EVEN) continue;
      const younger = ageOf(get) - ageOf(give);
      if (younger < YOUNGER && quickThem(ids(get), ids(give)) < EVEN) continue;
      found.push({ give, get, partner, younger, quick });
    }
  }
  const deals = [];
  for (const d of varied(found, { by: "quick", most: LOOKS, each: 3, team: LOOKS })) {
    const you = reader.side({ rosterId: me, roster: ids(mine), out: ids(d.give), into: ids(d.get) });
    const them = reader.side({ rosterId: partner, roster: ids(theirs), out: ids(d.get), into: ids(d.give) });
    if (!you || !them || you.now.points < EVEN || (d.younger < YOUNGER && them.now.points < EVEN)) continue;
    deals.push({ give: d.give, get: d.get, partner, younger: d.younger, you, them, gain: you.now.points, fit: fit(you, them, you.now.points), share: priceSplit(worth(d.give), worth(d.get)).mine });
  }
  return { checked, deals };
}

/**
 * What orders the list: my title chance gained less theirs lost, so a deal that costs a contender its season
 * falls behind one that costs the other team little. With no title chance of my own, the points.
 */
function fit(you, them, gain) {
  const moved = (s) => s.now.title.to - s.now.title.from;
  return you.now.title.from >= 0.01 ? moved(you) + moved(them) : gain / 1000;
}

/** Best first, and not one idea ten times: a player is in at most `each` deals, a team in `team`. */
export function varied(deals, { by = "fit", most = 8, each = 2, team = 2 } = {}) {
  const used = new Map();
  const out = [];
  for (const d of [...deals].sort((a, b) => b[by] - a[by])) {
    const ids = [...d.give, ...d.get].map((p) => p.id);
    const seen = `team ${d.partner}`;
    if (ids.some((k) => (used.get(k) ?? 0) >= each) || (used.get(seen) ?? 0) >= team) continue;
    for (const k of [...ids, seen]) used.set(k, (used.get(k) ?? 0) + 1);
    out.push(d);
    if (out.length === most) break;
  }
  return out;
}

/** Why they might listen, as a fact. */
export function reasonOf({ them, younger }) {
  const years = Math.round(younger);
  const age = younger >= YOUNGER ? `They get ${years} ${years === 1 ? "year" : "years"} younger` : null;
  return them.now.points >= EVEN ? (age ? `${age} and gain too` : "Their lineup gains too") : age;
}

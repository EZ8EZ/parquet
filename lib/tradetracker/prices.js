/**
 * THE PRICE LISTS THE TRADE LINE READS (D282): finished seasons from the repo (pastPrices.json, made by
 * scripts/trade/make-prices.mjs), this season week by week from the data branch (trades/prices.json, the
 * Numbers job), and today's from the corpus. A missing weekly file means no price from the day of this
 * season's trades, never an error.
 */
import past from "./pastPrices.json";
import { providerName } from "../providers/index.js";
import { DYNASTY_WEIGHT } from "../valuation/market.js";

const URL_ = process.env.PARQUET_PRICES_URL || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/trades/prices.json";
const TOP = 450;
const listed = (v) => v > 0 && v < 999;

/** Today's ids by price, the order pastPrices.json is in; Sleeper's own ranking where there is no market (the sample league). */
export function priceOrder(players) {
  const all = [...players];
  const keyed = all.filter((p) => listed(p.dynastyAdp)).map((p) => [p.playerId, listed(p.redraftAdp) ? Math.exp(DYNASTY_WEIGHT * Math.log(p.dynastyAdp) + (1 - DYNASTY_WEIGHT) * Math.log(p.redraftAdp)) : p.dynastyAdp]);
  const rows = keyed.length ? keyed : all.filter((p) => listed(p.searchRank)).map((p) => [p.playerId, p.searchRank]);
  return rows.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).slice(0, TOP).map(([id]) => id);
}

/** The sample league's past: today's order with every player moved by an amount fixed by his id and the season. */
function sampleLists(now, season) {
  const shake = (y) => now.map((id, i) => [id, i + 1 + (((Number(id) * 7919 + Number(id).toString().length * 31 + y * 104729) % 41) - 20)]).sort((a, b) => a[1] - b[1]).map(([id]) => id);
  const lists = Object.fromEntries([4, 3, 2, 1].map((k) => [season - k, shake(season - k)]));
  const weeks = Array.from({ length: 30 }, (_, i) => ({ day: new Date(Date.UTC(season, 7, 1) + i * 7 * 864e5).toISOString().slice(0, 10), ids: shake(season) }));
  return { past: lists, weeks, now };
}

async function savedWeeks() {
  try {
    const res = await fetch(URL_, { signal: AbortSignal.timeout(5_000), next: { revalidate: 3600 } });
    const file = res.ok ? await res.json() : null;
    return (Array.isArray(file?.weeks) ? file.weeks : []).filter((w) => w?.season && /^\d{4}-\d\d-\d\d$/.test(w.day) && Array.isArray(w.ids));
  } catch {
    return [];
  }
}

/** @param {import('../history.js').LeagueHistory} h */
export async function loadPrices(h) {
  const season = Number(h.currentLeague.season);
  const now = priceOrder(h.players.values());
  if (providerName() === "fixture") return sampleLists(now, season);
  const weeks = await savedWeeks();
  // a finished season not yet in the repo's file: its last saved week stands in
  const lists = { ...Object.fromEntries(weeks.filter((w) => Number(w.season) < season).map((w) => [w.season, w.ids])), ...past };
  return { past: lists, weeks, now };
}

#!/usr/bin/env node
/**
 * The price lists behind the trade tracker's line (D282): player ids by price, dearest first, from
 * Sleeper's own draft positions.
 *
 *   node scripts/trade/make-prices.mjs                 finished seasons -> lib/tradetracker/pastPrices.json,
 *                                                      by hand once a season ends (with make-past.mjs)
 *   node scripts/trade/make-prices.mjs --week <out> [kept]   the daily job: the kept file with today's list
 *                                                      added when the newest is a week old. Sleeper overwrites
 *                                                      this season's prices, so a week not saved is gone.
 */
import fs from "node:fs";
import { byPrice } from "./shape-model.mjs";

const V1 = "https://api.sleeper.app/v1";
const LEAGUE = process.env.SLEEPER_LEAGUE_ID || "1347007735815766016";
const FIRST = 2022; // the league's first season
const TOP = 450;
const get = async (u) => {
  const r = await fetch(u, { signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`${r.status} ${u}`);
  return r.json();
};
const listFor = async (y) => {
  const ids = byPrice(await get(`${V1}/projections/nba/regular/${y}`)).slice(0, TOP);
  if (ids.length < 250) throw new Error(`only ${ids.length} priced players for ${y}`);
  return ids;
};
const season = Number((await get(`${V1}/league/${LEAGUE}`)).season);

if (process.argv[2] === "--week") {
  // the job hands over the branch's own copy, so a bad download can never start the history again
  const kept = process.argv[4] ? JSON.parse(fs.readFileSync(process.argv[4], "utf8")) : { weeks: [] };
  if (!Array.isArray(kept.weeks)) throw new Error("the kept prices file has no weeks");
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  const newest = kept.weeks.at(-1)?.day;
  if (!newest || (Date.parse(day) - Date.parse(newest)) / 864e5 >= 7) kept.weeks.push({ season: String(season), day, ids: await listFor(season) });
  fs.writeFileSync(process.argv[3], `${JSON.stringify(kept).replaceAll("},{", "},\n{")}\n`);
  console.log(`prices: ${kept.weeks.length} weeks, newest ${kept.weeks.at(-1).day}`);
} else {
  const out = {};
  for (let y = FIRST; y < season; y++) out[y] = await listFor(y);
  fs.writeFileSync(new URL("../../lib/tradetracker/pastPrices.json", import.meta.url), `${JSON.stringify(out).replaceAll("],", "],\n")}\n`);
  console.log(`past prices: ${Object.keys(out).join(", ")}`);
}

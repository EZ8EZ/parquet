#!/usr/bin/env node
/**
 * What players once priced and aged like this went on to do (D269): the record the trade page's later
 * seasons are drawn from. Written to scripts/trade/past.json, once a year when a season ends.
 *
 *   node scripts/trade/make-past.mjs
 *
 * players  [season index, price rank that autumn, age that autumn, positions, then points and share of
 *          weeks played for one, two and three seasons later (null: not finished yet)]
 * picks    by round: the same for everyone this league drafted there, from his first season on
 * firsts   first-rounders by where they went, early (picks 1 to 6, the lottery) and late (7 to 14): each
 *          rookie class since FIRST in its own market's order, as the league has only drafted three (D275)
 * Price is Sleeper's own draft position, dynasty and redraft blended as the app's market price is. Points are
 * this league's scoring a game plus 5 for choosing the best game of the week. That is an allowance (measured
 * later, about 3.8); it stays because the shrink factors in lib/trade/shape.js were fitted with it.
 */
import fs from "node:fs";
import { maskOf } from "../../lib/trade/shape.js";
import { byPrice } from "./shape-model.mjs";

const V1 = "https://api.sleeper.app/v1";
const LEAGUE = process.env.SLEEPER_LEAGUE_ID || "1347007735815766016";
const FIRST = 2020;
const LOCK_PREMIUM = 5;
const FULL_SEASON = 72;
const j = async (u) => {
  const r = await fetch(u, { signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`${r.status} ${u}`);
  return r.json();
};
const league = await j(`${V1}/league/${LEAGUE}`);
const last = Number(league.season) - 1;
const seasons = Array.from({ length: last - FIRST + 1 }, (_, i) => FIRST + i);
const people = await j(`${V1}/players/nba`);
const [stats, prices] = await Promise.all(["stats", "projections"].map((kind) => Promise.all(seasons.map((y) => j(`${V1}/${kind}/nba/regular/${y}`)))));
const did = stats.map((s) => new Map(Object.entries(s).filter(([, v]) => v?.gp).map(([id, v]) => [id, { points: Object.keys(league.scoring_settings).reduce((t, k) => t + league.scoring_settings[k] * (v[k] || 0), 0) / v.gp + LOCK_PREMIUM, share: Math.min(1, v.gp / FULL_SEASON) }])));
const outcome = (id, season) => (season > last ? null : (did[season - FIRST].get(id) ?? { points: 0, share: 0 }));
const pairs = (o) => (o ? [Math.round(o.points * 10) / 10, Math.round(o.share * 100) / 100] : [null, null]);

const players = [];
seasons.forEach((y, i) => {
  byPrice(prices[i]).slice(0, 300).forEach((id, k) => {
    const born = people[id]?.birth_date;
    if (!born || y >= last) return;
    const age = Math.round(((Date.parse(`${y}-10-15`) - Date.parse(born)) / 3.15576e10) * 10) / 10;
    players.push([id, y, k + 1, age, ...[1, 2, 3].flatMap((h) => pairs(outcome(id, y + h)))]);
  });
});

const picks = { 1: [], 2: [], 3: [] };
for (let id = league.previous_league_id; id && id !== "0"; ) {
  const past = await j(`${V1}/league/${id}`);
  for (const d of await j(`${V1}/league/${id}/drafts`)) {
    if (d.status !== "complete" || d.settings?.rounds > 5) continue; // the startup draft is not a rookie draft
    for (const p of await j(`${V1}/draft/${d.draft_id}/picks`)) {
      if (!picks[p.round]) continue;
      const pid = String(p.player_id);
      picks[p.round].push([maskOf(people[pid]?.fantasy_positions), ...[0, 1, 2].flatMap((t) => pairs(outcome(pid, Number(d.season) + t)))]);
    }
  }
  id = past.previous_league_id;
}
const EARLY = 6, TEAMS = 14;
const firsts = { early: [], late: [] };
// a class is everyone young with a price and no NBA game before that season
const before = await j(`${V1}/stats/nba/regular/${FIRST - 1}`);
const played = new Set(Object.keys(before).filter((id) => before[id]?.gp));
seasons.forEach((y, i) => {
  const young = (id) => Date.parse(`${y}-10-15`) - Date.parse(people[id]?.birth_date) < 23.5 * 3.15576e10;
  byPrice(prices[i])
    .filter((id) => !played.has(id) && young(id))
    .slice(0, TEAMS)
    .forEach((id, k) => firsts[k < EARLY ? "early" : "late"].push([maskOf(people[id].fantasy_positions), ...[0, 1, 2].flatMap((t) => pairs(outcome(id, y + t)))]));
  for (const id of did[i].keys()) played.add(id);
});

const file = { from: FIRST, through: last, players, picks, firsts };
fs.writeFileSync(new URL("./past.json", import.meta.url), `${JSON.stringify(file).replaceAll("],[", "],\n[")}\n`);
console.log(`past: ${players.length} player seasons ${FIRST} to ${last - 1}, results through ${last}; drafted by round ${[1, 2, 3].map((r) => picks[r].length).join(", ")}`);

#!/usr/bin/env node
/**
 * How soft each opponent is, and how fast (D268; lib/lockin/matchups.js has the method). Written by the
 * daily Numbers job to numbers/matchups.json on the data branch.
 *
 *   node scripts/numbers/make-matchups.mjs <file>
 */
import fs from "node:fs";
import { buildMatchups, matchupsProblem } from "../../lib/lockin/matchups.js";

const API = "https://api.sleeper.app";
const LEAGUE = process.env.SLEEPER_LEAGUE_ID || "1347007735815766016";
const j = async (u) => {
  const r = await fetch(u, { signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`${r.status} ${u}`);
  return r.json();
};

const out = process.argv[2];
if (!out) throw new Error("usage: make-matchups.mjs <file>");
const league = await j(`${API}/v1/league/${LEAGUE}`);
const season = String(league.season);
const games = (await j(`${API}/schedule/nba/regular/${season}`)).filter((g) => g.status === "complete");
const weeks = [...new Set(games.map((g) => g.week))].filter(Number.isFinite).sort((a, b) => a - b);
const rows = (await Promise.all(weeks.map((w) => j(`${API}/stats/nba/${season}/${w}?season_type=regular&position[]=TEAM`)))).flat();
const { teams } = buildMatchups(rows, { complete: new Set(games.map((g) => g.game_id)), scoring: league.scoring_settings });
const file = { season, asOf: new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date()), teams };
const problem = matchupsProblem(file, season);
if (problem) throw new Error(`matchups rejected: ${problem}`);
fs.writeFileSync(out, `${JSON.stringify(file)}\n`);
const by = Object.entries(teams).sort((a, b) => a[1].rank - b[1].rank).map(([t]) => t);
console.log(`matchups ${file.asOf}: ${games.length} games; toughest ${by.slice(0, 5).join(" ")}; softest ${by.slice(-5).join(" ")}`);

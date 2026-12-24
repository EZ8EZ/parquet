#!/usr/bin/env node
/**
 * The trade page's daily file (D269): every rostered player's rest of season and next three, each team's
 * title odds against its weekly points, and what picks have become. Written by the daily Numbers job to
 * numbers/trade.json on the data branch; the page does the rest on the phone (lib/trade/shape.js).
 *
 *   node --import ./scripts/odds/next-loader.mjs scripts/trade/make-shape.mjs <file>
 */
import fs from "node:fs";
import { liveRosterStrength, todayET } from "../odds/live-roster.mjs";
import { ROSTER_FIT } from "../../lib/odds/rosterFit.data.js";
import { loadBoard } from "../../lib/odds/board.js";
import { MODEL, nextGameDistribution, reservationValues } from "../../lib/lockin/model.js";
import { FINISH_HOLDS, maskOf, pack, shapeProblem } from "../../lib/trade/shape.js";
import { byPrice, closest, project, titleCurves } from "./shape-model.mjs";

const V1 = "https://api.sleeper.app/v1";
const LEAGUE = process.env.SLEEPER_LEAGUE_ID || "1347007735815766016";
const GRID = [-30, -20, -10, -5, 0, 5, 10, 20, 30];
const out = process.argv[2];
if (!out) throw new Error("usage: make-shape.mjs <file>");
const j = async (u) => {
  const r = await fetch(u, { signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`${r.status} ${u}`);
  return r.json();
};
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const round = (x, n) => Math.round(x * 10 ** n) / 10 ** n;

const [league, rosters, state] = await Promise.all([j(`${V1}/league/${LEAGUE}`), j(`${V1}/league/${LEAGUE}/rosters`), j(`${V1}/state/nba`)]);
const season = String(league.season);
const regEnd = (league.settings.playoff_week_start ?? 21) - 1;
const week = Number(state.season === season ? state.week : regEnd + 1);
const asOf = todayET();
const live = await liveRosterStrength({ league, lineups: rosters.map((r) => ({ roster_id: r.roster_id, players: r.players || [] })), season, regEnd, streakTable: ROSTER_FIT.streakAvailability, asOf });
const { logOf, positions, availability, PLAYERS } = live.ctx;

// ---- players
const ranks = new Map(byPrice(await j(`${V1}/projections/nba/regular/${season}`)).map((id, i) => [id, i + 1]));
const past = JSON.parse(fs.readFileSync(new URL("./past.json", import.meta.url), "utf8"));
const LONG = { ...MODEL, halfLife: 40 };
/** What a slot banks over a three-game week at play rate q, waiting for a good game (scripts/numbers/make-numbers.mjs `fresh`). */
const threeGames = (r, q) => [1, 2, 3].reduce((v, i) => q * r[i] + (1 - q) * v, 0);
function restOfSeason(id) {
  const log = logOf(id).filter((g) => g.date < asOf);
  if (!log.some((g) => g.sp > 0)) return { points: 0, share: 0 };
  // his play rate inside weeks he plays at all, and the share of weeks that is
  const byWeek = {};
  for (const g of log.slice(-40)) (byWeek[`${g.season}|${g.week}`] ||= []).push(g.sp > 0 ? 1 : 0);
  const active = Object.values(byWeek).filter((w) => w.some(Boolean)).flat();
  const inWeek = Math.max(0.6, Math.min(1, (active.reduce((s, x) => s + x, 0) + 8.5) / (active.length + 10)));
  const share = Math.min(1, availability(id, log, asOf) / inWeek);
  const next = nextGameDistribution(log, asOf);
  const premium = threeGames(reservationValues(next.sample, inWeek).r, inWeek) - next.mean;
  const p = project({ form: next.mean, longRun: nextGameDistribution(log, asOf, LONG).mean, premium, share, rank: ranks.get(id) });
  // listed out with a return date: no more weeks than the games he can still play
  const inj = live.availability.out.find((x) => x.pid === id);
  return inj ? { ...p, share: Math.min(p.share, inj.q / 0.88) } : p;
}
const ageOf = (id) => {
  const born = PLAYERS[id]?.birth_date;
  return born ? (Date.parse(`${season}-10-15`) - Date.parse(born)) / 3.15576e10 : null;
};
const players = {};
for (const id of new Set(rosters.flatMap((r) => r.players || []).filter((p) => p && p !== "0"))) {
  const now = restOfSeason(id);
  players[id] = { m: maskOf(positions(id)), b: round(now.points, 1), a: round(now.share, 3), f: [1, 2, 3].map((h) => pack(closest(past.players, { id, rank: ranks.get(id), age: ageOf(id) }, h))) };
}
const picks = Object.fromEntries([1, 2, 3].map((r) => [r, [0, 1, 2].map((t) => pack(past.picks[r].filter((x) => x[1 + 2 * t] != null).map((x) => ({ points: x[1 + 2 * t], share: x[2 + 2 * t], mask: x[0] })))).filter(Boolean)]));

// ---- title odds, on the odds board's own team levels and spreads
const board = await loadBoard();
if (board.season !== season || !board.sos) throw new Error("the odds board has no team levels for this season");
const level = new Map(board.sos.teams.map((t) => [t.rosterId, t.mu]));
const teams = rosters.map((r) => ({ id: r.roster_id, mu: level.get(r.roster_id), wins: r.settings.wins + 0.5 * (r.settings.ties || 0), pf: r.settings.fpts + (r.settings.fpts_decimal || 0) / 100 }));
if (teams.some((t) => !Number.isFinite(t.mu))) throw new Error("a team has no level on the odds board");
const at = new Map(teams.map((t, i) => [t.id, i]));
const left = Array.from({ length: Math.max(0, regEnd - week + 1) }, (_, i) => week + i);
const pairs = (await Promise.all(left.map((w) => j(`${V1}/league/${LEAGUE}/matchups/${w}`)))).map((rows) => {
  const by = {};
  for (const x of rows) (by[x.matchup_id] ||= []).push(at.get(x.roster_id));
  return Object.values(by).filter((p) => p.length === 2);
});
const curves = titleCurves({ teams, pairs, sigma: board.method.weeklySigma, levelSd: board.method.strengthSd, grid: GRID });

// past the trade deadline no deal can change this season
const weeksLeft = week > (league.settings.trade_deadline || regEnd) ? 0 : left.length;
// D275: each team's chance of a first in the lottery, from the playoff odds above
const byYear = (list) => [0, 1, 2].map((t) => pack(list.filter((x) => x[1 + 2 * t] != null).map((x) => ({ points: x[1 + 2 * t], share: x[2 + 2 * t], mask: x[0] }))));
const miss = 1 - (league.settings.playoff_teams ?? 8) / teams.length;
const today = GRID.indexOf(0);
const chance = Object.fromEntries(teams.map((t) => [t.id, FINISH_HOLDS.map((w) => round(w * (1 - curves[t.id][1][today]) + (1 - w) * miss, 3))]));
const firsts = { early: byYear(past.firsts.early), late: byYear(past.firsts.late), chance };
const file = { season, asOf, weeksLeft, grid: GRID, curves, players, picks, firsts };
const problem = shapeProblem(file);
if (problem) throw new Error(`trade file rejected: ${problem}`);
fs.writeFileSync(out, `${JSON.stringify(file)}\n`);
const boardTitle = new Map(board.markets.find((m) => m.id === "champion").rows.map((r) => [r.rosterId, r.fair]));
const gap = mean(teams.map((t) => Math.abs(curves[t.id][0][4] - boardTitle.get(t.id))));
console.log(`trade shape ${asOf}: ${Object.keys(players).length} players, ${left.length} weeks left, title odds ${(100 * gap).toFixed(1)} points from the odds board on average`);

#!/usr/bin/env node
/**
 * The odds board (D145): bookmaker lines for two futures markets, priced from simulation and
 * written to lib/odds/board.data.js. Re-run on request; the page never computes odds itself.
 *
 *   node --import ./scripts/odds/next-loader.mjs scripts/odds/make-board.mjs
 *
 * 1. Win the championship (this season). Each team's weekly score ~ Normal(mu, sigma):
 *    mu = league mean + slope x (its points-for per game from the official standings - mean),
 *    the slope and the uncertainty of each team's level (drawn once per simulated season)
 *    fitted on 2022-2025 at the same number of weeks played; sigma the within-team weekly
 *    spread of banked points, pooled over 2022-2025 (lib/odds/weeklySigma.js, D151). When the
 *    roster-strength fit (lib/odds/rosterFit.data.js, scripts/odds/roster_backtest.mjs) beats
 *    points-for alone at this many weeks, mu also carries each roster's projected banked points
 *    (scripts/odds/live-roster.mjs: fresh logs, ESPN's injury feed; D150, D151):
 *      mu = mean + b_pf x (PF - mean) + b_R x (R - mean R).
 *    ROSTER=0 turns that off.
 *    Every week not yet started also carries its schedule (D179, lib/odds/schedule.js): each
 *    roster's projected banked points from its players' games that week against its average week,
 *    times the fitted coefficient (lib/odds/scheduleFit.data.js, scripts/odds/schedule_backtest.mjs).
 *    SCHEDULE=0 turns that off. The rest of the regular season is played on Sleeper's own schedule; standings by
 *    wins, then points for; the top 8 play a fixed bracket (1v8 and 4v5, 2v7 and 3v6) over
 *    three single weeks.
 * 2. Last franchise to win a championship (managers who have never won one). Each simulated
 *    run plays this season as above, then later seasons: title chance proportional to
 *    exp(alpha * s), s an AR(1) team strength (rho per year) starting from a blend of this
 *    season's strength and the roster's dynasty value (lib/roster.js leagueValueRanking, which
 *    is age-aware). A run ends when every remaining manager has a title; the last is the winner.
 *
 * 3. Who you've played, who's left (D187, lib/odds/sos.js): each team's schedule so far and left (the
 *    average mu of its opponents, each game counted) and its wins against expected, with each
 *    game's result where the official standings settle it. It reads the model; it prices nothing.
 *
 * Prices are fair (D148): the model's chance as American odds, no house margin, rounded to the
 * usual sportsbook steps (lib/odds/price.js). No wagers are taken, so a margin would only make
 * every team look likelier than the model thinks.
 *
 *   ... make-board.mjs --reprice   re-prices the board already written, without re-simulating
 *   ... make-board.mjs --json f    also writes the board to f as JSON (the weekly job, D164)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fairOdds, fmtOdds, impliedOf, offered } from "../../lib/odds/price.js";
import { seasonSpan } from "../../lib/odds/share.js";
import { weeklySigma } from "../../lib/odds/weeklySigma.js";
import { addToRecord, gradeWeek, lineWeek, priceGame } from "../../lib/odds/matchups.js";
import { scheduleShift, scheduleWeeks } from "../../lib/odds/schedule.js";
import { officialResults, pairsOf, scheduleStrength } from "../../lib/odds/sos.js";
import { seedCopies, standingsByGames } from "../../lib/lockin/standings.js";
import { chancesByHolder, firstPickOdds, firstRoundHolders, LOTTERY_TEAMS, LOTTERY_WEIGHTS } from "../../lib/draft/lottery.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "lib/odds/board.data.js");
const V1 = "https://api.sleeper.app/v1";
const LEAGUE = process.env.SLEEPER_LEAGUE_ID || "1347007735815766016";
const SIMS = Number(process.env.SIMS || 20000);
const CFG = {
  bracket: [[1, 8], [4, 5], [2, 7], [3, 6]], // Sleeper's fixed 8-team bracket, no reseeding
  rho: 0.6, // year-over-year persistence of team strength in a dynasty league
  alpha: 1.1, // title odds per unit of strength: a +1.5 sd team is ~4-5x a typical one
  blendNow: 0.5, // 2027 strength: half this season, half dynasty value
  pricing: "fair",
  maxSeasons: 600, // every run settles both long markets (D161)
};

/** Market titles in headline case (D163); the reprice path rewrites them too. */
const TITLES = {
  champion: (season) => `${seasonSpan(season)} Champion`,
  "top-seed": () => "No. 1 Seed",
  playoffs: () => "To Make the Playoffs",
  "last-to-win": () => "Last to Win a Title",
  "first-to-two": () => "First to Two Titles",
  "first-pick": () => "No. 1 Pick",
};

/** One market's rows priced fair, favourites first; `offered` as a book would (D162), and a No price for a two-way market. */
const priceRows = (rows, { twoWay = false } = {}) =>
  rows
    .map((r) => {
      const odds = fairOdds(r.fair);
      const no = twoWay ? { no: fmtOdds(fairOdds(1 - r.fair)) } : {};
      // two-way: both sides must be a line a book would post
      return { ...r, odds: fmtOdds(odds), implied: Math.round(impliedOf(odds) * 1000) / 1000, offered: offered(r.fair) && (!twoWay || offered(1 - r.fair)), ...no };
    })
    .sort((a, b) => b.fair - a.fair || a.team.localeCompare(b.team));
// --json <file>: also write the board as JSON, the file the weekly job keeps on the data branch (D164)
const JSON_OUT = process.argv.includes("--json") ? process.argv[process.argv.indexOf("--json") + 1] : null;
const writeBoard = (board) => {
  fs.writeFileSync(OUT, `// The odds board: written by scripts/odds/make-board.mjs (D145, D148). Do not edit by hand; re-run it.
export const ODDS_BOARD = ${JSON.stringify(board, null, 2)};
`);
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, `${JSON.stringify(board)}\n`);
  for (const mk of board.markets) {
    console.log(`\n${mk.title}`);
    for (const r of mk.rows) console.log(`  ${r.team.padEnd(24)} ${r.odds.padStart(7)}  model ${(r.fair * 100).toFixed(1)}%`);
  }
};
if (process.argv.includes("--reprice")) {
  const { ODDS_BOARD: old } = await import(`${OUT}?t=${Date.now()}`);
  const { overround: _o, ...method } = old.method;
  writeBoard({ ...old, markets: old.markets.map(({ overround: _x, show: _s, ...mk }) => ({ ...mk, title: TITLES[mk.id]?.(old.season) ?? mk.title, rows: priceRows(mk.rows, { twoWay: !!mk.twoWay }) })), method: { ...method, pricing: "fair" } });
  console.log(`\nRe-priced ${path.relative(ROOT, OUT)} (chances unchanged)`);
  process.exit(0);
}

const j = async (u) => {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`${r.status} ${u}`);
  return r.json();
};
// small seeded RNG so a re-run on the same data gives the same board
let seed = 20261130;
const rnd = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-12)) * Math.cos(2 * Math.PI * rnd());
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const sd = (a) => Math.sqrt(a.reduce((s, v) => s + (v - mean(a)) ** 2, 0) / Math.max(1, a.length - 1));

// ---------------------------------------------------------------- data
const [league, rosters, users, state] = await Promise.all([j(`${V1}/league/${LEAGUE}`), j(`${V1}/league/${LEAGUE}/rosters`), j(`${V1}/league/${LEAGUE}/users`), j(`${V1}/state/nba`)]);
const season = league.season;
const regEnd = (league.settings.playoff_week_start ?? 21) - 1;
const curWeek = Number(state.season === season ? state.week : regEnd + 1);
const teamOf = (rid) => {
  const r = rosters.find((x) => x.roster_id === rid);
  const u = users.find((x) => x.user_id === r?.owner_id);
  return { rosterId: rid, ownerId: r?.owner_id ?? null, team: u?.metadata?.team_name || u?.display_name || `Roster ${rid}`, manager: u?.display_name ?? null };
};
const teams = rosters.map((r) => teamOf(r.roster_id));
// only the pairings of the weeks still to play (the scores of past weeks are not used)
const weeks = {};
for (let w = curWeek; w <= regEnd; w++) weeks[w] = await j(`${V1}/league/${LEAGUE}/matchups/${w}`);
// D187: the weeks already played, for who met whom only (the pairings are fixed; their re-served scores are never read)
const pastPairs = {};
for (let w = 1; w < curWeek && w <= regEnd; w++) pastPairs[w] = pairsOf(await j(`${V1}/league/${LEAGUE}/matchups/${w}`));
// champions by owner, following the league back through previous seasons
const champions = [];
for (let id = league.previous_league_id; id && id !== "0"; ) {
  const L = await j(`${V1}/league/${id}`);
  const wb = await j(`${V1}/league/${id}/winners_bracket`).catch(() => []);
  const rs = await j(`${V1}/league/${id}/rosters`);
  const fin = Array.isArray(wb) ? wb.find((m) => m.p === 1) : null;
  if (fin?.w) champions.push({ season: L.season, ownerId: rs.find((r) => r.roster_id === fin.w)?.owner_id ?? null });
  id = L.previous_league_id;
}
const wonOwners = new Set(champions.map((c) => c.ownerId));
// dynasty value per roster, through the app's own valuation
const { getLeagueHistory } = await import(path.join(ROOT, "lib/history.js"));
const { leagueValueRanking } = await import(path.join(ROOT, "lib/roster.js"));
const ranking = leagueValueRanking(await getLeagueHistory({ meRosterId: teams[0].rosterId }));
const valueOf = new Map(ranking.map((a) => [a.rosterId, a]));

// ---------------------------------------------------------------- strength this season
// The weekly spread within a team (D151): banked points per week, regular season, each
// team-season centred on its own mean, pooled over the past lock-in seasons (lib/maxpf's verified
// copies). It used to be 2024 alone (29.8); seasons run 29.6-36.9.
const { TRUE_MAX_PF } = await import(path.join(ROOT, "lib/maxpf/trueMaxPf.data.js"));
const SIGMA_SEASONS = Object.keys(TRUE_MAX_PF.seasons).filter((yr) => yr < season);
const spread = weeklySigma(TRUE_MAX_PF, SIGMA_SEASONS);
const sigma = Number(process.env.SIGMA || spread.sigma);
// Sleeper re-serves the current season's past matchups in more than one version (two reads a
// second apart disagree on weeks 1-5, D145), so the record and points-for come from the
// official standings on the roster objects, which agree read after read.
const rec = new Map(rosters.map((r) => [r.roster_id, { w: (r.settings.wins ?? 0) + 0.5 * (r.settings.ties ?? 0), g: (r.settings.wins ?? 0) + (r.settings.losses ?? 0) + (r.settings.ties ?? 0), pf: (r.settings.fpts ?? 0) + (r.settings.fpts_decimal ?? 0) / 100 }]));
const n = Math.max(1, Math.round(mean(teams.map((t) => rec.get(t.rosterId).g))));
const avgs = teams.map((t) => rec.get(t.rosterId).pf / Math.max(1, rec.get(t.rosterId).g));
const m = mean(avgs);
// How early form carries into the rest of a season, fitted on 2022-2025 (lib/maxpf's banked
// points, the copies that pass the lock-pattern check, D146): the rest-of-season average,
// centred by season, regressed on the average after the same number of weeks. Gaps do not
// shrink measurably: slope 1.10 after 6 weeks, but its 95% interval is 0.89-1.31 and by season it runs 0.72, 1.61, 0.84, 1.40, so "widen" overstates it (D151).
// The residual, less the noise of the later average itself, is how uncertain a team's true
// level still is; each simulated season draws it once per team.
function carryForward(K) {
  const pts = [];
  for (const [yr, d] of Object.entries(TRUE_MAX_PF.seasons)) {
    if (yr === season) continue;
    const by = {};
    for (const [w, rs] of Object.entries(d.weeks)) for (const r of rs) if (r[3] != null && Number(w) <= d.regularWeeks) (by[r[0]] ||= []).push([Number(w), r[3]]);
    const rows = Object.values(by).map((ws) => ({ e: mean(ws.filter(([w]) => w <= K).map(([, a]) => a)), l: mean(ws.filter(([w]) => w > K).map(([, a]) => a)), late: ws.filter(([w]) => w > K).length })).filter((r) => Number.isFinite(r.e) && Number.isFinite(r.l));
    const me = mean(rows.map((r) => r.e)), ml = mean(rows.map((r) => r.l));
    for (const r of rows) pts.push({ x: r.e - me, y: r.l - ml, late: r.late });
  }
  const b = pts.reduce((t, p) => t + p.x * p.y, 0) / pts.reduce((t, p) => t + p.x * p.x, 0);
  const resid2 = mean(pts.map((p) => (p.y - b * p.x) ** 2));
  const noise2 = (sigma * sigma) / mean(pts.map((p) => p.late));
  // 95% interval for the slope: b +/- 1.96 standard errors (no-intercept OLS on the centred values)
  const se = Math.sqrt(pts.reduce((t, p) => t + (p.y - b * p.x) ** 2, 0) / (pts.length - 1) / pts.reduce((t, p) => t + p.x * p.x, 0));
  const ci = [b - 1.96 * se, b + 1.96 * se];
  return { b, ci, strengthSd: Math.sqrt(Math.max(0, resid2 - noise2)), n: pts.length };
}
const carry = carryForward(n);
// Roster strength (D150): only when the backtest at this K says points + roster beats points alone
// (leave-one-season-out RMSE). Coefficients and the level's uncertainty then come from that fit.
const { ROSTER_FIT } = await import(path.join(ROOT, "lib/odds/rosterFit.data.js"));
const fitK = ROSTER_FIT.byK[n];
const useRoster = process.env.ROSTER !== "0" && !!fitK && fitK.both.rmse < fitK.points.rmse;
const useSchedule = process.env.SCHEDULE !== "0";
const lineups = weeks[curWeek] || rosters.map((r) => ({ roster_id: r.roster_id, players: r.players || [] }));
// fresh logs and availability, for the roster strength and the schedule (D179) alike
let live = null;
if (useRoster || useSchedule) {
  const { liveRosterStrength } = await import("./live-roster.mjs");
  live = await liveRosterStrength({ league, lineups, season, regEnd, streakTable: ROSTER_FIT.streakAvailability });
}
let roster = null;
if (useRoster) {
  const R = teams.map((t) => live.byRoster.get(t.rosterId)?.total ?? NaN);
  if (R.some((x) => !Number.isFinite(x))) throw new Error("roster strength missing for a roster");
  roster = { R, meanR: mean(R), bPf: fitK.both.coef[0], bR: fitK.both.coef[1], strengthSd: fitK.both.strengthSd, live };
  console.log("\nRoster strength (projected banked points a week):");
  teams.map((t, i) => [t.team, R[i], avgs[i]]).sort((a, b) => b[1] - a[1]).forEach(([tm, r, pf]) => console.log(`  ${tm.padEnd(24)} R ${r.toFixed(1).padStart(6)}  PF/wk ${pf.toFixed(1)}`));
  console.log(`ESPN-adjusted players (${live.availability.out.length}):`);
  for (const x of live.availability.out.sort((a, b) => a.q - b.q)) console.log(`  ${x.name.padEnd(26)} ${String(x.status).padEnd(12)} back ${x.returnDate}  misses ${x.missesGames}/${x.gamesLeft}  q ${x.q} (streak rule ${x.streakQ})`);
}
const levelSd = roster ? roster.strengthSd : carry.strengthSd;
const mu = new Map(teams.map((t, i) => [t.rosterId, roster ? m + roster.bPf * (avgs[i] - m) + roster.bR * (roster.R[i] - roster.meanR) : m + carry.b * (avgs[i] - m)]));
const remWeeks = Object.keys(weeks).map(Number).filter((w) => w >= curWeek);
const remaining = remWeeks.map((w) => {
  const byMid = {};
  for (const x of weeks[w]) (byMid[x.matchup_id] ||= []).push(x.roster_id);
  return Object.values(byMid).filter((p) => p.length === 2);
});
// D175: the coming week's games get lines too, from the same draws (the first week not yet started)
const LINE_WEEK = lineWeek(weeks, curWeek);
const lineIdx = LINE_WEEK == null ? -1 : remWeeks.indexOf(LINE_WEEK);
// D179: the schedule of every week not yet started (the line week on). Per roster, its best seven's
// projected banked points from each week's games against its average over those weeks, held at
// today's roster and form; the shift is that difference times the fitted coefficient. A week in
// progress gets none (its games left are not a week's worth).
const { SCHEDULE_FIT } = await import(path.join(ROOT, "lib/odds/scheduleFit.data.js"));
const schedWeeks = LINE_WEEK == null ? [] : remWeeks.filter((w) => w >= LINE_WEEK);
const sched = new Map(); // rosterId -> { shift: Map(week -> points), games: Map(week -> starter games), proj, avg }
let schedule = { used: false, reason: !useSchedule ? "turned off" : LINE_WEEK == null ? "no week left to price" : null };
if (useSchedule && schedWeeks.length) {
  try {
    const { scheduleInputs } = await import("./live-roster.mjs");
    const labels = live.ctx.labels;
    for (const m of lineups) {
      const inputs = (m.players || []).filter((p) => p && p !== "0").map((pid) => scheduleInputs(live, pid, schedWeeks)).filter(Boolean);
      const sw = scheduleWeeks(labels, inputs, schedWeeks.length);
      sched.set(m.roster_id, {
        shift: new Map(schedWeeks.map((w, i) => [w, scheduleShift(sw.weeks[i].total, sw.avg, SCHEDULE_FIT.b)])),
        games: new Map(schedWeeks.map((w, i) => [w, sw.weeks[i].games])),
        proj: sw.weeks[0].total,
        avg: sw.avg,
      });
    }
    if (teams.some((t) => !sched.has(t.rosterId))) throw new Error("a roster has no lineup");
    const held = Object.values(SCHEDULE_FIT.bySeason);
    schedule = { used: true, b: SCHEDULE_FIT.b, ci: SCHEDULE_FIT.ci, n: SCHEDULE_FIT.n, rmseNone: SCHEDULE_FIT.rmseNone, rmseFit: SCHEDULE_FIT.rmseFit, seasonsHelped: held.filter((x) => x.rmseFit < x.rmseNone).length, seasonsTested: held.length, fitAvailability: SCHEDULE_FIT.availability, weeks: schedWeeks, asOf: live.asOf };
    console.log(`\nSchedule, week ${LINE_WEEK} (starter games, projected banked, average week, shift):`);
    for (const t of teams) {
      const x = sched.get(t.rosterId);
      console.log(`  ${t.team.padEnd(24)} ${String(x.games.get(LINE_WEEK)).padStart(3)}  ${x.proj.toFixed(1).padStart(6)}  ${x.avg.toFixed(1).padStart(6)}  ${x.shift.get(LINE_WEEK) >= 0 ? "+" : ""}${x.shift.get(LINE_WEEK).toFixed(1)}`);
    }
  } catch (e) {
    sched.clear();
    schedule = { used: false, reason: `schedule not read (${e.message})` };
    console.log(`schedule not used: ${e.message}`);
  }
}
const shiftOf = (rid, w) => sched.get(rid)?.shift.get(w) ?? 0;
const linePairs = lineIdx >= 0 ? remaining[lineIdx] : [];
const lineMargins = linePairs.map(() => new Float64Array(SIMS));
const lineTotals = linePairs.map(() => new Float64Array(SIMS));
const z = (vals) => { const mm = mean(vals), s = sd(vals) || 1; return vals.map((v) => (v - mm) / s); };
const zNow = new Map(teams.map((t, i) => [t.rosterId, z(teams.map((x) => mu.get(x.rosterId)))[i]]));
const zDyn = new Map(teams.map((t, i) => [t.rosterId, z(teams.map((x) => Math.log(valueOf.get(x.rosterId)?.totalValue || 1)))[i]]));

// ---------------------------------------------------------------- simulate
const ids = teams.map((t) => t.rosterId);
const title = new Map(ids.map((id) => [id, 0]));
const playoffs = new Map(ids.map((id) => [id, 0]));
const topSeed = new Map(ids.map((id) => [id, 0]));
// D226: the rookie lottery's No. 1 pick: the six teams outside the top 8, worst record first (points
// break ties), each holding its weighted chance of the first draw (lib/draft/lottery.js)
const firstPick = new Map(ids.map((id) => [id, 0]));
// D162: both count past titles: "last to win" is the last manager to win a first title (past champions
// are out), "first to two" the first to a second
const contenders = ids.filter((id) => !wonOwners.has(teamOf(id).ownerId));
const last = new Map(contenders.map((id) => [id, 0]));
const pastTitles = new Map(ids.map((id) => [id, champions.filter((c) => c.ownerId === teamOf(id).ownerId).length]));
const firstTo2 = new Map(ids.map((id) => [id, 0]));
let unresolved2 = 0;
let muS = mu;
const play = (a, b) => (muS.get(a) + sigma * gauss() >= muS.get(b) + sigma * gauss() ? a : b);
let unresolved = 0;
for (let s = 0; s < SIMS; s++) {
  // this run's true level for each team: the forecast plus its uncertainty, drawn once
  muS = new Map(ids.map((id) => [id, mu.get(id) + levelSd * gauss()]));
  const W = new Map(ids.map((id) => [id, rec.get(id).w]));
  const PF = new Map(ids.map((id) => [id, rec.get(id).pf]));
  for (let wi = 0; wi < remaining.length; wi++) {
    const pairs = remaining[wi];
    const wk = remWeeks[wi];
    for (let pi = 0; pi < pairs.length; pi++) {
      const [a, b] = pairs[pi];
      const xa = muS.get(a) + shiftOf(a, wk) + sigma * gauss(), xb = muS.get(b) + shiftOf(b, wk) + sigma * gauss();
      if (wi === lineIdx) {
        lineMargins[pi][s] = xa - xb;
        lineTotals[pi][s] = xa + xb;
      }
      PF.set(a, PF.get(a) + xa);
      PF.set(b, PF.get(b) + xb);
      W.set(xa > xb ? a : b, W.get(xa > xb ? a : b) + 1);
    }
  }
  const seeds = [...ids].sort((a, b) => W.get(b) - W.get(a) || PF.get(b) - PF.get(a)).slice(0, 8);
  for (const id of seeds) playoffs.set(id, playoffs.get(id) + 1);
  topSeed.set(seeds[0], topSeed.get(seeds[0]) + 1);
  const worst = [...ids].sort((a, b) => W.get(a) - W.get(b) || PF.get(a) - PF.get(b)).slice(0, LOTTERY_TEAMS);
  worst.forEach((id, i) => firstPick.set(id, firstPick.get(id) + firstPickOdds(i)));
  const at = (k) => seeds[k - 1];
  const qf = CFG.bracket.map(([a, b]) => play(at(a), at(b)));
  const champ = play(play(qf[0], qf[1]), play(qf[2], qf[3]));
  title.set(champ, title.get(champ) + 1);
  // later seasons, for "last to win" (from now) and "first to two" (counting past titles)
  const open = new Set(contenders);
  open.delete(champ);
  const titles = new Map(pastTitles);
  titles.set(champ, titles.get(champ) + 1);
  let first2 = titles.get(champ) >= 2 ? champ : null;
  let str = new Map(ids.map((id) => [id, CFG.blendNow * zNow.get(id) + (1 - CFG.blendNow) * zDyn.get(id)]));
  let lastOne = open.size === 0 ? champ : null;
  for (let y = 0; y < CFG.maxSeasons && (open.size > 0 || first2 == null); y++) {
    const wts = ids.map((id) => Math.exp(CFG.alpha * str.get(id)));
    const tot = wts.reduce((a, b) => a + b, 0);
    let r = rnd() * tot, k = 0;
    while (r > wts[k]) r -= wts[k++];
    const winner = ids[Math.min(k, ids.length - 1)];
    titles.set(winner, titles.get(winner) + 1);
    if (first2 == null && titles.get(winner) >= 2) first2 = winner;
    if (open.has(winner)) {
      open.delete(winner);
      if (open.size === 0) lastOne = winner;
    }
    str = new Map(ids.map((id) => [id, CFG.rho * str.get(id) + Math.sqrt(1 - CFG.rho ** 2) * gauss()]));
  }
  if (lastOne != null) last.set(lastOne, last.get(lastOne) + 1);
  else if (open.size) { unresolved++; for (const id of open) last.set(id, last.get(id) + 1 / open.size); }
  if (first2 != null) firstTo2.set(first2, firstTo2.get(first2) + 1);
  else unresolved2++;
}

// D227: the No. 1 pick goes to whoever holds that first-round pick now (Sleeper's traded picks),
// so a team holding several firsts carries the sum of their chances. The draft after this season is next year's.
const DRAFT_SEASON = String(Number(season) + 1);
let tradedPicks = [];
try {
  tradedPicks = await j(`${V1}/league/${LEAGUE}/traded_picks`);
} catch (e) {
  console.log(`traded picks not read (${e.message}); each first counted as its own team's`);
}
const pickHolders = chancesByHolder(
  new Map([...firstPick].map(([rid, c]) => [rid, c / SIMS])),
  firstRoundHolders(ids, tradedPicks, DRAFT_SEASON),
);
const holdsNote = (holder, picks) => {
  const others = picks.filter((r) => r !== holder).map((r) => `${teamOf(r).team}'s`);
  if (!others.length) return null;
  const list = others.length === 1 ? others[0] : `${others.slice(0, -1).join(", ")} and ${others.at(-1)}`;
  return picks.includes(holder) ? `Own pick + ${list}` : `${list} pick${others.length > 1 ? "s" : ""}`;
};

// ---------------------------------------------------------------- the official standings (D159)
// Each copy filed by games played: the seed, the snapshot job's by-games file, and today's roster
// objects (fpts with its decimals). Read once; the schedule section (D187) and the weekly grade
// (D190) both settle results from it, never from Sleeper's re-served past matchup scores (D146, D157).
let standingsCopies = null;
async function officialStandings() {
  if (standingsCopies) return standingsCopies;
  let kept = [];
  try {
    const res = await fetch(process.env.PARQUET_STANDINGS_URL || `https://raw.githubusercontent.com/EZ8EZ/parquet/data/snapshots/rosters/${season}/by-games.json`);
    const bg = res.ok ? await res.json() : null;
    if (bg && typeof bg === "object") kept = Object.values(bg);
  } catch (e) {
    console.log(`standings copies not read (${e.message}); results settle from the seed and today's standings only`);
  }
  const today = rosters.map((r) => ({ roster_id: r.roster_id, wins: r.settings.wins ?? 0, losses: r.settings.losses ?? 0, ties: r.settings.ties ?? 0, fpts: rec.get(r.roster_id).pf }));
  standingsCopies = standingsByGames([...seedCopies(season, LEAGUE), ...kept, today]);
  return standingsCopies;
}

// ---------------------------------------------------------------- who you've played, who's left (D187)
// Read off the model, priced nowhere.
let sos = null;
{
  const playedThrough = curWeek - 1;
  const games = teams.map((t) => rec.get(t.rosterId).g);
  if (playedThrough < 1 || games.some((g) => g !== playedThrough)) {
    console.log(`\nschedule section left out: standings count ${[...new Set(games)].join("/")} games, the calendar ${playedThrough} weeks`);
  } else {
    const byGames = await officialStandings();
    const pairsByWeek = { ...pastPairs, ...Object.fromEntries(remWeeks.map((w, i) => [w, remaining[i]])) };
    const { results, spans } = officialResults(pairsByWeek, byGames, playedThrough);
    // one side's score in a game: its level, drawn once a season, plus the weekly spread (as simulated)
    const sdGame = Math.sqrt(sigma * sigma + levelSd * levelSd);
    sos = {
      ...scheduleStrength({ teams, mu, pairsByWeek, playedThrough, regEnd, wins: new Map(teams.map((t) => [t.rosterId, rec.get(t.rosterId).w])), sd: sdGame, results }),
      spans,
      resultsSource: "standings",
    };
    console.log(`\nSchedule (opponents' average mu; #1 hardest), wins against expected (per-game sd ${sos.sd}; results settled ${spans.map((x) => `wk ${x.from}-${x.to} ${x.settled}/${x.games}`).join(", ")}):`);
    for (const t of [...sos.teams].sort((a, b) => b.vsExp - a.vsExp)) console.log(`  ${t.team.padEnd(24)} played ${String(t.played.avg).padStart(5)} #${String(t.played.rank).padEnd(2)}  left ${String(t.left.avg).padStart(5)} #${String(t.left.rank).padEnd(2)} (${t.left.n})  wins ${t.wins} exp ${t.expWins.toFixed(2)} ${t.vsExp >= 0 ? "+" : ""}${t.vsExp.toFixed(2)}`);
  }
}

// ---------------------------------------------------------------- price
function market(id, title, subtitle, counts, total, { twoWay = false } = {}) {
  const rows = [...counts.entries()].map(([rid, c]) => {
    const t = teamOf(rid);
    return { rosterId: rid, team: t.team, manager: t.manager, fair: Math.round((c / total) * 10000) / 10000 };
  });
  return { id, title, subtitle, ...(twoWay ? { twoWay: true } : {}), rows: priceRows(rows, { twoWay }) };
}
// ---------------------------------------------------------------- this week's games (D175)
const r1 = (x) => Math.round(x * 10) / 10;
const side = (rid) => {
  const t = teamOf(rid);
  const x = sched.get(rid);
  // D179: the starter games and the schedule's shift in the line week, when the schedule was read
  const sch = x ? { games: x.games.get(LINE_WEEK), shift: r1(x.shift.get(LINE_WEEK)) } : {};
  return { rosterId: rid, team: t.team, manager: t.manager, ...sch };
};
let matchups = null;
if (linePairs.length) {
  const games = linePairs.map(([a, b], k) => priceGame(side(a), side(b), lineMargins[k], lineTotals[k]));
  // the running record: the kept board's lines for a week now finished, graded on the official
  // standings (D190): the winner from the change in the record, spread and total only on a week's exact
  // official totals (a one-week standings span), else ungraded. Never the matchups endpoint's scores.
  let record = null;
  try {
    const res = await fetch(process.env.PARQUET_ODDS_BOARD_URL || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/odds/board.json");
    const kept = res.ok ? await res.json() : null;
    const km = kept?.season === season ? kept.matchups : null;
    record = km?.record ?? null;
    if (km?.games?.length && km.week < curWeek && !(record?.weeks || []).some((w) => w.week === km.week)) {
      const { results } = officialResults(pastPairs, await officialStandings(), curWeek - 1);
      const graded = gradeWeek(km.week, km.games, results);
      if (graded) console.log(`\nGraded week ${km.week} from the standings: favourites ${graded.favWon} of ${graded.favDecided}, covered ${graded.covered} of ${graded.coverDecided}, over ${graded.overs} of ${graded.totalDecided}, Brier ${graded.brier} (n=${graded.brierN})`);
      else console.log(`\nweek ${km.week} not graded yet: the standings copies do not settle it`);
      record = addToRecord(record, graded);
    }
  } catch (e) {
    console.log(`kept board not read (${e.message}); the record starts empty`);
  }
  matchups = { week: LINE_WEEK, games, schedule, ...(record ? { record } : {}) };
  console.log(`\nWeek ${LINE_WEEK} games:`);
  for (const g of games) console.log(`  ${g.a.team.padEnd(24)} ${g.mlA.padStart(6)} (${g.a.games ?? "?"} g)  v  ${g.b.team.padEnd(24)} ${g.mlB.padStart(6)} (${g.b.games ?? "?"} g)  spread ${g.fav ? g[g.fav].team : "pick"} -${g.spread}  total ${g.total}`);
}
const board = {
  asOf: new Date().toISOString().slice(0, 10),
  builtAt: new Date().toISOString(), // D179: orders two boards of the same day (lib/odds/board.js pickBoard)
  season,
  league: league.name,
  afterWeek: curWeek - 1,
  sims: SIMS,
  markets: [
    // D162: every market lists the lines a book would post (no fixed top 10); playoffs offer Yes and No
    market("champion", TITLES.champion(season), "Who wins the league this season", title, SIMS),
    market("top-seed", TITLES["top-seed"](), "Who finishes the regular season first", topSeed, SIMS),
    market("playoffs", TITLES.playoffs(), "Top 8 after the regular season", playoffs, SIMS, { twoWay: true }),
    market("last-to-win", TITLES["last-to-win"](), "The last manager to win one, counting past titles (the four past champions are out)", last, SIMS),
    market("first-to-two", TITLES["first-to-two"](), `Counting past titles (${champions.map((c) => teams.find((t) => t.ownerId === c.ownerId)?.team ?? "a former manager").join(", ")} have one each)`, firstTo2, SIMS),
    (() => {
      const mk = market("first-pick", TITLES["first-pick"](), `The rookie lottery: the ${LOTTERY_TEAMS} teams that miss the playoffs draw at ${LOTTERY_WEIGHTS.join("/")}, worst record first. Priced for whoever holds the pick.`, new Map([...pickHolders].map(([h, r]) => [h, r.p])), 1);
      return { ...mk, rows: mk.rows.map((r) => { const note = holdsNote(r.rosterId, pickHolders.get(r.rosterId).picks); return note ? { ...r, note } : r; }) };
    })(),
  ],
  ...(matchups ? { matchups } : {}),
  ...(sos ? { sos } : {}),
  pastChampions: champions.map((c) => ({ season: c.season, team: teams.find((t) => t.ownerId === c.ownerId)?.team ?? null })).sort((a, b) => a.season.localeCompare(b.season)),
  method: {
    weeklySigma: Math.round(sigma * 10) / 10,
    sigmaSeasons: SIGMA_SEASONS,
    sigmaBySeason: Object.fromEntries(Object.entries(spread.bySeason).map(([k, v]) => [k, v.sd])),
    carrySlope: Math.round(carry.b * 100) / 100,
    carrySlopeCi: carry.ci.map((x) => Math.round(x * 100) / 100),
    strengthSd: Math.round(levelSd * 10) / 10,
    carryN: carry.n,
    roster: roster
      ? {
          used: true,
          k: n,
          bPf: roster.bPf,
          bR: roster.bR,
          rmsePoints: fitK.points.rmse,
          rmseBoth: fitK.both.rmse,
          fitAvailability: ROSTER_FIT.availability,
          availability: roster.live.availability.source,
          availabilityNote: roster.live.availability.note,
          asOf: roster.live.asOf,
          R: Object.fromEntries(teams.map((t, i) => [t.rosterId, Math.round(roster.R[i] * 10) / 10])),
        }
      : { used: false, k: n, reason: !fitK ? `no fit at ${n} weeks` : process.env.ROSTER === "0" ? "turned off" : `points + roster ${fitK.both.rmse} did not beat points ${fitK.points.rmse}` },
    schedule,
    weeksPlayed: n,
    playoffOdds: Object.fromEntries([...playoffs].map(([k, v]) => [k, Math.round((v / SIMS) * 1000) / 1000])),
    unresolvedRuns: unresolved,
    unresolvedFirstTo2: unresolved2,
    ...CFG,
  },
};
writeBoard(board);
console.log(`\nroster strength: ${roster ? `used (b_pf ${roster.bPf}, b_R ${roster.bR}, ${roster.live.availability.source})` : `not used (${board.method.roster.reason})`}`);
console.log(`sigma ${board.method.weeklySigma} (${SIGMA_SEASONS.join(", ")}: ${Object.values(board.method.sigmaBySeason).join(", ")}), carry slope ${board.method.carrySlope}, strength sd ${board.method.strengthSd} (n=${carry.n}), weeks ${n}, unresolved runs ${unresolved}. Wrote ${path.relative(ROOT, OUT)}`);

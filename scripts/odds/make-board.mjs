#!/usr/bin/env node
/**
 * The odds board (D145): bookmaker lines for two futures markets, priced from simulation and
 * written to lib/odds/board.data.js. Re-run on request; the page never computes odds itself.
 *
 *   node --import ./scripts/odds/next-loader.mjs scripts/odds/make-board.mjs
 *
 * 1. Win the championship (this season). Each team's weekly score ~ Normal(mu, sigma):
 *    mu = its points-for per game from the official standings, shrunk toward the league mean by
 *    the empirical-Bayes weight tau^2 / (tau^2 + sigma^2 / n), sigma the within-team weekly
 *    spread measured on 2024. The rest of the regular season is played on Sleeper's own schedule; standings by
 *    wins, then points for; the top 8 play a fixed bracket (1v8 and 4v5, 2v7 and 3v6) over
 *    three single weeks.
 * 2. Last franchise to win a championship (managers who have never won one). Each simulated
 *    run plays this season as above, then later seasons: title chance proportional to
 *    exp(alpha * s), s an AR(1) team strength (rho per year) starting from a blend of this
 *    season's strength and the roster's dynasty value (lib/roster.js leagueValueRanking, which
 *    is age-aware). A run ends when every remaining manager has a title; the last is the winner.
 *
 * Fair probabilities become prices the way a book would post them: an overround (the book's
 * margin) spread by the power method, which shades long shots more than favourites (the
 * favourite-longshot bias), then American odds rounded to a standard ladder.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "lib/odds/board.data.js");
const V1 = "https://api.sleeper.app/v1";
const LEAGUE = process.env.SLEEPER_LEAGUE_ID || "1347007735815766016";
const SIMS = Number(process.env.SIMS || 20000);
const CFG = {
  bracket: [[1, 8], [4, 5], [2, 7], [3, 6]], // Sleeper's fixed 8-team bracket, no reseeding
  // weekly score spread within a team: 2024 regular season, the last full season whose
  // matchups two reads confirmed (D142); the current season's past weeks are unstable
  weeklySigma: 29.8,
  rho: 0.6, // year-over-year persistence of team strength in a dynasty league
  alpha: 1.1, // title odds per unit of strength: a +1.5 sd team is ~4-5x a typical one
  blendNow: 0.5, // 2027 strength: half this season, half dynasty value
  overround: { champion: 1.24, lastToWin: 1.24 },
  maxSeasons: 120,
};
const LADDER = [-300, -250, -200, -175, -150, -130, -120, -110, 100, 110, 120, 130, 140, 150, 160, 175, 200, 225, 250, 275, 300, 350, 400, 450, 500, 550, 600, 650, 700, 800, 900, 1000, 1100, 1200, 1400, 1600, 1800, 2000, 2500, 3000, 3500, 4000, 5000, 6000, 7500, 10000, 12500, 15000, 20000, 25000, 30000, 50000];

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
// Sleeper re-serves the current season's past matchups in more than one version (two reads a
// second apart disagree on weeks 1-5, D145), so the record and points-for come from the
// official standings on the roster objects, which agree read after read.
const sigma = Number(process.env.SIGMA || CFG.weeklySigma);
const rec = new Map(rosters.map((r) => [r.roster_id, { w: (r.settings.wins ?? 0) + 0.5 * (r.settings.ties ?? 0), g: (r.settings.wins ?? 0) + (r.settings.losses ?? 0) + (r.settings.ties ?? 0), pf: (r.settings.fpts ?? 0) + (r.settings.fpts_decimal ?? 0) / 100 }]));
const n = Math.max(1, Math.round(mean(teams.map((t) => rec.get(t.rosterId).g))));
const avgs = teams.map((t) => rec.get(t.rosterId).pf / Math.max(1, rec.get(t.rosterId).g));
const m = mean(avgs);
const tau2 = Math.max(1, sd(avgs) ** 2 - (sigma * sigma) / n);
const wOwn = tau2 / (tau2 + (sigma * sigma) / n);
const mu = new Map(teams.map((t, i) => [t.rosterId, wOwn * avgs[i] + (1 - wOwn) * m]));
const remaining = Object.keys(weeks).map(Number).filter((w) => w >= curWeek).map((w) => {
  const byMid = {};
  for (const x of weeks[w]) (byMid[x.matchup_id] ||= []).push(x.roster_id);
  return Object.values(byMid).filter((p) => p.length === 2);
});
const z = (vals) => { const mm = mean(vals), s = sd(vals) || 1; return vals.map((v) => (v - mm) / s); };
const zNow = new Map(teams.map((t, i) => [t.rosterId, z(teams.map((x) => mu.get(x.rosterId)))[i]]));
const zDyn = new Map(teams.map((t, i) => [t.rosterId, z(teams.map((x) => Math.log(valueOf.get(x.rosterId)?.totalValue || 1)))[i]]));

// ---------------------------------------------------------------- simulate
const ids = teams.map((t) => t.rosterId);
const title = new Map(ids.map((id) => [id, 0]));
const playoffs = new Map(ids.map((id) => [id, 0]));
const contenders = ids.filter((id) => !wonOwners.has(teamOf(id).ownerId));
const last = new Map(contenders.map((id) => [id, 0]));
const play = (a, b) => (mu.get(a) + sigma * gauss() >= mu.get(b) + sigma * gauss() ? a : b);
let unresolved = 0;
for (let s = 0; s < SIMS; s++) {
  const W = new Map(ids.map((id) => [id, rec.get(id).w]));
  const PF = new Map(ids.map((id) => [id, rec.get(id).pf]));
  for (const pairs of remaining) {
    for (const [a, b] of pairs) {
      const xa = mu.get(a) + sigma * gauss(), xb = mu.get(b) + sigma * gauss();
      PF.set(a, PF.get(a) + xa);
      PF.set(b, PF.get(b) + xb);
      W.set(xa > xb ? a : b, W.get(xa > xb ? a : b) + 1);
    }
  }
  const seeds = [...ids].sort((a, b) => W.get(b) - W.get(a) || PF.get(b) - PF.get(a)).slice(0, 8);
  for (const id of seeds) playoffs.set(id, playoffs.get(id) + 1);
  const at = (k) => seeds[k - 1];
  const qf = CFG.bracket.map(([a, b]) => play(at(a), at(b)));
  const champ = play(play(qf[0], qf[1]), play(qf[2], qf[3]));
  title.set(champ, title.get(champ) + 1);
  // later seasons, for "last to win"
  const open = new Set(contenders);
  open.delete(champ);
  let str = new Map(ids.map((id) => [id, CFG.blendNow * zNow.get(id) + (1 - CFG.blendNow) * zDyn.get(id)]));
  let lastOne = open.size === 0 ? champ : null;
  for (let y = 0; y < CFG.maxSeasons && open.size > 0; y++) {
    const wts = ids.map((id) => Math.exp(CFG.alpha * str.get(id)));
    const tot = wts.reduce((a, b) => a + b, 0);
    let r = rnd() * tot, k = 0;
    while (r > wts[k]) r -= wts[k++];
    const winner = ids[Math.min(k, ids.length - 1)];
    if (open.has(winner)) {
      open.delete(winner);
      if (open.size === 0) lastOne = winner;
    }
    str = new Map(ids.map((id) => [id, CFG.rho * str.get(id) + Math.sqrt(1 - CFG.rho ** 2) * gauss()]));
  }
  if (lastOne != null && last.has(lastOne)) last.set(lastOne, last.get(lastOne) + 1);
  else if (open.size) { unresolved++; for (const id of open) last.set(id, last.get(id) + 1 / open.size); }
}

// ---------------------------------------------------------------- price
function price(fair, overround) {
  // power method: implied_i = fair_i^g, g < 1 chosen so the implied probabilities sum to the overround
  const ps = fair.map((p) => Math.max(p, 1e-6));
  let lo = 0.3, hi = 1;
  for (let it = 0; it < 60; it++) {
    const g = (lo + hi) / 2;
    if (ps.reduce((s, p) => s + p ** g, 0) > overround) lo = g;
    else hi = g;
  }
  const g = (lo + hi) / 2;
  return ps.map((p) => p ** g);
}
const american = (q) => (q >= 0.5 ? -Math.round((100 * q) / (1 - q)) : Math.round((100 * (1 - q)) / q));
const snap = (o) => {
  // to the nearest ladder price on the bettor's worse side (a book never rounds in your favour)
  const cand = LADDER.filter((x) => (o > 0 ? x > 0 && x <= o : x < 0 ? x <= o : true));
  return o > 0 ? (cand.length ? Math.max(...cand.filter((x) => x > 0)) : 100) : Math.min(...LADDER.filter((x) => x < 0 && x <= o).concat([-300]));
};
const fmtAm = (o) => (o > 0 ? `+${o}` : `${o}`);
function market(id, title, subtitle, counts, total, overround) {
  const rows = [...counts.entries()].map(([rid, c]) => ({ rid, fair: c / total }));
  const implied = price(rows.map((r) => r.fair), overround);
  const out = rows
    .map((r, i) => {
      const odds = snap(american(implied[i]));
      const t = teamOf(r.rid);
      return { rosterId: r.rid, team: t.team, manager: t.manager, fair: Math.round(r.fair * 10000) / 10000, odds: fmtAm(odds), implied: Math.round((odds > 0 ? 100 / (odds + 100) : -odds / (-odds + 100)) * 1000) / 1000 };
    })
    .sort((a, b) => b.fair - a.fair || a.team.localeCompare(b.team));
  return { id, title, subtitle, overround: Math.round(out.reduce((s, r) => s + r.implied, 0) * 1000) / 1000, rows: out };
}
const board = {
  asOf: new Date().toISOString().slice(0, 10),
  season,
  league: league.name,
  afterWeek: curWeek - 1,
  sims: SIMS,
  markets: [
    market("champion", `${season} champion`, "Who wins the league this season", title, SIMS, CFG.overround.champion),
    market("last-to-win", "Last to win a title", "Of the managers who have never won the league, who is the last to win one", last, SIMS, CFG.overround.lastToWin),
  ],
  pastChampions: champions.map((c) => ({ season: c.season, team: teams.find((t) => t.ownerId === c.ownerId)?.team ?? null })).sort((a, b) => a.season.localeCompare(b.season)),
  method: {
    weeklySigma: Math.round(sigma * 10) / 10,
    shrinkToMean: Math.round((1 - wOwn) * 1000) / 1000,
    weeksPlayed: n,
    playoffOdds: Object.fromEntries([...playoffs].map(([k, v]) => [k, Math.round((v / SIMS) * 1000) / 1000])),
    unresolvedRuns: unresolved,
    ...CFG,
  },
};
const body = `// The odds board: written by scripts/odds/make-board.mjs (D145). Do not edit by hand; re-run it.
export const ODDS_BOARD = ${JSON.stringify(board, null, 2)};
`;
fs.writeFileSync(OUT, body);
for (const mk of board.markets) {
  console.log(`\n${mk.title} (book ${Math.round(mk.overround * 100)}%)`);
  for (const r of mk.rows) console.log(`  ${r.team.padEnd(24)} ${r.odds.padStart(7)}  fair ${(r.fair * 100).toFixed(1)}%`);
}
console.log(`\nsigma ${board.method.weeklySigma}, shrink ${board.method.shrinkToMean}, weeks ${n}, unresolved runs ${unresolved}. Wrote ${path.relative(ROOT, OUT)}`);

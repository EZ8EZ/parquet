#!/usr/bin/env node
/**
 * The Numbers tab's data (D166, beta): lock-in figures for every rostered player and every team,
 * written to lib/numbers/numbers.data.js (the copy bundled with the app) and, with --json <file>,
 * to a JSON file the daily job keeps on the data branch (numbers/latest.json; .github/workflows/numbers.yml).
 *
 *   node --import ./scripts/odds/next-loader.mjs scripts/numbers/make-numbers.mjs [--json f]
 *
 * Every figure comes from the lock engine's own model (lib/lockin/model.js) as of today, on the
 * same fresh logs and availability (ESPN return dates, else the absence-streak rule) the odds
 * board uses (scripts/odds/live-roster.mjs):
 *   - bank[w]: what a slot with him banks in week w, his expected locked score over his games
 *     that week (the lock engine's empty-slot value over k games at his play chance; 0 with no
 *     games). A player
 *     listed out with an ESPN return date has only the games on or after it.
 *   - r3: the same over a standard 3-game week, comparable across players. edge = r_3 - mean (if
 *     he plays): what the lock format adds to his average from his spread alone.
 *   - p10 / p90 and boom / bust rates (lib/lockin/profile.js).
 *   - value: the app's dynasty value (lib/valuation), for the buy / sell view.
 *   - teamWeeks: each roster's best seven in eligible slots, summed, week by week.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "lib/numbers/numbers.data.js");
const V1 = "https://api.sleeper.app/v1";
const LEAGUE = process.env.SLEEPER_LEAGUE_ID || "1347007735815766016";
const WEEKS_AHEAD = 3;
const JSON_OUT = process.argv.includes("--json") ? process.argv[process.argv.indexOf("--json") + 1] : null;

const j = async (u) => {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`${r.status} ${u}`);
  return r.json();
};
const r1 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const r3 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1000) / 1000);

const [league, rosters, users, state] = await Promise.all([j(`${V1}/league/${LEAGUE}`), j(`${V1}/league/${LEAGUE}/rosters`), j(`${V1}/league/${LEAGUE}/users`), j(`${V1}/state/nba`)]);
const season = league.season;
const regEnd = (league.settings.playoff_week_start ?? 21) - 1;
const curWeek = Number(state.season === season ? state.week : regEnd + 1);
const teamName = (rid) => {
  const r = rosters.find((x) => x.roster_id === rid);
  const u = users.find((x) => x.user_id === r?.owner_id);
  return { rosterId: rid, team: u?.metadata?.team_name || u?.display_name || `Roster ${rid}`, manager: u?.display_name ?? null };
};
const lineups = rosters.map((r) => ({ roster_id: r.roster_id, players: r.players || [] }));

const { liveRosterStrength, todayET } = await import(path.join(ROOT, "scripts/odds/live-roster.mjs"));
const { ROSTER_FIT } = await import(path.join(ROOT, "lib/odds/rosterFit.data.js"));
const asOf = todayET();
const live = await liveRosterStrength({ league, lineups, season, regEnd, streakTable: ROSTER_FIT.streakAvailability, asOf });
const { E, logOf, positions, availability, sched, labels, PLAYERS, teamOf } = live.ctx;
const { MODEL, playerModel } = await import(path.join(ROOT, "lib/lockin/model.js"));
const { boomBustProfile } = await import(path.join(ROOT, "lib/lockin/profile.js"));
const outById = new Map(live.availability.out.map((x) => [x.pid, x]));

// the app's dynasty values (the same corpus the odds board reads)
const { getLeagueHistory } = await import(path.join(ROOT, "lib/history.js"));
const { cachedValuePlayers } = await import(path.join(ROOT, "lib/valuation/index.js"));
const values = cachedValuePlayers(await getLeagueHistory({ meRosterId: rosters[0].roster_id }));

const weeks = Array.from({ length: WEEKS_AHEAD }, (_, i) => curWeek + i).filter((w) => w <= regEnd);
const gamesIn = (team, w, from) => (sched.teamGames.get(team) || []).filter((g) => g.week === w && g.date >= from);

/**
 * What an empty slot banks from him over k games (as policy.js slotWeight): walked back from the
 * last game, each game played with chance q, r_k the score worth keeping with k games to go.
 */
const fresh = (r, q, k) => {
  let v = 0;
  for (let i = 1; i <= Math.min(k, MODEL.kMax); i++) v = q * r[i] + (1 - q) * v;
  return v;
};

const players = [];
for (const r of rosters) {
  for (const pid of r.players || []) {
    if (!pid || pid === "0") continue;
    const log = logOf(pid);
    const meta = PLAYERS[pid] || {};
    const played = log.filter((g) => g.season === season && g.complete && g.sp > 0 && g.date < asOf);
    const base = { pid, name: meta.full_name || `${meta.first_name ?? ""} ${meta.last_name ?? ""}`.trim() || pid, nba: teamOf(pid), pos: positions(pid), rosterId: r.roster_id, age: meta.age ?? null, gp: played.length, avg: played.length ? r1(played.reduce((s, g) => s + g.fp, 0) / played.length) : null, value: r1(values.get(pid)?.value ?? null) };
    if (!log.some((g) => g.date < asOf && g.sp > 0)) {
      players.push({ ...base, mean: null, q: 0, p10: null, p90: null, boom: null, bust: null, r3: 0, edge: null, games: weeks.map(() => 0), bank: weeks.map(() => 0) });
      continue;
    }
    const mdl = playerModel(log, asOf);
    const q = Math.max(0.02, availability(pid, log, asOf));
    const inj = outById.get(pid);
    // listed out with a return date: his usual rate from the return, no games before it
    const qBack = inj && inj.gamesLeft > inj.missesGames ? Math.min(1, (inj.q * inj.gamesLeft) / (inj.gamesLeft - inj.missesGames)) : q;
    const rv = E.reservationValues(mdl.dist.sample, q, MODEL.kMax).r;
    const rvBack = inj ? E.reservationValues(mdl.dist.sample, qBack, MODEL.kMax).r : rv;
    const prof = boomBustProfile(mdl, log, asOf);
    const games = weeks.map((w) => gamesIn(base.nba, w, inj ? (inj.returnDate > asOf ? inj.returnDate : asOf) : asOf).length);
    const bank = games.map((k) => (k ? fresh(inj ? rvBack : rv, inj ? qBack : q, k) : 0));
    players.push({ ...base, mean: r1(mdl.dist.mean), q: r3(q), p10: prof.p10, p90: prof.p90, boom: prof.boomRate, bust: prof.bustRate, n: prof.n, r3: r1(fresh(rv, q, 3)), edge: r1(rv[3] - mdl.dist.mean), games, bank: bank.map(r1), ...(inj ? { out: { status: inj.status, returnDate: inj.returnDate } } : {}) });
  }
}

// each roster's best seven, week by week (maximum-weight assignment into the eligible slots)
const teamWeeks = rosters.map((r) => {
  const mine = players.filter((p) => p.rosterId === r.roster_id);
  const totals = weeks.map((_, wi) => {
    const M = labels.map((lab) => mine.map((p) => (E.eligible(p.pos, lab) ? p.bank[wi] : -Infinity)));
    const A = E.maxWeightAssign(M);
    let t = 0;
    A.assign.forEach((jx, i) => { if (jx >= 0 && Number.isFinite(M[i][jx])) t += M[i][jx]; });
    return r1(t);
  });
  return { rosterId: r.roster_id, totals };
});

const data = {
  season,
  league: league.name,
  asOf,
  week: curWeek,
  weeks,
  teams: rosters.map((r) => teamName(r.roster_id)),
  players: players.sort((a, b) => (b.bank[0] ?? 0) - (a.bank[0] ?? 0) || (b.r3 ?? 0) - (a.r3 ?? 0)),
  teamWeeks,
  method: { kMax: MODEL.kMax, slots: labels, boom: { k: 1.5, residualSd: 7.0, games: 30 }, availability: live.availability.source, availabilityNote: live.availability.note },
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, `// The Numbers tab's data: written by scripts/numbers/make-numbers.mjs (D166). Do not edit by hand; re-run it.
export const NUMBERS = ${JSON.stringify(data)};
`);
if (JSON_OUT) fs.writeFileSync(JSON_OUT, `${JSON.stringify(data)}\n`);
console.log(`numbers: ${players.length} players, ${rosters.length} teams, weeks ${weeks.join(", ")}, as of ${asOf}`);
for (const t of teamWeeks) console.log(`  ${teamName(t.rosterId).team.padEnd(26)} ${t.totals.map((x) => String(x).padStart(6)).join(" ")}`);

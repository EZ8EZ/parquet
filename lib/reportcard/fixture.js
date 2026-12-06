/**
 * WEEKLY REPORT CARD, THE SAMPLE LEAGUE (LEAGUE_PROVIDER=fixture, tests and e2e). Deterministic
 * and invented: fourteen rosters (ids 1-14, the fixture provider's), seven starters and one bench
 * player each, weeks 1-3 finished and week 4 in progress. Served through the same fetchers the live
 * page uses, so lib/reportcard/load.js and the lock replay run unchanged.
 *
 * Each roster's calls follow one habit, so the grades spread: bank the first game, ride to the
 * last, lock a good score, or bank the best game of the week. Both banked sources show:
 * - weeks 1 and 2 have official totals (reportFixtureStandings), so both parts are graded; in week
 *   2 roster 13 has no true max and roster 14 no official total, so each is graded on one part;
 * - week 3 has none, so it is graded on lock calls only, from the copy's finished slots (D157),
 *   which is the page's default view.
 * Each lineup copy is taken at 12:00 UTC the Monday after its week, when every game counts as over.
 */
import { schemas } from "../lockin/load.js";

export const REPORT_FIXTURE_LEAGUE_ID = "report-fixture-2026";
const SEASON = "2026";
const WEEK1_MONDAY = "2026-10-19";
const ROSTERS = Array.from({ length: 14 }, (_, i) => i + 1);
const FINISHED = [1, 2, 3];
const SLOTS = ["PG", "SG", "SF", "PF", "C", "UTIL", "UTIL"];
const NO_TRUE_MAX = { 2: [13] };

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const addDays = (date, n) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const half = (x) => Math.max(0, Math.round(x * 2) / 2);

let built = null;
function build() {
  if (built) return built;
  const schedule = [];
  const logs = {};
  const weekGames = {}; // pid -> week -> [{ fp | null }]
  const players = [];
  for (const rid of ROSTERS) {
    for (let k = 0; k < 8; k++) {
      const pid = `rc${rid}-${k}`;
      const team = `T${rid}x${k}`;
      players.push({ pid, rid, k });
      const r = rng(rid * 97 + k * 13 + 5);
      const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
      const mean = 16 + ((rid * 7 + k * 3) % 15);
      const cur = {};
      for (const week of FINISHED) {
        const offs = k % 2 ? [1, 3, 5] : [0, 2, 4, 6];
        for (const off of offs) {
          const date = addDays(WEEK1_MONDAY, 7 * (week - 1) + off);
          const gameId = `rc-${team}-${date}`;
          schedule.push({ game_id: gameId, week, date, status: "complete", home: { team, points: 100 }, away: { team: "OPP", points: 98 } });
          const plays = r() > 0.07;
          const fp = plays ? half(mean + 7 * gauss()) : null;
          (cur[week] ||= []).push({ date, game_id: gameId, team, opponent: "OPP", is_away_team: false, updated_at: Date.parse(`${date}T23:30:00Z`), stats: plays ? { pts: fp, sp: 1800 } : {} });
          ((weekGames[pid] ||= {})[week] ||= []).push(fp);
        }
      }
      const prior = {};
      for (let i = 0; i < 30; i++) {
        const date = addDays("2026-01-05", 2 * i);
        (prior[12 + Math.floor(i / 4)] ||= []).push({ date, game_id: `rc25-${team}-${date}`, team, opponent: "OPP", is_away_team: false, updated_at: Date.parse(`${date}T23:30:00Z`), stats: r() > 0.08 ? { pts: half(mean + 7 * gauss()), sp: 1800 } : {} });
      }
      logs[pid] = { [SEASON]: cur, 2025: prior, 2024: [] };
    }
  }
  // what each habit banks from one slot's week (lock-in: an unlocked score is replaced by the next game's)
  const bankOf = (games, habit, mean) => {
    const played = games.filter((g) => g != null);
    if (!played.length) return 0;
    if (habit === 0) return played[0];
    if (habit === 1) return games[games.length - 1] ?? 0;
    if (habit === 2) return played.find((g) => g >= mean + 4) ?? games[games.length - 1] ?? 0;
    return Math.max(...played);
  };
  const live = {};
  const trueMax = {};
  for (const week of FINISHED) {
    live[week] = ROSTERS.map((rid) => {
      const starters = Array.from({ length: 7 }, (_, k) => `rc${rid}-${k}`);
      const pts = starters.map((pid, k) => bankOf(weekGames[pid][week], rid % 4, 16 + ((rid * 7 + k * 3) % 15)));
      return { roster_id: rid, matchup_id: Math.ceil(rid / 2), starters, starters_points: pts, players: [...starters, `rc${rid}-7`], points: Math.round(pts.reduce((a, b) => a + b, 0) * 10) / 10 };
    });
    trueMax[week] = ROSTERS.filter((rid) => !(NO_TRUE_MAX[week] || []).includes(rid)).map((rid) => {
      const best = Array.from({ length: 8 }, (_, k) => Math.max(0, ...weekGames[`rc${rid}-${k}`][week].filter((g) => g != null))).sort((a, b) => b - a);
      const starterBest = best.slice(0, 7).reduce((a, b) => a + b, 0);
      return [rid, starterBest, starterBest, null];
    });
  }
  built = {
    state: { week: 4, leg: 4, season: SEASON, season_type: "regular" },
    league: { league_id: REPORT_FIXTURE_LEAGUE_ID, season: SEASON, status: "in_season", roster_positions: [...SLOTS, "BN"], scoring_settings: { pts: 1 }, settings: { playoff_week_start: 21 } },
    schedule,
    logs,
    live,
    trueMax,
  };
  return built;
}

/** fetchJson over the sample league: state, league, schedule and game logs. */
export async function reportFixtureFetchJson(url, { schema } = {}) {
  const d = build();
  const u = new URL(url);
  const p = u.pathname;
  let data;
  let m;
  if (p === "/v1/state/nba") data = d.state;
  else if (/^\/v1\/league\/[^/]+$/.test(p)) data = d.league;
  else if ((m = p.match(/^\/schedule\/nba\/regular\/(\d+)$/))) data = m[1] === SEASON ? d.schedule : [];
  else if ((m = p.match(/^\/stats\/nba\/player\/([^/]+)$/))) data = d.logs[m[1]]?.[u.searchParams.get("season")] ?? [];
  else throw new Error(`report fixture: no response for ${url}`);
  const copy = structuredClone(data);
  return schema ? schema.parse(copy) : copy;
}

/** The sample league's "live copy" of a finished week, as the snapshot job stores it. */
export async function reportFixtureLiveWeek(season, week) {
  const payload = build().live[week];
  if (String(season) !== SEASON || !payload) return null;
  return { fetchedAt: `${addDays(WEEK1_MONDAY, 7 * week)}T12:00:00Z`, season: SEASON, week, leagueId: REPORT_FIXTURE_LEAGUE_ID, payload: schemas.matchups.parse(structuredClone(payload)) };
}

/** The sample league's true max rows for a week, or null. */
export function reportFixtureTrueMax(season, week) {
  return String(season) === SEASON ? (build().trueMax[week] ?? null) : null;
}

/**
 * The sample league's standings copies by games played, as the snapshot job publishes them, after
 * weeks 1 and 2 only, so both banked sources show: week 1 official and equal to the copy; week 2
 * official, with roster 2's copy 4 points short of it and roster 14 missing from the copy after
 * week 2 (it falls back to its lineup copy); week 3 has no official total at all.
 */
export async function reportFixtureStandings(season) {
  if (String(season) !== SEASON) return null;
  const { live } = build();
  const out = {};
  const fpts = new Map(ROSTERS.map((r) => [r, 0]));
  for (const w of [1, 2]) {
    for (const m of live[w]) fpts.set(m.roster_id, fpts.get(m.roster_id) + m.points + (w === 2 && m.roster_id === 2 ? 4 : 0));
    out[String(w)] = ROSTERS.filter((r) => !(w === 2 && r === 14)).map((r) => ({ roster_id: r, wins: w, losses: 0, ties: 0, fpts: Math.round(fpts.get(r) * 100) / 100 }));
  }
  return out;
}

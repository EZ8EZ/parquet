/**
 * TRADE TRACKER, THE SAMPLE LEAGUE (LEAGUE_PROVIDER=fixture, tests and e2e). Deterministic and
 * invented, built from the fixture corpus itself so its trades, rosters and players line up:
 * - the season's weeks are finished through two weeks after its last trade (F, at most 20);
 * - each roster's players in week w are today's roster with the season's later moves undone, and
 *   its seven starters are its best-valued nine less two that rotate week to week;
 * - every player's team plays three or four days a week; a slot banks the player's last game unless
 *   an earlier one beats his usual score by 5 (then he is locked);
 * - live copies of the last four finished weeks only: F-3 taken Sunday evening (Sunday's slots not
 *   final), F-2 Monday noon UTC (every slot final), F-1 Sunday evening, F certified;
 * - standings copies after weeks F-2, F-1 and F, so F-1 and F each have an official total;
 * - Sleeper's own matchups carry recomputed scores (1.5 over each slot), which must never be read.
 * Served through the fetchers the live page uses, so lib/tradetracker/load.js runs unchanged.
 */
import { schemas } from "../lockin/load.js";
import { cachedValuePlayers } from "../valuation/index.js";

const WEEK1_MONDAY = "2026-10-19";
const SLOTS = ["PG", "SG", "SF", "PF", "C", "UTIL", "UTIL"];
const PATTERNS = [[0, 2, 4, 6], [1, 3, 5], [0, 2, 5], [1, 3, 4, 6]];

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const unit = (s) => hash(s) / 4294967296;
const half = (x) => Math.max(0, Math.round(x * 2) / 2);
const addDays = (date, n) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const monday = (w) => addDays(WEEK1_MONDAY, 7 * (w - 1));

const built = new WeakMap();

function build(h) {
  const hit = built.get(h);
  if (hit) return hit;
  const season = String(h.currentLeague.season);
  const values = cachedValuePlayers(h);
  const valueOf = (pid) => values.get(pid)?.value ?? 0;
  const teamOf = (pid) => h.players.get(pid)?.team || `FA${hash(pid) % 7}`;
  const meanOf = (pid) => 12 + Math.min(30, valueOf(pid) / 300);

  // rosters week by week: today's roster with the season's later moves undone
  const current = h.transactions.filter((t) => String(t.season) === season && (!t.status || t.status === "complete"));
  const membership = new Map();
  const sets = new Map(h.rosters.map((r) => [r.rosterId, new Set(r.players || [])]));
  const later = [...current].sort((a, b) => b.week - a.week || (b.statusUpdated || 0) - (a.statusUpdated || 0));
  const lastTrade = Math.max(1, ...current.filter((t) => t.type === "trade").map((t) => Number(t.week) || 0));
  const FINISHED = Math.min(20, lastTrade + 2);
  const COPY_AT = { [FINISHED - 3]: "sun", [FINISHED - 2]: "mon", [FINISHED - 1]: "sun", [FINISHED]: "certified" };
  const STANDINGS_AFTER = [FINISHED - 2, FINISHED - 1, FINISHED];
  const top = Math.max(FINISHED + 1, ...current.map((t) => Number(t.week) || 0));
  for (let w = top; w >= 1; w--) {
    for (const t of later.filter((x) => x.week === w + 1)) {
      for (const [pid, rid] of Object.entries(t.adds || {})) sets.get(rid)?.delete(pid);
      for (const [pid, rid] of Object.entries(t.drops || {})) sets.get(rid)?.add(pid);
    }
    if (w <= FINISHED + 1) membership.set(w, new Map([...sets].map(([rid, s]) => [rid, [...s]])));
  }

  // the schedule: one game per team per playing day
  const schedule = [];
  const seen = new Set();
  const gamesOf = (team, w) => PATTERNS[hash(team) % PATTERNS.length].map((off) => addDays(monday(w), off));
  const logs = new Map();
  const logOf = (pid) => {
    if (logs.has(pid)) return logs.get(pid);
    const team = teamOf(pid);
    const byWeek = {};
    for (let w = 1; w <= FINISHED; w++) {
      for (const date of gamesOf(team, w)) {
        const gameId = `tt-${team}-${date}`;
        if (!seen.has(gameId)) {
          seen.add(gameId);
          schedule.push({ game_id: gameId, week: w, date, status: "complete", home: { team, points: 100 }, away: { team: "OPP", points: 98 } });
        }
        const plays = unit(`${pid}|${date}|p`) > 0.08;
        const fp = plays ? half(meanOf(pid) + 14 * (unit(`${pid}|${date}|f`) - 0.5)) : null;
        (byWeek[w] ||= []).push({ date, game_id: gameId, team, opponent: "OPP", is_away_team: false, updated_at: Date.parse(`${date}T23:30:00Z`), stats: plays ? { pts: fp, sp: 1800 } : {} });
      }
    }
    logs.set(pid, byWeek);
    return byWeek;
  };
  const banked = (pid, w) => {
    const games = (logOf(pid)[w] || []).map((g) => (g.stats?.sp ? g.stats.pts : null));
    const played = games.filter((g) => g != null);
    if (!played.length) return 0;
    const lock = played.find((g) => g >= meanOf(pid) + 5);
    return lock ?? games[games.length - 1] ?? 0;
  };

  const matchups = new Map();
  const live = new Map();
  const fpts = new Map(h.rosters.map((r) => [r.rosterId, 0]));
  const standings = {};
  for (let w = 1; w <= FINISHED + 1; w++) {
    const rows = [];
    for (const [rid, players] of membership.get(w) || []) {
      const ranked = [...players].sort((a, b) => valueOf(b) - valueOf(a) || (a < b ? -1 : 1)).slice(0, 9);
      const drop = new Set([hash(`${rid}|${w}|a`) % 9, hash(`${rid}|${w}|b`) % 9]);
      const starters = ranked.filter((_, i) => !drop.has(i) || ranked.length <= 7).slice(0, SLOTS.length);
      const pts = w <= FINISHED ? starters.map((pid) => banked(pid, w)) : starters.map(() => 0);
      rows.push({ roster_id: rid, matchup_id: Math.ceil(rid / 2), starters, players, truth: pts });
      if (w <= FINISHED) fpts.set(rid, fpts.get(rid) + pts.reduce((a, b) => a + b, 0));
    }
    matchups.set(w, rows);
    if (STANDINGS_AFTER.includes(w)) standings[String(w)] = [...fpts].map(([rid, f]) => ({ roster_id: rid, wins: w, losses: 0, ties: 0, fpts: Math.round(f * 100) / 100 }));
    const at = COPY_AT[w];
    if (at) {
      const fetchedAt = at === "sun" ? `${addDays(monday(w), 6)}T23:00:00Z` : `${addDays(monday(w), 7)}T12:00:00Z`;
      live.set(w, { fetchedAt, season, week: w, leagueId: h.currentLeague.leagueId, certified: at === "certified", payload: rows.map((m) => ({ roster_id: m.roster_id, matchup_id: m.matchup_id, starters: m.starters, starters_points: m.truth, players: m.players, points: m.truth.reduce((a, b) => a + b, 0) })) });
    }
  }
  for (const p of new Set([...membership.values()].flatMap((m) => [...m.values()].flat()))) logOf(p);
  const out = {
    season,
    leagueId: h.currentLeague.leagueId,
    state: { week: FINISHED + 1, leg: FINISHED + 1, season, season_type: "regular" },
    league: { league_id: h.currentLeague.leagueId, season, status: "in_season", roster_positions: [...SLOTS, "BN"], scoring_settings: { pts: 1 }, settings: { playoff_week_start: 21 } },
    schedule,
    matchups,
    live,
    standings,
    logOf,
    banked,
  };
  built.set(h, out);
  return out;
}

/** The sample league's truth for one player-week (tests). */
export function fixtureTruth(h, pid, week) {
  return build(h).banked(pid, week);
}

/** Fetchers over the sample league, in the shape lib/tradetracker/load.js takes. */
export function trackerFixtureFetchers(h) {
  const d = build(h);
  return {
    leagueId: d.leagueId,
    async fetchJson(url, { schema } = {}) {
      const u = new URL(url);
      const p = u.pathname;
      let m;
      let data;
      if (p === "/v1/state/nba") data = d.state;
      else if ((m = p.match(/^\/v1\/league\/[^/]+\/matchups\/(\d+)$/))) {
        // Sleeper's recomputed scores: 1.5 over each slot, never to be read for banked
        data = (d.matchups.get(Number(m[1])) || []).map((r) => ({ roster_id: r.roster_id, matchup_id: r.matchup_id, starters: r.starters, starters_points: r.truth.map((x) => x + 1.5), players: r.players, points: 0 }));
      } else if (/^\/v1\/league\/[^/]+$/.test(p)) data = d.league;
      else if ((m = p.match(/^\/schedule\/nba\/regular\/(\d+)$/))) data = m[1] === d.season ? d.schedule : [];
      else if ((m = p.match(/^\/stats\/nba\/player\/([^/]+)$/))) data = u.searchParams.get("season") === d.season ? d.logOf(m[1]) : [];
      else throw new Error(`trade tracker fixture: no response for ${url}`);
      const copy = structuredClone(data);
      return schema ? schema.parse(copy) : copy;
    },
    async fetchLiveWeek(season, week) {
      const snap = d.live.get(Number(week));
      if (String(season) !== d.season || !snap) return null;
      return { ...structuredClone(snap), payload: schemas.matchups.parse(structuredClone(snap.payload)) };
    },
    async fetchStandings(season) {
      return String(season) === d.season ? structuredClone(d.standings) : null;
    },
  };
}

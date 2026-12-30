/**
 * Wires the lock-in engine to the app: the shared Sleeper client for live data, the
 * synthetic week for LEAGUE_PROVIDER=fixture, and (development only) a recorded set of
 * Sleeper responses so a past moment of a real week can be re-rendered.
 *
 * Freshness. The client's data cache serves a stale entry while it refreshes in the
 * background, so the first render after a quiet spell would show old scores under a new
 * "as of" time. NBA state and this week's matchups therefore skip the data cache and are
 * shared in-process for 30 s; the schedule, start times and current game logs use it but are
 * read again when the copy is past its lifetime (`current`, D285).
 * A final game whose log row has not landed yet reads "score updating" (lockState.js).
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { sleeperClient } from "../providers/sleeper/client.js";
import { activeLeagueId, getLeagueProvider, providerName } from "../providers/index.js";
import { createMemo } from "../util/memo.js";
import { buildWeekDesk } from "./index.js";
import { normaliseAssume, parseAssume, serialiseAssume } from "./assume.js";
import { keptAssume, validAssume, withChoices } from "./assumeView.js";
import { FIXTURE_LEAGUE_ID, FIXTURE_NOW, fixtureFetchJson, fixtureLiveWeek, fixtureMatchups, fixtureStandings } from "./fixture.js";
import { dayLabel, easternDate } from "./calendar.js";
import { tonightView } from "./tonightView.js";
import { callRows, matchupView } from "./matchupView.js";
import { boardHeader } from "./view.js";
import { unknownScores, withFork } from "./scenario.js";
import { schemas, urls } from "./load.js";
import { readSharedLocks } from "./sharedLocks.js";
import { pulseOf } from "./pulse.js";

/**
 * D254: finished seasons' game logs, parsed and checked once per process. The data cache keeps the
 * response text, so without this every board parsed and validated a few hundred of them again:
 * most of a board's CPU time. Read-only to the engine; a finished season never changes.
 */
const settled = createMemo({ ttlMs: 6 * 60 * 60_000, max: 1200 });

const PLAYERS_TIMEOUT_MS = 15_000;
const FRESH_MS = 30_000;

export const TAGS = Object.freeze({
  schedule: "lockin:schedule",
  log: (pid) => `lockin:log:${pid}`,
});

/** Client cache policy and refresh tags for an engine URL. Exported for tests. */
// M1: lifetimes for finished weeks (Sleeper serves several versions of them; nothing forever):
// an hour for a recent final week, a day once it is more than 7 days old.
const WEEK_LIFETIMES = Object.freeze({ pastWeek: "users", settledWeek: "pastLeague" });

export function policyFor(url, immutable = false, lifetime = null) {
  const u = new URL(url);
  const p = u.pathname;
  if (/^\/v1\/league\/[^/]+\/matchups\//.test(p)) return { policy: lifetime && WEEK_LIFETIMES[lifetime] ? WEEK_LIFETIMES[lifetime] : "noStore", tags: [] };
  if (/^\/v1\/league\/[^/]+\/rosters$/.test(p)) return { policy: "rosters", tags: [] };
  if (/^\/v1\/league\/[^/]+$/.test(p)) return { policy: "league", tags: [] };
  if (p === "/v1/state/nba") return { policy: "noStore", tags: [] };
  if (p.startsWith("/schedule/")) return { policy: "matchups", tags: [TAGS.schedule] };
  // lockin-sequence: listed start times; they move only on postponement, so the schedule's
  // lifetime and refresh tag fit (a postponement shows in both)
  if (p.startsWith("/scores/")) return { policy: "matchups", tags: [TAGS.schedule] };
  const log = p.match(/^\/stats\/nba\/player\/([^/]+)$/);
  if (log) return immutable ? { policy: "immutable", tags: [] } : { policy: "playerStats", tags: [TAGS.log(log[1])] };
  return { policy: "noStore", tags: [] };
}

const fresh = createMemo({ ttlMs: FRESH_MS });
// concurrent cold renders share the live week's extra reads (keyed on the plain URL and the
// read's number, so the cache-busting parameter does not defeat it)
const extra = createMemo({ ttlMs: 60_000 });

/** The engine's fetchJson over the shared client; uncached reads are shared for 30 s. */
export function sleeperFetchJson(url, { schema, immutable = false, lifetime = null, bust = false } = {}) {
  const u = new URL(url);
  const { policy, tags } = bust ? { policy: "noStore", tags: [] } : policyFor(url, immutable, lifetime);
  // D285: tagged reads are the ones a game moves
  // D276: a schedule or a log nobody has added to is not decoded again; extra reads have a new address each time
  const opts = { policy, tags, keep: policy !== "immutable" && !bust, current: tags.length > 0 };
  if (u.pathname === "/v1/players/nba") opts.timeoutMs = PLAYERS_TIMEOUT_MS;
  // `bust` (the number of one of the live week's extra reads, D168) adds a query parameter Sleeper
  // ignores, so its CDN (Cloudflare, s-maxage 60) treats it as a new entry instead of answering
  // both reads from one cached copy (checked 2026-11-25: 200, cf-cache-status MISS)
  const search = bust ? `${u.search ? `${u.search}&` : "?"}_=${Date.now()}` : u.search;
  const get = () => sleeperClient.get(`${u.pathname}${search}`, schema, opts);
  // each its own entry, so the vote is not answered by one read
  if (bust) return extra.get(`${url}#${bust}`, get);
  if (policy === "immutable") return settled.get(url, get);
  return policy === "noStore" ? fresh.get(url, get) : get();
}

/**
 * Players whose current-season log can have changed since `desk` was built: a game
 * dated today or yesterday that is not final with his box score in, or in progress.
 * Everyone else's log, every prior-season log and the players list are reused.
 */
export function playersToRefresh(desk, started = null) {
  const today = desk?.today;
  if (!today) return [];
  const y = new Date(`${today}T12:00:00Z`);
  y.setUTCDate(y.getUTCDate() - 1);
  const yesterday = y.toISOString().slice(0, 10);
  const open = (c, g) => (g.date === today || g.date === yesterday) && !(g.status === "complete" && g.played != null) && (!started || started(c.team, g.date));
  return (desk.cards || []).filter((c) => (c.weekGames || []).some((g) => open(c, g))).map((c) => c.playerId);
}

/**
 * (team, date) => true when that game has tipped (in progress or final) per a fresh
 * schedule read. A log cannot change before its game starts, so a refresh before tip
 * re-reads no logs at all. Null when the schedule could not be read.
 */
async function startedLookup(season) {
  try {
    const raw = await sleeperClient.get(`/schedule/nba/regular/${season}`, schemas.schedule, { policy: "noStore" });
    const tipped = new Set();
    for (const g of raw) if (g.status === "in_game" || g.status === "complete") for (const side of [g.home, g.away]) tipped.add(`${side.team}|${g.date}`);
    return (team, date) => tipped.has(`${team}|${date}`);
  } catch {
    return null;
  }
}

// the whole season's schedule comes back; pulseOf reads two days of it, so it is not checked row by row
const anyRows = z.array(z.unknown());
const pulses = createMemo({ ttlMs: FRESH_MS });

/** The league's pulse (D256): one state, one matchups and one schedule read, shared by every open phone. */
export function loadPulse(now = new Date()) {
  if (providerName() === "fixture") return Promise.resolve({ week: null, games: {}, rosters: {} });
  const leagueId = activeLeagueId();
  return pulses.get(leagueId, async () => {
    const read = (url, schema) => sleeperClient.get(new URL(url).pathname, schema, { policy: "noStore" });
    const state = await read(urls.state(), schemas.state);
    const [matchups, schedule] = await Promise.all([read(urls.matchups(leagueId, state.week), schemas.matchups), read(urls.schedule(state.season), anyRows)]);
    return pulseOf({ week: state.week, matchups, schedule, now });
  });
}

const directories = new WeakMap();

/**
 * The corpus's players (a Map by id, or the provider's array, toPlayer shape) -> the
 * directory the engine reads.
 */
export function playersForDesk(players) {
  if (!players || typeof players !== "object") return null;
  const hit = directories.get(players);
  if (hit) return hit;
  const pairs = Array.isArray(players) ? players.map((p) => [p?.playerId, p]) : players instanceof Map ? [...players.entries()] : null;
  if (!pairs) return null;
  const out = {};
  for (const [id, p] of pairs) {
    if (!p || !id) continue;
    const positions = p.fantasyPositions?.length ? p.fantasyPositions : p.position ? [p.position] : [];
    out[id] = { id, name: p.fullName || null, team: p.team ?? null, positions, injuryStatus: p.injuryStatus ?? null, injuryBodyPart: p.injuryBodyPart ?? null };
  }
  directories.set(players, out);
  return out;
}

/** True only where a recorded moment may be replayed: never in a production build. */
export function replayAllowed(env = process.env) {
  return env.NODE_ENV !== "production" && !!env.LOCKIN_REPLAY_DIR;
}

const REPLAY_ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const replays = createMemo({ ttlMs: 10 * 60_000 });

async function loadReplay(id) {
  if (!replayAllowed() || !REPLAY_ID.test(id || "")) return null;
  return replays.get(id, async () => {
    const file = path.join(process.env.LOCKIN_REPLAY_DIR, id, "responses.json");
    return JSON.parse(await readFile(file, "utf8"));
  });
}

/** How long one process reuses a built board, in ms (D254). */
export const DESK_HOT_MS = 60_000;
export const DESK_QUIET_MS = 10 * 60_000;
const etHour = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" });

/**
 * A minute from noon to 2 AM Eastern (when NBA games are played) and whenever a game is on or a
 * score is catching up; ten minutes otherwise, when only an injury listing or a lineup can change.
 * The refresh button and a shared lock drop the board at once either way.
 */
export function deskTtl(desk, now = Date.now()) {
  const h = Number(etHour.format(now));
  if (h >= 12 || h < 2) return DESK_HOT_MS;
  const hd = desk?.status === "in_season" ? boardHeader(desk) : null;
  return hd?.live || hd?.updating ? DESK_HOT_MS : DESK_QUIET_MS;
}

// bounded: every assumption list is its own board, and the scenario controls make many (D253)
const desks = createMemo({ ttlMs: (d) => deskTtl(d), max: 80 });
/** Drop this process's cached boards (a shared lock was just stored, D195). */
export function forgetDesks() {
  desks.clear();
}

/**
 * One roster's WeekDesk for the active provider.
 * `players`: the corpus's players Map when the caller already holds it.
 * `replay`: id of a recorded moment; ignored unless replayAllowed().
 */
export async function loadLockDesk({ rosterId, players = null, replay = null, assume = null, assumeParam = null, winOnly = false }) {
  // ?assume= as typed: parsed against the board's own slot count and checked against the
  // board without assumptions (validAssume), so out-of-range, leading-zero, lock-a-zero and
  // play-on-with-no-games tokens never reach the engine or use up the cap
  if (assumeParam != null && assume == null) {
    const plain = await loadLockDesk({ rosterId, players, replay });
    if (plain?.status !== "in_season" || !plain.slots?.length) return plain;
    const requested = parseAssume(assumeParam, { slotCount: plain.slots.length }).list;
    const valid = validAssume(requested, plain);
    const desk = valid.length ? await loadLockDesk({ rosterId, players, replay, assume: valid }) : plain;
    // D177: every mark the viewer set, honoured now or not, so the next tap keeps a lock the
    // board set aside for the moment (a score of 0 between reads) instead of erasing it
    return { ...desk, assumeKept: requested };
  }
  const id = Number(rosterId);
  // lockin-assume: the viewer's what-if lock states (the URL, or the marks kept in a cookie, D141). A board built
  // with assumptions has its own memo key and never feeds the status bar's last board.
  const list = normaliseAssume(assume);
  const ak = `${list.length ? `|a:${serialiseAssume(list)}` : ""}${winOnly ? "|win" : ""}`;
  const extra = { ...(list.length ? { assume: list } : {}), ...(winOnly ? { winOnly } : {}) };
  if (replay && replayAllowed()) {
    const rec = await loadReplay(replay).catch(() => null);
    if (rec) {
      const fetchJson = async (url, { schema } = {}) => {
        if (!(url in rec.responses)) throw new Error(`not in recording ${replay}`);
        const copy = structuredClone(rec.responses[url]);
        return schema ? schema.parse(copy) : copy;
      };
      const leagueUrl = Object.keys(rec.responses).find((u) => /\/v1\/league\/[^/]+$/.test(u));
      const leagueId = leagueUrl ? leagueUrl.split("/").pop() : activeLeagueId();
      return desks.get(`replay|${replay}|${id}${ak}`, () => buildWeekDesk({ rosterId: id, leagueId, fetchJson, now: new Date(rec.capturedAt), ...extra }));
    }
  }
  if (providerName() === "fixture") {
    return desks.get(`fixture|${id}${ak}`, () => buildWeekDesk({ rosterId: id, leagueId: FIXTURE_LEAGUE_ID, fetchJson: fixtureFetchJson, fetchLiveWeek: fixtureLiveWeek, fetchStandings: fixtureStandings, fetchMatchups: fixtureMatchups, now: FIXTURE_NOW, ...extra }));
  }
  const leagueId = activeLeagueId();
  let directory = playersForDesk(players);
  if (!directory) directory = playersForDesk(await getLeagueProvider().getPlayers().catch(() => null));
  const key = `${leagueId}|${id}`;
  return desks.get(key + ak, async () => {
    const desk = await buildWeekDesk({ rosterId: id, leagueId, fetchJson: sleeperFetchJson, fetchLiveWeek: liveWeekSnapshot, fetchStints: weekStints, fetchInjuryReport: latestInjuryReport, fetchStandings: keptStandings, fetchCallLog: weekCallLog, fetchSharedLocks: readSharedLocks, fetchMatchups: teamMatchups, players: directory, ...extra });
    if (!ak) lastDesk.set(key, desk);
    return desk;
  });
}

const lastDesk = new Map();

/**
 * The win chance if every opponent score with an unknown lock is already locked, given a built
 * board (D253's range line), or null when there is none to ask about. D254: worked out with the
 * page in one simulation pass, where the browser used to ask for a second full board on every visit.
 */
export async function lockedRangeWin(desk, { players = null, replay = null } = {}) {
  if (desk?.status !== "in_season" || desk.winProb?.now == null || !desk.opponent) return null;
  const kept = keptAssume(desk);
  const unknown = unknownScores(withChoices(matchupView(desk, {})?.oppSlots ?? [], desk, "theirs")).filter((t) => !kept.some((a) => a.side === "theirs" && a.slot === t.index));
  if (!unknown.length) return null;
  const r = await loadLockDesk({ rosterId: desk.rosterId, players, replay, assume: withFork(kept, unknown, "locked"), winOnly: true }).catch(() => null);
  return r?.win ?? null;
}

// D147: the snapshot job's last live copy of a finished week, on the repository's data branch
const SNAPSHOT_BASE = process.env.PARQUET_SNAPSHOT_BASE || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/snapshots/lineups";
const liveWeeks = createMemo({ ttlMs: (v) => (v ? 60 * 60_000 : 5 * 60_000) });
const STANDINGS_BASE = process.env.PARQUET_STANDINGS_BASE || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/snapshots/rosters";
const standingsCopies = createMemo({ ttlMs: (v) => (v ? 30 * 60_000 : 5 * 60_000) });

/** D159: the snapshot job's standings copies by games played ({ "6": rows, ... }), or null. Cached 30 minutes. */
export function keptStandings(season) {
  const url = `${STANDINGS_BASE}/${season}/by-games.json`;
  return standingsCopies.get(url, async () => {
    const res = await fetch(url, { signal: AbortSignal.timeout(5_000), next: { revalidate: 1800 } });
    return res.ok ? res.json() : null;
  });
}
const INJURY_URL = process.env.PARQUET_INJURY_REPORT_URL || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/snapshots/injury/latest.json";
const injuryReports = createMemo({ ttlMs: 5 * 60_000 });

/** D151: the newest official NBA injury report as the snapshot job keeps it, or null. Cached 5 minutes. */
export function latestInjuryReport() {
  return injuryReports.get(INJURY_URL, async () => {
    const res = await fetch(INJURY_URL, { signal: AbortSignal.timeout(5_000), next: { revalidate: 300 } });
    return res.ok ? res.json() : null;
  });
}

/** { fetchedAt, season, week, leagueId, payload } for a finished week, or null. Cached an hour. */
export function liveWeekSnapshot(season, week) {
  const url = `${SNAPSHOT_BASE}/${season}/week-${String(week).padStart(2, "0")}/latest.json`;
  return liveWeeks.get(url, async () => {
    const res = await fetch(url, { signal: AbortSignal.timeout(5_000), next: { revalidate: 3600 } });
    if (!res.ok) return null;
    return res.json();
  });
}

// D268: how soft each opponent is, rebuilt every morning by the Numbers job; six hours
const MATCHUPS_URL = process.env.PARQUET_MATCHUPS_URL || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/numbers/matchups.json";
const matchupCopies = createMemo({ ttlMs: (v) => (v ? 6 * 60 * 60_000 : 10 * 60_000) });
export function teamMatchups() {
  return matchupCopies.get(MATCHUPS_URL, async () => {
    const res = await fetch(MATCHUPS_URL, { signal: AbortSignal.timeout(4_000), next: { revalidate: 21600 } });
    return res.ok ? res.json() : null;
  });
}

// D168: the week's starter stints the snapshot job keeps (lib/lockin/stints.js); five minutes
const stintCopies = createMemo({ ttlMs: (v) => (v ? 5 * 60_000 : 60_000) });

/** { updatedAt, rosters } for the live week, or null. Never throws. */
export function weekStints(season, week) {
  const url = `${SNAPSHOT_BASE}/${season}/week-${String(week).padStart(2, "0")}/stints.json`;
  return stintCopies.get(url, async () => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4_000), next: { revalidate: 300 } });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  });
}

// D171: the app's own recorded calls (scripts/lockin/calls-and-alerts.mjs); ten minutes
const CALLS_BASE = process.env.PARQUET_CALLS_BASE || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/snapshots/calls";
const callCopies = createMemo({ ttlMs: (v) => (v ? 10 * 60_000 : 2 * 60_000) });

/** The recorded call snapshots for one roster and week, oldest first ([] when none). Never throws. */
export function weekCallLog(season, week, rosterId) {
  const url = `${CALLS_BASE}/${season}/week-${String(week).padStart(2, "0")}/roster-${rosterId}.jsonl`;
  return callCopies.get(url, async () => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4_000), next: { revalidate: 600 } });
      if (!res.ok) return [];
      return (await res.text()).split("\n").filter(Boolean).flatMap((l) => {
        try {
          return [JSON.parse(l)];
        } catch {
          return [];
        }
      });
    } catch {
      return [];
    }
  });
}

/**
 * The roster's next game night from the most recent board built in this process for
 * `week` (schedule dates do not move within a week, so any age will do), as
 * { date, day, tonight, started }; null when no such board exists. Never loads anything.
 */
export function deskNextGameNight(rosterId, week, now = new Date()) {
  const d = lastDesk.get(`${activeLeagueId()}|${Number(rosterId)}`);
  if (!d || d.status !== "in_season" || d.week !== week) return null;
  const today = easternDate(now);
  const dates = d.cards.flatMap((c) => (c.weekGames || []).map((g) => g.date)).filter((x) => x >= today).sort();
  if (!dates.length) return null;
  const started = d.cards.some((c) => (c.weekGames || []).some((g) => g.status === "complete" || g.status === "in_game"));
  return { date: dates[0], day: dayLabel(dates[0]), tonight: dates[0] === today, started };
}

/**
 * Open lock-or-hold decisions on this roster's most recent board, if one was built in
 * this process in the last 10 minutes; otherwise null. Never loads anything (the
 * status bar renders on every page and must stay at one request).
 */
export function recentDeskLiveCount(rosterId, now = Date.now(), maxAgeMs = 10 * 60_000) {
  const d = lastDesk.get(`${activeLeagueId()}|${Number(rosterId)}`);
  if (!d || d.status !== "in_season" || now - Date.parse(d.generatedAt) > maxAgeMs) return null;
  return deskCallCount(d);
}
/**
 * The matchup line for the status-bar scorebug from this roster's most recent board, if
 * one was built in this process in the last 10 minutes; otherwise null. Never loads
 * anything. -> { mine, theirs, win, next: { at, tz } | null }
 */
export function recentDeskMatchup(rosterId, now = Date.now(), maxAgeMs = 10 * 60_000) {
  const d = lastDesk.get(`${activeLeagueId()}|${Number(rosterId)}`);
  if (!d || d.status !== "in_season" || !d.opponent || now - Date.parse(d.generatedAt) > maxAgeMs) return null;
  const fin = (x) => typeof x === "number" && Number.isFinite(x);
  const mine = Math.round((d.slots || []).reduce((t, s) => t + (fin(s.banked) ? s.banked : 0), 0) * 10) / 10;
  const theirs = fin(d.opponent.bankedTotal) ? Math.round(d.opponent.bankedTotal * 10) / 10 : null;
  const w = d.winProb?.now;
  const at = deskNextMove(d, now);
  return { mine, theirs, win: fin(w) && w >= 0 && w <= 1 ? w : null, next: at ? { at, tz: d.displayTz ?? null } : null };
}

/** The calls Home lists under "Your calls" (decisions and the plan's bench moves): the badge and the page never disagree. */
export function deskCallCount(d) {
  return callRows(d).length;
}

/**
 * The first move still ahead: tonight's next listed start, a decision's deadline, or a bench
 * move the plan makes (whatIf.plan "then_start"), whichever comes first. ISO string or null.
 */
export function deskNextMove(d, now = Date.now()) {
  const tv = tonightView(d, now);
  const nextTonight = tv?.next?.at && Date.parse(tv.next.at) > now ? tv.next.at : null;
  const moveDeadlines = (d.whatIf?.plan?.actions || []).filter((a) => a.kind === "then_start").map((a) => a.deadline);
  const nextCall = [...(d.cards || []).map((c) => c.decision?.deadline), ...moveDeadlines]
    .filter((x) => x && Date.parse(x) > now)
    .sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
  return [nextTonight, nextCall].filter(Boolean).sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
}

const lastForced = new Map();
export const REFRESH_MIN_MS = 20_000;

/**
 * Plan a forced refresh for one roster: the cache tags to expire (tonight's schedule
 * and the logs of players whose games are live or finished since the last load) and the
 * in-process entries to drop. Rate-limited to one per roster per 20 s.
 * Returns { ok, tags, players, retryInMs }.
 */
export function planRefresh(rosterId, now = Date.now(), started = null) {
  const id = Number(rosterId);
  const prev = lastForced.get(id) ?? 0;
  if (now - prev < REFRESH_MIN_MS) return { ok: false, tags: [], players: [], retryInMs: REFRESH_MIN_MS - (now - prev) };
  lastForced.set(id, now);
  const key = `${activeLeagueId()}|${id}`;
  const players = playersToRefresh(lastDesk.get(key), started);
  desks.deleteWhere((k) => k === key || k.startsWith(`${key}|`)); // and its what-if boards
  // Only this roster's reads: its board, and the NBA state and this week's matchups
  // row it was built from (the shared 30 s copies other rosters may still be using).
  const last = lastDesk.get(key);
  fresh.delete(urls.state());
  if (last?.week != null) fresh.delete(urls.matchups(activeLeagueId(), last.week));
  // With a fresh schedule read showing nothing tipped since the last load, neither the
  // schedule nor any log can have changed: only state and matchups (uncached) re-read.
  const tags = [...(started && !players.length ? [] : [TAGS.schedule]), ...players.map(TAGS.log)];
  return { ok: true, tags, players, retryInMs: 0 };
}

/** planRefresh with a fresh schedule read deciding whose games have tipped. */
export async function planRefreshLive(rosterId) {
  const id = Number(rosterId);
  const prev = lastForced.get(id) ?? 0;
  if (Date.now() - prev < REFRESH_MIN_MS) return planRefresh(id);
  const desk = lastDesk.get(`${activeLeagueId()}|${id}`);
  const started = desk?.season && playersToRefresh(desk).length ? await startedLookup(desk.season) : null;
  return planRefresh(id, Date.now(), started);
}

export function isFixtureDesk(desk) {
  return desk?.leagueId === FIXTURE_LEAGUE_ID;
}

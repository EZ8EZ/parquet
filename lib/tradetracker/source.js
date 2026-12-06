/**
 * TRADE TRACKER, WIRED TO THE APP (D183). The live league through the lock engine's readers
 * (lib/lockin/source.js: the shared Sleeper client, the snapshot job's live copies and standings
 * copies) and the corpus (trades, names, the valuation, the draft index); the sample league under
 * LEAGUE_PROVIDER=fixture (lib/tradetracker/fixture.js).
 *
 * Two in-process caches, as the report card does (D181):
 * - the season index (state, league, copies): five minutes, so a new week, copy or standings copy
 *   shows up soon;
 * - the resolved slots, keyed on everything they rest on that can still change (indexFingerprint:
 *   the finished weeks, each copy's time, the standings counts, the rosters in question). Finished
 *   weeks do not change, so a read without failures is kept a day; one with a failed read a minute.
 */
import { activeLeagueId, providerName } from "../providers/index.js";
import { keptStandings, liveWeekSnapshot, sleeperFetchJson } from "../lockin/source.js";
import { createMemo } from "../util/memo.js";
import { cachedValuePlayers, pickValue } from "../valuation/index.js";
import { isPickSeasonSpent, strengthRanks } from "../picks.js";
import { buildDraftIndex, resolvePickLineage } from "../lineage/index.js";
import { ordinal, rosterName } from "../derive/describe.js";
import { indexFingerprint, readSeasonIndex, readSeasonSlots } from "./load.js";
import { trackTrades, tradeSides } from "./track.js";
import { trackerFixtureFetchers } from "./fixture.js";

const DAY = 24 * 60 * 60_000;
const indexes = createMemo({ ttlMs: (v) => (v?.status === "ok" && !v.gaps?.length ? 5 * 60_000 : 60_000) });
const slotsMemo = createMemo({ ttlMs: (v) => (v?.gaps?.length || v?.unread ? 60_000 : DAY) });

const isTrade = (t) => t.type === "trade" && (!t.status || t.status === "complete");

/** The rosters a season's trades touch. */
export function rostersTouched(trades) {
  const s = new Set();
  for (const t of trades) for (const side of tradeSides(t)) s.add(side.rosterId);
  return [...s].sort((a, b) => a - b);
}

/** Every pick a set of trades moved, resolved to the player it became where the draft has run. */
async function pickLineages(h, trades) {
  const out = new Map();
  let index = null;
  try {
    index = await buildDraftIndex(h);
  } catch {
    index = null;
  }
  for (const t of trades) {
    for (const dp of t.draftPicks || []) {
      const k = `${dp.season}|${dp.round}|${dp.rosterId}`;
      if (out.has(k)) continue;
      let l = null;
      try {
        l = index ? await resolvePickLineage(h, { season: String(dp.season), round: dp.round, originalRoster: dp.rosterId, index }) : null;
      } catch {
        l = null;
      }
      const draft = index?.bySeason?.get(String(dp.season))?.draft;
      const at = draft?.startTime ?? draft?.created ?? null;
      out.set(k, l ? { ...l, at: Number.isFinite(at) && at > 0 ? at : null } : null);
    }
  }
  return out;
}

/**
 * Every trade in the league with its tracker row, for the active provider.
 * -> { rows, season, finished, lives: [{ week, fetchedAt, certified }], runs, checks, requests, gaps,
 *      logsRead, sample, status }
 */
export async function loadTradeTracker(h) {
  const fixture = providerName() === "fixture";
  const fetchers = fixture ? trackerFixtureFetchers(h) : { fetchJson: sleeperFetchJson, fetchLiveWeek: liveWeekSnapshot, fetchStandings: keptStandings, leagueId: activeLeagueId() };
  const key = fixture ? `fixture|${h.currentLeague.leagueId}` : String(fetchers.leagueId);
  const trades = h.transactions.filter(isTrade);
  const season = String(h.currentLeague.season);
  const current = trades.filter((t) => String(t.season) === season);

  const index = await indexes.get(key, () => readSeasonIndex(fetchers));
  const usable = index.status === "ok" && index.season === season;
  const rids = rostersTouched(current);
  let slots = null;
  if (usable && current.length) {
    slots = await slotsMemo.get(`${key}|${indexFingerprint(index, rids)}`, () => readSeasonSlots(index, { ...fetchers, rosterIds: rids }));
  }

  const values = cachedValuePlayers(h);
  const valueOf = (pid) => {
    const v = values.get(pid)?.value;
    return v == null ? null : Math.round(v);
  };
  const lineages = await pickLineages(h, trades);
  const ranks = strengthRanks(h);
  const teams = h.currentLeague.totalRosters || h.rosters.length;
  const playerName = (pid) => h.players.get(pid)?.fullName ?? null;
  const spent = (s) => isPickSeasonSpent(h, s) || Number(s) < h.currentSeasonYear;
  const pickNow = (pk) => {
    const l = lineages.get(`${pk.season}|${pk.round}|${pk.originalRoster}`);
    const base = `${pk.season} ${ordinal(pk.round)}`;
    if (l?.resolved && l.playerId) return { value: valueOf(l.playerId), playerId: l.playerId, label: base };
    if (spent(pk.season)) return { value: null, label: base };
    const value = pickValue(pk.round, Number(pk.season) - h.currentSeasonYear, {
      originalTeamRank: ranks.get(pk.originalRoster),
      teams,
      playoffTeams: h.currentLeague.settings?.playoff_teams,
      season: pk.season,
    });
    return { value: Math.round(value), label: base };
  };
  const pickPlayer = (pk) => {
    const l = lineages.get(`${pk.season}|${pk.round}|${pk.originalRoster}`);
    return l?.resolved && l.playerId ? { resolved: true, playerId: l.playerId, usedBy: l.usedByRoster, at: l.at } : null;
  };
  const finished = usable ? index.finished : [];
  const rows = trackTrades(h.transactions, {
    season,
    finished: slots ? finished : [],
    weekStart: slots?.weekStart ?? new Map(),
    slot: slots?.resolved?.slot ?? (() => ({ state: "unknown", banked: null, how: null, reason: "week unread" })),
    valueOf,
    pickNow,
    pickPlayer,
    nameOf: (rid) => rosterName(h, rid),
    playerName,
    spent,
  });
  return {
    status: usable ? "ok" : "unavailable",
    sample: fixture,
    season,
    finished,
    lives: usable ? finished.map((w) => ({ week: w, fetchedAt: index.lives.get(w)?.fetchedAt ?? null, certified: !!index.lives.get(w)?.certified })) : [],
    runs: usable ? index.runs : [],
    checks: slots?.resolved?.checks ?? [],
    logsRead: slots?.logsRead ?? 0,
    requests: [...(index.requests || []), ...(slots?.requests || [])],
    gaps: [...(index.gaps || []), ...(slots?.gaps || [])],
    rows,
  };
}

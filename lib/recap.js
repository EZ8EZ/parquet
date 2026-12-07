import { seasonShares } from "./maxpf/index.js";
import { getPrincipals } from "./principals.js";
import { managerAt } from "./teamNames.data.js";
import { loadSeasonRosters } from "./metrics/skill.js";
import { rankSeasonRosters } from "./roster.js";
import { resolvedPickTimeline } from "./lineage/index.js";
import { seasonResult } from "./playoffs.js";
import { loadMaxPf } from "./maxpf/load.js";
import { describeTransaction } from "./derive/describe.js";
import { seasonAwards } from "./seasonAwards.js";

/** Plain-language read of a league status that isn't "complete", for the header's
 *  dateline note. Widened rather than a strict union - see TransactionType for the
 *  same "provider may emit values we haven't seen" reasoning. */
function statusPhrase(status) {
  if (status === "pre_draft") return "hasn't tipped off yet";
  if (status === "drafting") return "is mid-draft";
  if (status === "in_season") return "is still being played";
  return "is still in progress";
}

/**
 * ONE SEASON, FOR THE WHOLE LEAGUE (D207). The recap is the same page for every reader:
 * the champion and the final, the season's awards, the final standings, every trade and
 * the traded picks that became players. Nothing on it depends on who is looking.
 *
 * Only a season the chain itself calls complete is recapped; a season asked for by name
 * (the recap's season row) is honoured only by the same bar. With no season asked for,
 * the newest complete one.
 */
export function loadSeasonRecap(h, opts = {}) {
  // The same page for every reader, so one build per season per corpus snapshot (see loadSeasonStories).
  const bySeason = recapMemo.get(h.chain) ?? recapMemo.set(h.chain, new Map()).get(h.chain);
  const k = opts.season ? String(opts.season) : "";
  if (!bySeason.has(k)) bySeason.set(k, buildSeasonRecap(h, opts).catch((e) => (bySeason.delete(k), Promise.reject(e))));
  return bySeason.get(k);
}
const recapMemo = new WeakMap();

async function buildSeasonRecap(h, opts) {
  let idx = opts.season ? h.chain.findIndex((l) => l.season === String(opts.season) && l.status === "complete") : -1;
  for (let i = h.chain.length - 1; idx < 0 && i >= 0; i--) if (h.chain[i].status === "complete") idx = i;
  if (idx < 0) return null;
  const league = h.chain[idx];
  const season = league.season;
  const prevSeason = idx > 0 ? h.chain[idx - 1].season : null;
  const [principals, bySeason, allPickResolutions, maxpf] = await Promise.all([
    getPrincipals(h),
    loadSeasonRosters(h),
    resolvedPickTimeline(h),
    loadMaxPf().catch(() => null),
  ]);
  const rosters = bySeason.get(season);
  if (!rosters?.length) return null; // the chain says complete but the provider has no rows - degrade, don't guess

  // Named as the PERSON who held each roster that season, not whoever holds it today.
  const nameOf = (s, rosterId) => {
    const ownerId = principals.ownerAt(s, rosterId);
    const pr = ownerId ? principals.byOwnerId.get(ownerId) : undefined;
    // The name the team carried that season (D207); today's name only as a fallback.
    return principals.nameAt?.(s, rosterId) ?? (pr ? pr.teamName || pr.displayName : `Roster ${rosterId}`);
  };
  const bracket = h.brackets.get(season) ?? [];
  const result = seasonResult(season, bracket);
  // Banked weekly scores, only from the record kept for this very league.
  const mp = maxpf?.seasons?.[season]?.leagueId === league.leagueId ? maxpf.seasons[season] : null;
  const shares = seasonShares(mp, league.leagueId); // D213: lineups judged against the true max
  const standings = [...rankSeasonRosters(rosters, season, false).entries()]
    .sort((a, b) => a[1].rank - b[1].rank)
    .map(([rosterId, r]) => {
      const row = rosters.find((x) => x.rosterId === rosterId);
      const name = nameOf(season, rosterId);
      const sh = shares?.get(rosterId);
      return { rosterId, name, manager: managerAt(season, rosterId, name), ...r, ppts: row?.settings?.ppts ?? 0, ...(sh ? { banked: sh.banked, trueMax: sh.trueMax } : {}), playoffPlace: result.placeByRoster.get(rosterId) ?? null };
    });
  const weekRows = (w) => mp?.weeks?.[String(w)] ?? [];
  const weeks = [];
  for (const [w, rows] of Object.entries(mp?.weeks ?? {}))
    if (Number(w) <= (mp.regularWeeks ?? Infinity)) for (const [rosterId, , , points] of rows) weeks.push({ week: Number(w), rosterId, points });
  let finalScore = null;
  const rounds = Math.max(0, ...bracket.map((g) => g.round ?? 0));
  const st = league.settings ?? {};
  if (result.championRosterId != null && st.playoff_round_type === 0 && st.playoff_week_start && rounds) {
    const rows = weekRows(st.playoff_week_start + rounds - 1);
    const pts = (rid) => rows.find((r) => r[0] === rid)?.[3];
    const a = pts(result.championRosterId);
    const b = pts(result.runnerUpRosterId);
    if (Number.isFinite(a) && Number.isFinite(b) && a > b) finalScore = { winner: a, loser: b };
  }

  const inSeason = (t) => String(t.season) === season && t.status === "complete";
  const trades = h.transactions.filter((t) => t.type === "trade" && inSeason(t));
  const adds = new Map();
  for (const t of h.transactions)
    if ((t.type === "waiver" || t.type === "free_agent") && inSeason(t))
      for (const rid of Object.values(t.adds ?? {})) adds.set(rid, (adds.get(rid) ?? 0) + 1);
  const prevRank = new Map();
  if (prevSeason && bySeason.get(prevSeason)?.length)
    for (const [rid, r] of rankSeasonRosters(bySeason.get(prevSeason), prevSeason, false)) prevRank.set(rid, r.rank);

  const awards = seasonAwards({ standings, result, finalScore, weeks, trades, adds, prevRank, playoffTeams: Number(st.playoff_teams) || 0 });
  const champion =
    result.championRosterId != null
      ? {
          rosterId: result.championRosterId,
          name: nameOf(season, result.championRosterId),
          seed: standings.find((r) => r.rosterId === result.championRosterId)?.rank ?? null,
          runnerUpName: result.runnerUpRosterId != null ? nameOf(season, result.runnerUpRosterId) : null,
          finalScore,
        }
      : null;
  const isNewestSeason = season === h.chain[h.chain.length - 1].season;
  return {
    season,
    isNewestSeason,
    currentSeasonNote: isNewestSeason ? null : `The ${h.currentLeague.season} season ${statusPhrase(h.currentLeague.status)}.`,
    champion,
    standings,
    playoffTeams: Number(st.playoff_teams) || 0,
    awards,
    trades: [...trades]
      .sort((a, b) => a.created - b.created)
      .map((t) => ({ transactionId: t.transactionId, week: t.week, created: t.created, description: describeTransaction(h, t).replace(/^Trade - /, ""), recorded: !!t.recorded })),
    picksResolved: allPickResolutions.filter((p) => p.season === season),
  };
}

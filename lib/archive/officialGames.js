/**
 * D228: the official result of each regular-season game, for the league archive
 * (scripts/history/backfill.mjs). Sleeper re-serves past lock-in weeks with recomputed scores, but
 * each roster's record string (rosters[].metadata.record, one W/L/T per regular-season week) stays
 * the official result.
 * matchupsByWeek: { week: Sleeper matchup rows }. -> [{ week, matchupId, a, b, winner, servedPoints, servedAgrees }]
 */
export function officialGames(rosters, matchupsByWeek, regularWeeks) {
  const rec = new Map(rosters.map((r) => [r.roster_id, String(r.metadata?.record ?? "")]));
  const games = [];
  for (let w = 1; w <= regularWeeks; w++) {
    const rows = matchupsByWeek[w] || [];
    const byId = new Map();
    for (const row of rows) if (row.matchup_id != null) (byId.get(row.matchup_id) ?? byId.set(row.matchup_id, []).get(row.matchup_id)).push(row);
    for (const [mid, pair] of byId) {
      if (pair.length !== 2) continue;
      const [a, b] = pair;
      const ra = rec.get(a.roster_id)?.[w - 1] ?? null;
      const rb = rec.get(b.roster_id)?.[w - 1] ?? null;
      const winner = ra === "W" ? a.roster_id : rb === "W" ? b.roster_id : ra === "T" ? "tie" : null;
      const served = a.points > b.points ? a.roster_id : b.points > a.points ? b.roster_id : "tie";
      games.push({ week: w, matchupId: mid, a: a.roster_id, b: b.roster_id, winner, servedPoints: { [a.roster_id]: a.points, [b.roster_id]: b.points }, servedAgrees: winner == null ? null : winner === served });
    }
  }
  return games;
}


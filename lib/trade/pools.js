/**
 * What can be traded and with whom, for the trade desk and the finder (D272). `ranking` is lib/roster.js
 * leagueValueRanking.
 * @param {import('../history.js').LeagueHistory} h
 */
export function tradePools(h, ranking) {
  // every rostered player and owned pick, dearest first; picks are priced by who owes them
  const players = ranking
    .flatMap((r) =>
      r.valued.map((v) => ({
        id: v.playerId,
        name: v.name,
        team: v.team,
        position: v.position,
        age: v.age,
        value: v.value,
        owner: r.teamName ?? r.ownerName,
        ownerRosterId: r.rosterId,
      })),
    )
    .sort((a, b) => b.value - a.value);
  const picks = ranking
    .flatMap((r) =>
      r.picks.picks.map((p) => ({
        id: `${p.season}-${p.round}-${p.originalRoster}`,
        season: p.season,
        round: p.round,
        originalRosterId: p.originalRoster,
        label: p.label,
        value: p.value,
        owner: r.teamName ?? r.ownerName,
        ownerRosterId: r.rosterId,
      })),
    )
    .sort((a, b) => b.value - a.value);
  const partners = ranking
    .filter((r) => r.rosterId !== h.me.rosterId)
    .map((r) => {
      const ownerId = h.rostersById.get(r.rosterId)?.ownerId;
      const user = ownerId ? h.usersById.get(ownerId) : undefined;
      return {
        rosterId: r.rosterId,
        name: r.teamName ?? r.ownerName,
        avatarId: user?.avatar ?? null,
        teamLogoUrl: user?.teamLogoUrl ?? null,
      };
    });
  return { players, picks, partners };
}

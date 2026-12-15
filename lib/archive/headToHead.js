/**
 * All-time head-to-head between managers (D229), from the league archive's OFFICIAL winners: the
 * regular season from results.json (each game's winner read off the rosters' record strings, not
 * Sleeper's re-served scores, D228) and the playoffs from the winners bracket. Keyed by the PERSON
 * who held each roster that season (ownerAt), so a roster that changed hands does not hand one
 * manager's games to the next. Pure.
 */

/**
 * @param {{ season: string, games: { week: number, a: number, b: number, winner: number|"tie"|null }[], winners?: { r: number, t1?: number, t2?: number, w?: number|null }[] }[]} seasons
 * @param {(season: string, rosterId: number) => string|null} ownerAt
 * @param {string} ownerId the manager the record is for
 * @returns {{ ownerId: string, rosterId: number, wins: number, losses: number, ties: number, playoffWins: number, playoffLosses: number, games: number, last: { season: string, label: string, result: "W"|"L"|"T" } }[]}
 *   one row per opponent, most games first
 */
export function headToHead(seasons, ownerAt, ownerId) {
  const by = new Map();
  const row = (opp, oppRoster) => {
    if (!by.has(opp)) by.set(opp, { ownerId: opp, rosterId: oppRoster, wins: 0, losses: 0, ties: 0, playoffWins: 0, playoffLosses: 0, games: 0, last: null, order: -1 });
    return by.get(opp);
  };
  const seen = (r, order, season, label, result, oppRoster) => {
    r.games++;
    if (order >= r.order) Object.assign(r, { order, rosterId: oppRoster, last: { season, label, result } });
  };
  for (const s of [...seasons].sort((x, y) => x.season.localeCompare(y.season))) {
    const base = Number(s.season) * 1000;
    for (const g of s.games ?? []) {
      if (g.winner == null) continue; // no official result for this game: leave it out, never guess
      const oa = ownerAt(s.season, g.a);
      const ob = ownerAt(s.season, g.b);
      if (!oa || !ob || oa === ob) continue;
      const mineA = oa === ownerId;
      if (!mineA && ob !== ownerId) continue;
      const opp = mineA ? ob : oa;
      const oppRoster = mineA ? g.b : g.a;
      const me = mineA ? g.a : g.b;
      const r = row(opp, oppRoster);
      const result = g.winner === "tie" ? "T" : g.winner === me ? "W" : "L";
      if (result === "W") r.wins++;
      else if (result === "L") r.losses++;
      else r.ties++;
      seen(r, base + g.week, s.season, `${s.season} week ${g.week}`, result, oppRoster);
    }
    for (const g of s.winners ?? []) {
      if (g.t1 == null || g.t2 == null || g.w == null) continue;
      const o1 = ownerAt(s.season, g.t1);
      const o2 = ownerAt(s.season, g.t2);
      if (!o1 || !o2 || o1 === o2) continue;
      const mine1 = o1 === ownerId;
      if (!mine1 && o2 !== ownerId) continue;
      const opp = mine1 ? o2 : o1;
      const oppRoster = mine1 ? g.t2 : g.t1;
      const me = mine1 ? g.t1 : g.t2;
      const r = row(opp, oppRoster);
      const won = g.w === me;
      if (won) r.playoffWins++;
      else r.playoffLosses++;
      seen(r, base + 100 + g.r, s.season, `${s.season} playoffs, round ${g.r}`, won ? "W" : "L", oppRoster);
    }
  }
  return [...by.values()]
    .map(({ order, ...r }) => r) // eslint-disable-line no-unused-vars
    .sort((x, y) => y.games - x.games || y.wins + y.playoffWins - (x.wins + x.playoffWins) || x.ownerId.localeCompare(y.ownerId));
}

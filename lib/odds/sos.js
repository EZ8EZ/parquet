/**
 * WHO YOU'VE PLAYED, WHO'S LEFT (D187): strength of schedule and wins against expected, for EZ Bets.
 *
 * The futures already play the rest of the season on Sleeper's real pairings (scripts/odds/
 * make-board.mjs), so an unbalanced schedule is priced in. This makes it visible:
 *  - schedule so far / left: the average model level (mu, projected points a week) of the
 *    opponents met or still to meet, each game counted (an opponent met twice counts twice),
 *    ranked across the league, #1 the hardest;
 *  - wins against expected: official wins minus the sum, over the weeks played, of the model's
 *    chance of beating that week's actual opponent;
 *  - each game's result, only where the official standings settle it (D159): never from
 *    Sleeper's re-served past matchup scores (D146, D157).
 *
 * Pure. make-board.mjs computes it into the board as `sos`; the page reads it through sosView.
 */

const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;

/** Error function, Abramowitz and Stegun 7.1.26 (max error 1.5e-7). */
function erf(x) {
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}

/**
 * The chance a team at level muA outscores one at muB in a week, when each side's score is its
 * level plus normal noise of sd `sd` (the same draw the simulation makes for one game). Pure.
 */
export function winChance(muA, muB, sd) {
  if (!(sd > 0)) return muA > muB ? 1 : muA < muB ? 0 : 0.5;
  // A - B ~ Normal(muA - muB, 2 sd^2): Phi(d / (sd sqrt 2)) = (1 + erf(d / 2sd)) / 2
  return 0.5 * (1 + erf((muA - muB) / (2 * sd)));
}

/** One week's head-to-head pairs from Sleeper's matchups (two rosters per matchup_id). */
export function pairsOf(matchups) {
  const by = {};
  for (const x of matchups || []) if (x?.matchup_id != null) (by[x.matchup_id] ||= []).push(x.roster_id);
  return Object.values(by).filter((p) => p.length === 2);
}

/**
 * Settle each game of a span of weeks from the official standings alone. games: [{ week, a, b }];
 * wins: Map rosterId -> official wins over the span. Every assignment of winners that gives each
 * roster exactly its wins is found (depth-first, pruned); a game whose winner is the same in all of
 * them is settled, any other stays unknown. -> Map(game index -> winning rosterId | null), or null
 * when no assignment fits (the copies disagree with the pairings) or the search is cut off.
 */
export function settleSpan(games, wins, { maxNodes = 5_000_000 } = {}) {
  const left = new Map([...wins].map(([k, v]) => [k, v]));
  // games each roster still has to play after index i, to prune
  const gamesAfter = games.map(() => new Map());
  const tally = new Map();
  for (let i = games.length - 1; i >= 0; i--) {
    gamesAfter[i] = new Map(tally);
    for (const r of [games[i].a, games[i].b]) tally.set(r, (tally.get(r) ?? 0) + 1);
  }
  for (const [r, n] of tally) if (!left.has(r) || left.get(r) < 0 || left.get(r) > n) return null;
  const seen = games.map(() => new Set());
  const pick = new Array(games.length);
  let nodes = 0;
  let found = 0;
  let cut = false;
  const feasible = (i) => {
    // after game i, each roster in it needs 0 <= wins left <= games left
    for (const r of [games[i].a, games[i].b]) {
      const need = left.get(r);
      if (need < 0 || need > (gamesAfter[i].get(r) ?? 0)) return false;
    }
    return true;
  };
  const walk = (i) => {
    if (cut) return;
    if (++nodes > maxNodes) {
      cut = true;
      return;
    }
    if (i === games.length) {
      found++;
      for (let k = 0; k < games.length; k++) seen[k].add(pick[k]);
      return;
    }
    // stop exploring a game once both winners are known to occur: only settledness matters
    for (const w of [games[i].a, games[i].b]) {
      left.set(w, left.get(w) - 1);
      pick[i] = w;
      if (feasible(i)) walk(i + 1);
      left.set(w, left.get(w) + 1);
      if (cut) return;
    }
  };
  walk(0);
  if (cut || !found) return null;
  return new Map(games.map((_, k) => [k, seen[k].size === 1 ? [...seen[k]][0] : null]));
}

/**
 * Each played game's result from the official standings (D159). pairsByWeek: { [week]: [[a, b]] };
 * byGames: Map(games played -> standings rows { roster_id, wins, losses, ties, fpts }), the copy
 * after week g filed under g; lastWeek: the last finished week. Consecutive copies bracket spans of
 * weeks; inside a span a game is settled when every way of splitting the span's official wins gives
 * it the same winner. A one-week span also gives both totals (the change in season points).
 * -> { results: Map("week:rosterId" -> { r: "W" | "L" | null, pf?, pa? }), spans: [{ from, to, settled, games }] }.
 */
export function officialResults(pairsByWeek, byGames, lastWeek) {
  const counts = [0, ...[...byGames.keys()].filter((g) => g >= 1 && g <= lastWeek)].sort((a, b) => a - b);
  const results = new Map();
  const spans = [];
  const row = (g, rid) => (g === 0 ? { wins: 0, losses: 0, ties: 0, fpts: 0 } : byGames.get(g)?.find((x) => x.roster_id === rid));
  for (let i = 1; i < counts.length; i++) {
    const from = counts[i - 1] + 1;
    const to = counts[i];
    const games = [];
    for (let w = from; w <= to; w++) for (const [a, b] of pairsByWeek[w] || []) games.push({ week: w, a, b });
    const ids = [...new Set(games.flatMap((g) => [g.a, g.b]))];
    const delta = (rid, k) => {
      const after = row(to, rid);
      const before = row(from - 1, rid);
      return after && before ? (after[k] ?? 0) - (before[k] ?? 0) : null;
    };
    const wins = new Map(ids.map((rid) => [rid, delta(rid, "wins")]));
    const tied = ids.some((rid) => delta(rid, "ties") !== 0);
    const settled = !tied && ids.every((rid) => Number.isInteger(wins.get(rid))) ? settleSpan(games, wins) : null;
    let nSettled = 0;
    games.forEach((g, k) => {
      const winner = settled?.get(k) ?? null;
      if (winner != null) nSettled++;
      for (const [me, opp] of [[g.a, g.b], [g.b, g.a]]) {
        const res = { r: winner == null ? null : winner === me ? "W" : "L" };
        if (from === to) {
          const pf = delta(me, "fpts");
          const pa = delta(opp, "fpts");
          if (typeof pf === "number" && typeof pa === "number") Object.assign(res, { pf: r2(pf), pa: r2(pa) });
        }
        results.set(`${g.week}:${me}`, res);
      }
    });
    spans.push({ from, to, games: games.length, settled: nSettled });
  }
  return { results, spans };
}

const rankDesc = (vals) => vals.map((v) => 1 + vals.filter((x) => x > v + 1e-9).length);

/**
 * The board's schedule section. teams: [{ rosterId, team, manager }]; mu: Map rosterId -> model
 * level (points a week); pairsByWeek: { [week]: [[a, b]] } for every regular-season week;
 * playedThrough: the last week the official record counts; regEnd: the last regular-season week;
 * wins: Map rosterId -> official wins (a tie counts half); sd: the per-game spread of one side's
 * score (weekly spread and level uncertainty together); results: officialResults(...).results.
 * -> { through, fromWeek, regEnd, leagueMean, sd, teams: [{ rosterId, team, manager, mu, muRank,
 *    played: { avg, rank, n }, left: { avg, rank, n }, wins, expWins, vsExp, winsSd, games: [{ w, opp, r?, pf?, pa? }] }] }
 */
export function scheduleStrength({ teams, mu, pairsByWeek, playedThrough, regEnd, wins, sd, results = new Map() }) {
  const ids = teams.map((t) => t.rosterId);
  const games = new Map(ids.map((id) => [id, []]));
  for (let w = 1; w <= regEnd; w++) {
    for (const [a, b] of pairsByWeek[w] || []) {
      for (const [me, opp] of [[a, b], [b, a]]) {
        if (!games.has(me)) continue;
        const g = { w, opp };
        if (w <= playedThrough) {
          const res = results.get(`${w}:${me}`);
          if (res?.r) g.r = res.r;
          if (typeof res?.pf === "number") Object.assign(g, { pf: res.pf, pa: res.pa });
        }
        games.get(me).push(g);
      }
    }
  }
  const avgOpp = (id, part) => {
    const gs = games.get(id).filter((g) => (part === "played" ? g.w <= playedThrough : g.w > playedThrough));
    return { n: gs.length, avg: gs.length ? gs.reduce((s, g) => s + mu.get(g.opp), 0) / gs.length : null };
  };
  const played = ids.map((id) => avgOpp(id, "played"));
  const left = ids.map((id) => avgOpp(id, "left"));
  const rankOf = (xs) => {
    const ranks = rankDesc(xs.map((x) => (x.avg == null ? -Infinity : x.avg)));
    return xs.map((x, i) => (x.avg == null ? null : ranks[i]));
  };
  const playedRank = rankOf(played);
  const leftRank = rankOf(left);
  const muRank = rankDesc(ids.map((id) => mu.get(id)));
  const leagueMean = ids.reduce((s, id) => s + mu.get(id), 0) / ids.length;
  return {
    through: playedThrough,
    fromWeek: playedThrough + 1,
    regEnd,
    leagueMean: r1(leagueMean),
    sd: r1(sd),
    teams: teams.map((t, i) => {
      const id = t.rosterId;
      const ps = games.get(id).filter((g) => g.w <= playedThrough).map((g) => winChance(mu.get(id), mu.get(g.opp), sd));
      const exp = ps.reduce((s, p) => s + p, 0);
      const w = wins.get(id) ?? 0;
      return {
        rosterId: id,
        team: t.team,
        manager: t.manager ?? null,
        mu: r1(mu.get(id)),
        muRank: muRank[i],
        played: { avg: played[i].avg == null ? null : r1(played[i].avg), rank: playedRank[i], n: played[i].n },
        left: { avg: left[i].avg == null ? null : r1(left[i].avg), rank: leftRank[i], n: left[i].n },
        wins: w,
        expWins: r2(exp),
        vsExp: r2(w - exp),
        // the ordinary spread of wins around that expectation, sqrt(sum p(1 - p)), for scale
        winsSd: r2(Math.sqrt(ps.reduce((s, p) => s + p * (1 - p), 0))),
        games: games.get(id),
      };
    }),
  };
}

const isNum = (x) => typeof x === "number" && Number.isFinite(x);

/** The schedule section's problem, or null when it is well formed or absent (boards before D187). */
export function sosProblem(s) {
  if (s == null) return null;
  if (typeof s !== "object") return "sos: not an object";
  if (!Number.isInteger(s.through) || s.through < 0 || !Number.isInteger(s.regEnd) || s.regEnd < s.through) return "sos: weeks";
  if (!isNum(s.leagueMean) || !isNum(s.sd)) return "sos: method";
  if (!Array.isArray(s.teams) || s.teams.length < 2) return "sos: teams";
  const ids = new Set(s.teams.map((t) => t?.rosterId));
  for (const t of s.teams) {
    if (typeof t.team !== "string" || !isNum(t.rosterId) || !isNum(t.mu)) return "sos: team";
    for (const k of ["played", "left"]) {
      const p = t[k];
      if (!p || !Number.isInteger(p.n) || (p.n > 0 && !(isNum(p.avg) && Number.isInteger(p.rank) && p.rank >= 1 && p.rank <= s.teams.length))) return `sos: ${k}`;
    }
    if (!isNum(t.wins) || !isNum(t.expWins) || !isNum(t.vsExp)) return "sos: wins";
    if (!Array.isArray(t.games)) return "sos: games";
    for (const g of t.games) {
      if (!Number.isInteger(g?.w) || !ids.has(g.opp) || g.opp === t.rosterId) return "sos: game";
      if (g.r != null && !["W", "L"].includes(g.r)) return "sos: result";
    }
  }
  return null;
}

/** A signed figure with a true minus: +1.4, −0.6, 0.0. */
export const signed = (x, d = 1) => (x > 0 ? `+${x.toFixed(d)}` : x < 0 ? `−${Math.abs(x).toFixed(d)}` : (0).toFixed(d));

/**
 * The page's view of the section, or null when the board has none (or a malformed one).
 * -> { through, fromWeek, regEnd, n, unsettled, rows: [...] } with rows in standings order (wins,
 * then the model's level), each: { rosterId, team, mine, record, played, left, vsExp, vsExpText,
 * tone, expWins, playedGames: [{ w, opp, oppTeam, r, pf, pa, again }], leftOpps: [{ opp, oppTeam,
 * oppRank, weeks, meetings }] }.
 */
export function sosView(s, meRosterId = null) {
  if (!s || sosProblem(s)) return null;
  const byId = new Map(s.teams.map((t) => [t.rosterId, t]));
  const n = s.teams.length;
  let unsettled = 0;
  const rows = s.teams.map((t) => {
    const playedGames = t.games
      .filter((g) => g.w <= s.through)
      .map((g) => ({ w: g.w, opp: g.opp, oppTeam: byId.get(g.opp)?.team ?? `Roster ${g.opp}`, r: g.r ?? null, pf: g.pf ?? null, pa: g.pa ?? null, again: t.games.filter((x) => x.opp === g.opp && x.w > s.through).map((x) => x.w) }));
    unsettled += playedGames.filter((g) => !g.r).length;
    const leftBy = new Map();
    for (const g of t.games.filter((x) => x.w > s.through)) {
      if (!leftBy.has(g.opp)) leftBy.set(g.opp, []);
      leftBy.get(g.opp).push(g.w);
    }
    const leftOpps = [...leftBy].map(([opp, weeks]) => ({ opp, oppTeam: byId.get(opp)?.team ?? `Roster ${opp}`, oppRank: byId.get(opp)?.muRank ?? null, weeks, meetings: t.games.filter((x) => x.opp === opp).length }));
    const losses = playedGames.length - t.wins;
    const v = r1(t.vsExp);
    return {
      rosterId: t.rosterId,
      team: t.team,
      manager: t.manager,
      mine: meRosterId != null && t.rosterId === meRosterId,
      record: Number.isInteger(t.wins) ? `${t.wins}–${losses}` : `${t.wins.toFixed(1)}–${(playedGames.length - t.wins).toFixed(1)}`,
      wins: t.wins,
      mu: t.mu,
      muRank: t.muRank,
      played: t.played,
      left: t.left,
      expWins: t.expWins,
      winsSd: typeof t.winsSd === "number" ? t.winsSd : null,
      vsExp: t.vsExp,
      vsExpText: signed(v),
      // record ahead of the points (positive) or behind; within half a win reads as level
      tone: v >= 0.5 ? "ahead" : v <= -0.5 ? "behind" : "level",
      playedGames,
      leftOpps,
    };
  });
  rows.sort((a, b) => b.wins - a.wins || b.mu - a.mu || a.team.localeCompare(b.team));
  return { through: s.through, fromWeek: s.fromWeek ?? s.through + 1, regEnd: s.regEnd, n, leagueMean: s.leagueMean, sd: s.sd, unsettled: unsettled / 2, rows };
}

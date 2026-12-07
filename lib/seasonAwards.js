/**
 * ONE SEASON'S AWARDS (D207). The recap's trophy shelf for a single season, from that
 * season's record only: standings, the bracket, banked weekly scores, trades and waiver
 * adds. The league-wide /awards page grades whole careers; this answers "who won what
 * in 2024-25?".
 *
 * Pure: every input is handed in. An award with no data, or with no clear winner, is left
 * out rather than guessed.
 */
import { ordinal } from "./derive/describe.js";

const one = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const thousands = (n) => one(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const rec = (r) => `${r.wins}-${r.losses}${r.ties ? `-${r.ties}` : ""}`;

/** The single best by `score`, or null when the best is tied (no clear winner). */
function sole(rows, score) {
  const sorted = rows.filter((r) => Number.isFinite(score(r))).sort((a, b) => score(b) - score(a));
  if (!sorted.length) return null;
  if (sorted.length > 1 && score(sorted[1]) === score(sorted[0])) return null;
  return sorted[0];
}

/**
 * @param {object} p
 * @param {Array<{rosterId:number,name:string,rank:number,wins:number,losses:number,ties?:number,fpts:number,ppts?:number,banked?:number,trueMax?:number}>} p.standings
 *   final standings, rank 1 first
 * @param {{championRosterId:number|null, runnerUpRosterId:number|null}} p.result
 * @param {{winner:number, loser:number}|null} [p.finalScore]
 * @param {Array<{week:number, rosterId:number, points:number}>} [p.weeks] regular-season banked scores
 * @param {Array<{rosterIds:number[]}>} [p.trades] that season's trades
 * @param {Map<number, number>|Record<number,number>} [p.adds] waiver and free-agent adds by roster
 * @param {Map<number, number>} [p.prevRank] last season's final rank by roster
 * @param {number} [p.playoffTeams]
 * @returns {Array<{id:string,title:string,rosterId:number,name:string,stat:string}>}
 */
export function seasonAwards({ standings, result, finalScore = null, weeks = [], trades = [], adds = {}, prevRank = new Map(), playoffTeams = 0 }) {
  if (!standings?.length) return [];
  const byId = new Map(standings.map((r) => [r.rosterId, r]));
  const out = [];
  const award = (id, title, row, stat) => row && out.push({ id, title, rosterId: row.rosterId, name: row.name, stat });

  const champ = byId.get(result?.championRosterId);
  if (champ) {
    const ru = byId.get(result.runnerUpRosterId);
    award("champion", "Champion", champ, ru ? `Beat ${ru.name}${finalScore ? ` ${one(finalScore.winner)}-${one(finalScore.loser)}` : ""}` : "Won the final");
  }
  award("regular-season", "Best record", standings[0], `${rec(standings[0])}, 1st of ${standings.length}`);

  const pf = sole(standings, (r) => r.fpts);
  award("most-points", "Most points", pf, `${thousands(pf?.fpts ?? 0)} points`);

  let best = null;
  let tied = false;
  for (const w of weeks) {
    if (!Number.isFinite(w.points)) continue;
    if (!best || w.points > best.points) [best, tied] = [w, false];
    else if (w.points === best.points && w.rosterId !== best.rosterId) tied = true;
  }
  if (best && !tied) award("best-week", "Best week", byId.get(best.rosterId), `${one(best.points)} in week ${best.week}`);

  // D213: against the true max (the whole roster's best lineup) where the record has it, else Sleeper's ppts
  const onMax = standings.every((r) => r.trueMax > 0);
  const rate = onMax ? (r) => (r.banked > 0 ? r.banked / r.trueMax : NaN) : (r) => (r.ppts > 0 && r.fpts > 0 ? r.fpts / r.ppts : NaN);
  const sharp = sole(standings, rate);
  award("sharpest", "Sharpest lineups", sharp, sharp ? `${(rate(sharp) * 100).toFixed(1)}% of ${onMax ? "the true max" : "possible points"} banked` : "");

  const jump = (r) => (prevRank.has(r.rosterId) ? prevRank.get(r.rosterId) - r.rank : NaN);
  const climb = sole(standings, jump);
  if (climb && jump(climb) >= 3) award("most-improved", "Most improved", climb, `${ordinal(prevRank.get(climb.rosterId))} to ${ordinal(climb.rank)}`);

  if (playoffTeams > 0) {
    const pfRank = new Map([...standings].sort((a, b) => b.fpts - a.fpts).map((r, i) => [r.rosterId, i + 1]));
    const missed = standings.filter((r) => r.rank > playoffTeams).sort((a, b) => pfRank.get(a.rosterId) - pfRank.get(b.rosterId))[0];
    if (missed && pfRank.get(missed.rosterId) <= playoffTeams)
      award("hard-luck", "Hard luck", missed, `${ordinal(pfRank.get(missed.rosterId))} in points, missed the playoffs`);
  }

  const tradeCount = new Map();
  for (const t of trades) for (const rid of new Set(t.rosterIds ?? [])) tradeCount.set(rid, (tradeCount.get(rid) ?? 0) + 1);
  const dealer = sole(standings, (r) => tradeCount.get(r.rosterId) ?? 0);
  if (dealer && tradeCount.get(dealer.rosterId) >= 3) award("trade-machine", "Trade machine", dealer, `${tradeCount.get(dealer.rosterId)} trades`);

  const addOf = (rid) => (adds instanceof Map ? adds.get(rid) : adds[rid]) ?? 0;
  const hawk = sole(standings, (r) => addOf(r.rosterId));
  if (hawk && addOf(hawk.rosterId) >= 10) award("waiver-hawk", "Waiver hawk", hawk, `${addOf(hawk.rosterId)} pickups`);

  return out;
}

/**
 * THE ROOKIE DRAFT LOTTERY (D208), as the league runs it. The six teams that miss the playoffs go
 * into a draft-odds simulator that draws all six slots. The first draw is weighted 20/20/20/15/15/10
 * from the worst record up; each later slot is drawn from the teams left, by the same weights.
 * Pure: the exact chances, not a simulation.
 */
export const LOTTERY_WEIGHTS = [20, 20, 20, 15, 15, 10];
export const LOTTERY_TEAMS = LOTTERY_WEIGHTS.length;

/**
 * Seasons whose lottery was seeded by hand-kept true max PF, lowest first, instead of record (D215).
 * Keyed by the season that set the order: "2024" is the 2025 draft. The same six teams go in either way.
 */
export const MAXPF_SEEDED = new Set(["2024"]);

/**
 * slotOdds()[i][k]: the chance that the team with the (i+1)-th worst record among the six lands
 * slot k+1. Exact, over all 720 draw orders.
 */
export function slotOdds(weights = LOTTERY_WEIGHTS) {
  const n = weights.length;
  const out = Array.from({ length: n }, () => new Array(n).fill(0));
  const walk = (left, slot, p) => {
    if (!left.length) return;
    const total = left.reduce((t, i) => t + weights[i], 0);
    for (const i of left) {
      const q = p * (weights[i] / total);
      out[i][slot] += q;
      walk(
        left.filter((j) => j !== i),
        slot + 1,
        q,
      );
    }
  };
  walk([...weights.keys()], 0, 1);
  return out;
}

/** The chance of the No. 1 slot for the (i+1)-th worst record among the six. */
export const firstPickOdds = (i, weights = LOTTERY_WEIGHTS) =>
  weights[i] / weights.reduce((t, w) => t + w, 0);

/**
 * D227: who holds each first-round pick of a draft. traded: Sleeper's /traded_picks rows
 * ({ season, round, roster_id: the original team, owner_id: the holder now }). A pick never traded
 * stays with its team. -> Map original rosterId -> holder rosterId, for the given rosters.
 */
export function firstRoundHolders(rosterIds, traded, draftSeason) {
  const out = new Map(rosterIds.map((r) => [r, r]));
  for (const p of traded || []) {
    if (String(p.season) !== String(draftSeason) || Number(p.round) !== 1) continue;
    if (out.has(p.roster_id) && p.owner_id != null) out.set(p.roster_id, p.owner_id);
  }
  return out;
}

/**
 * D227: a chance per original pick (Map original -> p) summed by who holds it now.
 * -> Map holder -> { p, picks: original rosterIds, own first }. Holders of no pick are left out.
 */
export function chancesByHolder(byOriginal, holders) {
  const out = new Map();
  for (const [orig, p] of byOriginal) {
    const h = holders.get(orig) ?? orig;
    const row = out.get(h) ?? { p: 0, picks: [] };
    row.p += p;
    row.picks.push(orig);
    out.set(h, row);
  }
  for (const [h, row] of out) row.picks.sort((a, b) => (a === h ? -1 : b === h ? 1 : 0));
  return out;
}

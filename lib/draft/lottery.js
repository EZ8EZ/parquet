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

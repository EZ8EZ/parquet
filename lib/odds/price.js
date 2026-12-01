/**
 * Fair prices (D148): American odds that say the model's chance, with no house margin, rounded
 * to the usual sportsbook steps (to the step whose chance is nearest the model's). A team that
 * never won in the simulations gets the longest step; one that always did, the shortest.
 */
export const LADDER = [
  -10000, -5000, -3000, -2500, -2000, -1500, -1000, -800, -600, -500, -400, -350, -300, -250, -200, -175, -150, -130, -120, -110, 100, 110, 120, 130, 140, 150, 160, 175, 200, 225, 250, 275, 300, 325, 350, 375, 400, 425, 450, 475, 500, 550, 600, 650, 700, 750, 800, 900, 1000, 1100, 1200, 1400, 1500, 1600, 1800, 2000, 2200, 2500, 2800, 3000, 3300, 3500, 4000, 4500, 5000, 6000, 6600, 7500, 8000, 10000, 12500, 15000, 20000, 25000, 30000, 50000,
];

/** The chance an American price says: +450 -> 0.182, -150 -> 0.6. */
export const impliedOf = (odds) => (odds > 0 ? 100 / (odds + 100) : -odds / (-odds + 100));

/** The ladder price nearest a chance p (nearest in chance, not in odds). */
export function fairOdds(p) {
  if (!(p > 0)) return LADDER.at(-1);
  if (p >= 1) return LADDER[0];
  let best = LADDER[0];
  for (const o of LADDER) if (Math.abs(impliedOf(o) - p) < Math.abs(impliedOf(best) - p)) best = o;
  return best;
}

export const fmtOdds = (o) => (o > 0 ? `+${o}` : `${o}`);

/**
 * D162: what a book would post. A line is offered when its fair price falls between +10000 and -2500 on
 * the ladder (a chance from about 1% to 96%): below +10000 the chance rests on too few simulated
 * seasons to price, above -2500 the outcome is close enough to settled that a book takes it down. A
 * two-way market (to make the playoffs) needs both sides in range, so its Yes runs +2500 to -2500.
 */
export const OFFER = Object.freeze({ min: impliedOf(10000), max: impliedOf(-2500) });
export const offered = (p) => p >= OFFER.min && p <= OFFER.max;

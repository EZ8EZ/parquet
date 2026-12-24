/** The sample league's schedule for the Season tab (D271): roster 1's 20 weeks, week 4 against roster 2 as its desk has it. My own finals come from the sample standings. */
const OPP = [5, 9, 12, 2, 7, 3, 11, 14, 6, 10, 8, 13, 4, 5, 9, 12, 2, 7, 3, 11];

export function fixtureSeason(rosterId) {
  if (Number(rosterId) !== 1) return null;
  return {
    games: OPP.map((opp, i) => ({ w: i + 1, opp, ...(i < 3 ? { r: "WLW"[i] } : {}), ...(i === 1 ? { pa: 188.5 } : i === 2 ? { pa: 151 } : {}) })),
    levels: new Map(Array.from({ length: 14 }, (_, i) => [i + 1, 172 + ((i * 7) % 29)])),
    expWins: 1.7,
    through: 3,
    regEnd: 20,
  };
}

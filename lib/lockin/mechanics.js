/**
 * THE LOCK RULES LEDGER (D243). Every change to how the lock rule decides is one entry here, newest
 * last. The History tab re-grades every finished week with the rules as they are now (callLog.js
 * seasonReplay over review.js), stores each version's grades (lib/lockin/regrade.js), and shows which
 * weeks moved when the rules changed, so an early-season week graded under old rules never misleads.
 *
 * Kept honest by mechanics.test.js: it runs the rule on a fixed made-up player and compares the
 * result with the newest entry's `fingerprint`. Change the rule's output without adding an entry and
 * that test fails, saying what to add.
 *
 * affectsPast: whether the change alters how finished weeks grade (the replayed rule) or only the
 * live board (deadlines, wording, what the card shows).
 */
export const MECHANICS = Object.freeze([
  {
    id: "R1",
    date: "2026-12-05",
    decision: "D147, D171",
    summary: "The per-player rule: lock when the score on the table beats what holding is worth for the games left.",
    affectsPast: true,
    fingerprint: "208baf21",
  },
  {
    id: "R2",
    date: "2026-12-15",
    decision: "D234, D237",
    summary: "A listed-out or questionable next game carries its own play chance; decide-by moves to 5 minutes before tip. Neither changes how a finished week grades.",
    affectsPast: false,
    fingerprint: "208baf21",
  },
  {
    id: "R3",
    date: "2026-12-23",
    decision: "D261",
    summary: "The rule is unchanged. What you banked now comes from the official weekly total, not Sleeper's copy of each slot, which can show the wrong game.",
    affectsPast: true,
    fingerprint: "208baf21",
  },
  {
    id: "R4",
    date: "2026-12-29",
    decision: "D283",
    summary: "Live calls now settle all your unlocked scores together and count a bench player who could use the spot tonight, whose tip can set the deadline. Finished weeks are still graded by the per-player rule, which is unchanged.",
    affectsPast: false,
    fingerprint: "208baf21",
  },
  {
    id: "R5",
    date: "2026-12-29",
    decision: "D284",
    summary: "A player just back from two weeks or more out is forecast below their old average for up to three games. Everyone else is unchanged.",
    affectsPast: true,
    fingerprint: "208baf21",
  },
]);

export const CURRENT_MECHANICS = MECHANICS.at(-1);

/** The ledger entries newer than `id`, oldest first; all of them when `id` is unknown. */
export function mechanicsSince(id) {
  const i = MECHANICS.findIndex((m) => m.id === id);
  return i < 0 ? [...MECHANICS] : MECHANICS.slice(i + 1);
}

/**
 * Decision Ledger helpers. A "decision" is a transaction the user made that is
 * worth capturing reasoning for: every trade, plus notable waiver claims. What
 * makes a waiver claim "notable" is not one fixed rule - see `buildIsNotable`.
 */
const NOTABLE_FAAB = 20;
/**
 * True only for a league that actually runs FAAB (Free Agent Acquisition Budget)
 * waivers - Sleeper `waiver_type: 2`. Rolling-priority (0) and reverse-standings
 * (1) leagues both leave `waiverBid` null on every single waiver transaction,
 * forever, so thresholding against NOTABLE_FAAB below is dead code for them.
 * Verified live: this league runs waiver_type 0, and all 261 waiver rows this
 * season carry a null bid. Read straight from the live league setting rather than
 * inferred from the bid data itself, because an empty bid history can't tell "this
 * league doesn't use FAAB" apart from "nobody has made a big claim yet".
 */
export function isFaabLeague(h) {
  return h.currentLeague.settings.waiver_type === 2;
}
/**
 * Waiver transactions where more than one manager tried to add the SAME player in
 * the SAME week - the honest notability signal for a non-FAAB league, which has no
 * bid amount to threshold at all. Sleeper's transaction feed already carries the
 * losing side of a claim war (`status: "failed"`) right alongside the winner, so
 * this reads straight off the corpus already in hand rather than a new fetch.
 * Verified live: 41 contested player-weeks in the 2025 season alone.
 */
function contestedWaiverIds(h) {
  const rostersByKey = new Map();
  for (const t of h.transactions) {
    if (t.type !== "waiver") continue;
    for (const [playerId, rosterId] of Object.entries(t.adds)) {
      const key = `${t.season}|${t.week}|${playerId}`;
      (rostersByKey.get(key) ?? rostersByKey.set(key, new Set()).get(key)).add(
        rosterId,
      );
    }
  }
  const contested = new Set();
  for (const t of h.transactions) {
    if (t.type !== "waiver" || t.status !== "complete") continue;
    for (const playerId of Object.keys(t.adds)) {
      const key = `${t.season}|${t.week}|${playerId}`;
      if ((rostersByKey.get(key)?.size ?? 0) > 1) {
        contested.add(t.transactionId);
        break;
      }
    }
  }
  return contested;
}
/**
 * Builds the notability check ONCE per page load instead of recomputing the
 * contested-claim index on every transaction - the difference between one pass
 * over the season's waivers and one pass PER waiver when this runs inside a
 * `.filter()`. FAAB leagues skip building that index entirely, since they never
 * need it.
 */
export function buildIsNotable(h) {
  const faab = isFaabLeague(h);
  const contested = faab ? null : contestedWaiverIds(h);
  return (t) => {
    if (t.type === "trade") return true;
    if (t.type !== "waiver") return false;
    if (faab) return (t.waiverBid ?? 0) >= NOTABLE_FAAB;
    return contested.has(t.transactionId);
  };
}
/**
 * Plain-language name for whatever counts as a "big" waiver claim in THIS league -
 * shared by /ledger, /commissioner and /recap so all three describe the same
 * filter in the same words, and none of them promise a FAAB bid threshold this
 * league's waiver type can never produce.
 */
export function notableWaiverLabel(h) {
  return isFaabLeague(h) ? "big-FAAB waiver claims" : "contested waiver claims";
}

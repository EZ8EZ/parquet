/** What the offers list on the trade page works out (D274). Pure, and safe in the browser. */
const PARTS = ["give", "get", "givePicks", "getPicks"];

/** The pieces of a deal, as an offer keeps them: ids to open it again, names to read it by. */
export const offerDeal = (deal) => Object.fromEntries(PARTS.map((k) => [k, deal[k].map((a) => ({ id: a.id, label: a.name ?? a.label }))]));
/** The same pieces in any order are the same offer. */
export const offerKey = (deal) => PARTS.map((k) => deal[k].map((a) => a.id).sort().join(",")).join("|");
export const offerIds = (deal) => Object.fromEntries(PARTS.map((k) => [k, deal[k].map((a) => a.id)]));
export const pieces = (deal, side) => [...deal[side], ...deal[`${side}Picks`]].map((a) => a.label).join(" + ");

/** Waiting offers apart from answered ones, and how many were accepted. */
export function sortOffers(offers) {
  const answered = offers.filter((o) => o.answer);
  return { waiting: offers.filter((o) => !o.answer), answered, accepted: answered.filter((o) => o.answer === "yes").length };
}

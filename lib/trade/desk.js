/** What the trade desk works out about a deal besides its shape (D269). Pure. */

const PARTS = ["give", "get", "givePicks", "getPicks"];

/** Each piece once: a repeated id is dropped, and so is one that sits on both sides. */
export function cleanDeal(deal) {
  const seen = {};
  for (const k of PARTS) for (const a of deal[k]) (seen[a.id] ??= new Set()).add(k.startsWith("give") ? "send" : "get");
  return Object.fromEntries(PARTS.map((k) => [k, deal[k].filter((a, i, l) => seen[a.id].size === 1 && l.findIndex((x) => x.id === a.id) === i)]));
}

/**
 * Whose side is whose, by who owns the pieces. A link opened by the manager it was sent to reads from their
 * side: the halves swap. Opened by anyone else, `left` is the sender, not the viewer. `left` is null when a
 * side mixes two teams' pieces, `partner` when nothing of theirs is in yet or it comes from several teams
 * (`many`).
 */
export function seatDeal(deal, viewer) {
  const owners = (players, picks) => [...new Set([...players, ...picks].map((a) => a.ownerRosterId))];
  const send = owners(deal.give, deal.givePicks);
  const get = owners(deal.get, deal.getPicks);
  if (get.includes(viewer) && !send.includes(viewer)) return seatDeal({ give: deal.get, get: deal.give, givePicks: deal.getPicks, getPicks: deal.givePicks }, viewer);
  const left = send.length === 0 ? viewer : send.length === 1 && !get.includes(send[0]) ? send[0] : null;
  return { ...deal, left, partner: get.length === 1 && get[0] !== left ? get[0] : null, many: get.length > 1 || left === null };
}

/**
 * How one-sided this league's own two-team trades have been: the larger side's share of the value, in
 * percent, for all 96 that could be priced from 2022 to December 2026 (each at that season's prices).
 */
const PAST_SPLITS = [50, 50, 51, 52, 52, 52, 52, 52, 52, 52, 53, 54, 54, 54, 55, 55, 55, 55, 56, 56, 57, 57, 57, 57, 57, 58, 58, 58, 58, 58, 58, 59, 59, 59, 59, 59, 60, 60, 61, 61, 62, 62, 63, 63, 64, 64, 65, 67, 67, 67, 68, 68, 68, 69, 70, 70, 70, 71, 71, 72, 72, 72, 74, 74, 74, 75, 75, 76, 76, 77, 77, 78, 78, 78, 78, 79, 80, 81, 81, 83, 84, 85, 86, 87, 88, 89, 90, 90, 91, 94, 94, 96, 97, 98, 99, 100];
export function priceSplit(send, get) {
  const total = send + get;
  if (!(total > 0)) return null;
  const mine = Math.round((100 * get) / total);
  const larger = Math.max(mine, 100 - mine);
  return { mine, send, get, asLopsided: PAST_SPLITS.filter((x) => x >= larger).length, of: PAST_SPLITS.length };
}

/** Completed trades each roster has made in the last year. */
export function tradesLastYear(transactions, now = Date.now()) {
  const n = {};
  for (const t of transactions) {
    if (t.type !== "trade" || t.status !== "complete" || (t.statusUpdated || t.created) < now - 365 * 864e5) continue;
    for (const id of t.rosterIds) n[id] = (n[id] ?? 0) + 1;
  }
  return n;
}

const joined = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
/** The text to send with the offer. */
export function offerText(deal) {
  const names = (players, picks) => joined([...players.map((p) => p.name), ...picks.map((p) => p.label)]);
  return `What do you think about ${names(deal.give, deal.givePicks)} for ${names(deal.get, deal.getPicks)}?`;
}

/** "This season", then the years of each of the next three: 2027 is '27-28. */
export const seasonLabels = (season) => ["This season", ...[1, 2, 3].map((h) => `'${String((Number(season) + h) % 100).padStart(2, "0")}-${String((Number(season) + h + 1) % 100).padStart(2, "0")}`)];

/** "7 in 10", never surer than 9. */
export const inTen = (chance) => `${Math.min(9, Math.round(chance * 10))} in 10`;

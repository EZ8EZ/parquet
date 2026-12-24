/**
 * What a roster looks like after a package: who can start (fragility.js, players only) and the value held at
 * each position (leverage.js). Hypotheticals, never a claim that the trade happened.
 */
import { POS_ORDER } from "../roster.js";

/** @typedef {import('../trade/index.js').TradeAsset} TradeAsset */

/**
 * Projection 1 - the player ids the viewer would be able to start after this package.
 *
 * Picks cannot fill a lineup slot tonight, so they are not
 * startable depth and are excluded here for exactly the reason the index excludes them
 * everywhere else.
 */
/**
 * @param {string[]} current
 * @param {Pick<TradeAsset, 'kind'|'id'>[]} give
 * @param {Pick<TradeAsset, 'kind'|'id'>[]} get
 * @returns {string[]}
 */
export function startableAfter(current, give, get) {
  const out = new Set(current);
  for (const a of give) if (a.kind === "player") out.delete(a.id);
  for (const a of get) if (a.kind === "player") out.add(a.id);
  return [...out];
}
/**
 * Projection 2 - the viewer's own `byPosition` mix, adjusted for one package.
 *
 * Was `applyPackageToByPosition` in leverage.js, unchanged in behaviour. Picks and
 * position-less assets touch neither side, matching how the Positional Leverage index
 * itself excludes both (D68's own "what this deliberately does not measure"). Floored
 * at 0 defensively; a package this finder proposes never sends more value at a position
 * than the viewer's own roster holds there, but a synthetic or malformed package should
 * read as "nothing left" rather than a negative position value.
 */
/**
 * @param {{ pos: string, value: number }[]} byPosition
 * @param {Pick<TradeAsset, 'kind'|'position'|'value'>[]} give
 * @param {Pick<TradeAsset, 'kind'|'position'|'value'>[]} get
 * @returns {{ byPosition: { pos: string, value: number }[], touched: Set<string> }}
 */
export function byPositionAfter(byPosition, give, get) {
  /** @type {Map<string, number>} */
  const map = new Map(POS_ORDER.map((p) => [p, 0]));
  for (const row of byPosition) if (map.has(row.pos)) map.set(row.pos, row.value);
  const touched = new Set();
  for (const a of give) {
    if (a.kind === "player" && a.position && map.has(a.position)) {
      touched.add(a.position);
      map.set(a.position, map.get(a.position) - a.value);
    }
  }
  for (const a of get) {
    if (a.kind === "player" && a.position && map.has(a.position)) {
      touched.add(a.position);
      map.set(a.position, map.get(a.position) + a.value);
    }
  }
  return {
    byPosition: POS_ORDER.map((pos) => ({
      pos,
      value: Math.max(0, map.get(pos) ?? 0),
    })),
    touched,
  };
}

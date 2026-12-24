/** A made-up daily trade file for the fixture league: the older the player, the more he does now and the less later. */
import { ANY_POSITION, maskOf, pack } from "./shape.js";

export function fixtureShape(h) {
  const grid = [-30, -10, 0, 10, 30];
  const players = {};
  for (const id of new Set(h.rosters.flatMap((r) => r.players ?? []))) {
    const p = h.players.get(id);
    const age = p?.age ?? 26;
    const b = Math.max(12, 42 - Math.min(p?.searchRank ?? 200, 200) / 8);
    players[id] = {
      m: maskOf([p?.position]) || ANY_POSITION,
      b,
      a: 0.9,
      f: [1, 2, 3].map((y) => pack([0.8, 1, 1.2].map((k) => ({ points: Math.max(0, b + (26 - age) * y * 0.6) * k, share: 0.85 })))),
    };
  }
  const curves = Object.fromEntries(h.rosters.map((r) => [r.rosterId, [[0.01, 0.05, 0.08, 0.12, 0.25], [0.2, 0.45, 0.6, 0.7, 0.9]]]));
  const picks = Object.fromEntries([1, 2, 3].map((r) => [r, [0, 1, 2].map((t) => pack([0, 1, 2].map((k) => ({ points: 30 / r + t * 3 - k * 6, share: 0.7, mask: 31 }))))]));
  const every = (points) => [0, 1, 2].map((t) => pack([{ points: points + t * 3, share: 0.8, mask: 31 }]));
  const firsts = { early: every(34), late: every(20), chance: Object.fromEntries(h.rosters.map((r, i) => [r.rosterId, [i % 2 ? 0.8 : 0.1, 0.5, 0.4]])) };
  return { season: String(h.currentLeague.season), asOf: "2026-12-22", weeksLeft: 11, grid, curves, players, picks, firsts };
}

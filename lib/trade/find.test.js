import { describe, expect, it } from "vitest";
import { dealsWith, FAIR, reasonOf, sides, varied } from "./find.js";
import { pack, shapeReader } from "./shape.js";

// me: seven steady starters, one of them a kid who will score more later; them: seven, one an older star
const flat = (points) => pack([{ points, share: 1 }]);
const curve = [[0, 0.1, 0.3], [0.2, 0.5, 0.9]];
const make = (star = 40, starAge = 33) => {
  const mine = Array.from({ length: 7 }, (_, i) => ({ id: `m${i}`, name: `M${i}`, value: 100 + i, age: 25, ownerRosterId: 1 }));
  const theirs = Array.from({ length: 7 }, (_, i) => ({ id: `t${i}`, name: `T${i}`, value: 300 + i, age: 25, ownerRosterId: 2 }));
  mine.push({ id: "kid", name: "Kid", value: 1000, age: 20, ownerRosterId: 1 });
  theirs.push({ id: "star", name: "Star", value: 1000, age: starAge, ownerRosterId: 2 });
  const players = [...mine, ...theirs];
  const b = (p) => (p.id === "star" ? star : p.id === "kid" ? 22 : 20);
  const file = {
    season: "2026", asOf: "2026-12-24", weeksLeft: 10, grid: [-30, 0, 30], curves: { 1: curve, 2: curve }, picks: { 1: [flat(1)], 2: [flat(1)], 3: [flat(1)] },
    players: Object.fromEntries(players.map((p) => [p.id, { m: 31, b: b(p), a: 1, f: [1, 2, 3].map(() => flat(20)) }])),
  };
  return { players, reader: shapeReader(file) };
};
const names = (d) => `${d.give.map((p) => p.id)} for ${d.get.map((p) => p.id)}`;

describe("find a deal (D272)", () => {
  it("finds the swap that lifts my lineup and makes them younger, with the desk's own numbers", () => {
    const { players, reader } = make();
    const { deals, checked } = dealsWith({ reader, players, me: 1, partner: 2 });
    const best = varied(deals)[0];
    expect(checked).toBeGreaterThan(5);
    expect(names(best)).toContain("star");
    expect(best.gain).toBeGreaterThan(5);
    expect(best.gain).toBe(best.you.now.points);
    expect(reasonOf(best)).toMatch(/^They get \d+ years younger$/);
    for (const d of deals) expect(Math.max(d.share, 100 - d.share)).toBeLessThanOrEqual(FAIR);
  });
  it("offers nothing when the other side gets older and worse", () => {
    const { players, reader } = make(40, 19);
    expect(dealsWith({ reader, players, me: 1, partner: 2 }).deals.filter((d) => d.get.some((p) => p.id === "star") && d.them.now.points < 1 && d.younger < 1)).toEqual([]);
  });
  it("never offers a player I keep", () => {
    const { players, reader } = make();
    const { deals } = dealsWith({ reader, players, me: 1, partner: 2, keep: new Set(["kid"]) });
    expect(deals.some((d) => d.give.some((p) => p.id === "kid"))).toBe(false);
  });
  it("skips a player with no projection instead of guessing", () => {
    const { players, reader } = make();
    const extra = [...players, { id: "new", name: "New", value: 1000, age: 40, ownerRosterId: 2 }];
    expect(dealsWith({ reader, players: extra, me: 1, partner: 2 }).deals.some((d) => d.get.some((p) => p.id === "new"))).toBe(false);
  });
  it("leaves out padding, and lists cheapest side first", () => {
    const s = sides([{ id: "a", value: 1000 }, { id: "b", value: 50 }, { id: "c", value: 400 }]);
    expect(s.map((x) => x.side.map((p) => p.id).join(""))).toEqual(["b", "c", "bc", "a", "ac"]);
  });
  it("spreads the list over players and teams", () => {
    const d = (give, get, partner, fit) => ({ give: [{ id: give }], get: [{ id: get }], partner, fit });
    const out = varied([d("a", "x", 2, 9), d("a", "y", 3, 8), d("a", "z", 4, 7), d("b", "x", 2, 6), d("c", "w", 2, 5)]);
    expect(out.map((o) => o.fit)).toEqual([9, 8, 6]);
  });
});

import { describe, expect, it } from "vitest";
import { chancesByHolder, firstRoundHolders } from "./lottery.js";

describe("first-round pick holders (D227)", () => {
  const traded = [
    { season: "2027", round: 1, roster_id: 1, owner_id: 8 },
    { season: "2027", round: 1, roster_id: 6, owner_id: 9 },
    { season: "2027", round: 1, roster_id: 9, owner_id: 6 },
    { season: "2027", round: 1, roster_id: 13, owner_id: 6 },
    { season: "2027", round: 2, roster_id: 2, owner_id: 6 },
    { season: "2028", round: 1, roster_id: 2, owner_id: 6 },
  ];
  it("moves only this draft's firsts; an untraded pick stays home", () => {
    const h = firstRoundHolders([1, 2, 6, 8, 9, 13], traded, "2027");
    expect([...h]).toEqual([[1, 8], [2, 2], [6, 9], [8, 8], [9, 6], [13, 6]]);
  });
  it("sums each holder's picks, own pick first, and drops teams holding none", () => {
    const h = firstRoundHolders([1, 2, 6, 8, 9, 13], traded, "2027");
    const by = chancesByHolder(new Map([[1, 0.2], [2, 0.1], [6, 0.05], [8, 0.15], [9, 0.3], [13, 0.2]]), h);
    expect(by.has(1)).toBe(false);
    expect(by.has(13)).toBe(false);
    expect(by.get(6).picks).toEqual([9, 13]);
    expect(by.get(6).p).toBeCloseTo(0.5);
    expect(by.get(8).picks).toEqual([8, 1]);
    expect(by.get(8).p).toBeCloseTo(0.35);
    expect([...by.values()].reduce((s, r) => s + r.p, 0)).toBeCloseTo(1);
  });
});

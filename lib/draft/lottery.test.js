import { describe, it, expect } from "vitest";
import { slotOdds, firstPickOdds, LOTTERY_WEIGHTS } from "./lottery.js";

describe("the draft lottery (D208)", () => {
  const t = slotOdds();
  it("gives each team its weight at No. 1, and every row and column sums to 1", () => {
    LOTTERY_WEIGHTS.forEach((w, i) => expect(t[i][0]).toBeCloseTo(w / 100, 10));
    for (let i = 0; i < 6; i++) {
      expect(t[i].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
      expect(t.reduce((a, r) => a + r[i], 0)).toBeCloseTo(1, 10);
    }
    expect(firstPickOdds(5)).toBeCloseTo(0.1, 10);
  });
  it("leaves the best of the six most likely to pick sixth", () => {
    expect(t[5][5]).toBeGreaterThan(t[0][5]);
    expect(t[5].indexOf(Math.max(...t[5]))).toBe(5);
  });
});

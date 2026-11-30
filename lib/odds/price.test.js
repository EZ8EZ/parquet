import { describe, expect, it } from "vitest";
import { fairOdds, fmtOdds, impliedOf } from "./price.js";

describe("fair prices (D148)", () => {
  it("rounds the model's chance to the nearest usual step, with no margin", () => {
    expect(fmtOdds(fairOdds(0.1853))).toBe("+450"); // +450 says 18.2%, +425 says 19.0%
    expect(fmtOdds(fairOdds(0.5))).toBe("+100");
    expect(fmtOdds(fairOdds(0.6))).toBe("-150");
    expect(fmtOdds(fairOdds(0.0344))).toBe("+2800");
    expect(fmtOdds(fairOdds(0))).toBe("+50000");
    // playoff favourites: long negative prices
    expect(fmtOdds(fairOdds(0.968))).toBe("-3000");
    expect(fmtOdds(fairOdds(0.938))).toBe("-1500");
    expect(fmtOdds(fairOdds(1))).toBe("-10000");
  });
  it("never moves a chance further than the gap to the next step", () => {
    for (let p = 0.01; p < 0.8; p += 0.0037) expect(Math.abs(impliedOf(fairOdds(p)) - p)).toBeLessThan(0.035);
  });
  it("reads a price as its chance", () => {
    expect(impliedOf(450)).toBeCloseTo(0.1818, 3);
    expect(impliedOf(-150)).toBeCloseTo(0.6, 5);
  });
});

import { describe, expect, it } from "vitest";
import { weeklySigma } from "./weeklySigma.js";
import { TRUE_MAX_PF } from "../maxpf/trueMaxPf.data.js";

describe("weekly spread (D151)", () => {
  it("pools within-team deviations, not the gap between teams", () => {
    // two teams 100 points apart, each alternating +-10 around its own mean
    const weeks = { 1: [[1, 0, 0, 110], [2, 0, 0, 210]], 2: [[1, 0, 0, 90], [2, 0, 0, 190]], 3: [[1, 0, 0, 110], [2, 0, 0, 210]], 4: [[1, 0, 0, 90], [2, 0, 0, 190]], 5: [[1, 0, 0, 500], [2, 0, 0, 500]] };
    const out = weeklySigma({ seasons: { 2030: { regularWeeks: 4, weeks } } }, ["2030"]);
    expect(out.sigma).toBeCloseTo(Math.sqrt(800 / 6), 6); // week 5 is a playoff week, left out
    expect(out.df).toBe(6);
  });
  it("skips missing banked scores and unknown seasons", () => {
    const weeks = { 1: [[1, 0, 0, 100]], 2: [[1, 0, 0, null]], 3: [[1, 0, 0, 120]] };
    const out = weeklySigma({ seasons: { 2030: { regularWeeks: 3, weeks } } }, ["2030", "1999"]);
    expect(out.sigma).toBeCloseTo(Math.sqrt(200), 6);
    expect(Object.keys(out.bySeason)).toEqual(["2030"]);
  });
  it("gives the board's 2022-2025 spread", () => {
    const out = weeklySigma(TRUE_MAX_PF, ["2022", "2023", "2024", "2025"]);
    expect(out.sigma).toBeGreaterThan(33);
    expect(out.sigma).toBeLessThan(34);
    expect(out.bySeason["2024"].sd).toBe(29.8);
  });
});

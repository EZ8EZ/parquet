import { describe, it, expect } from "vitest";
import { pickOddsAt, pickOddsText } from "./pickOdds.js";

const table = {
  seasons: {
    2024: {
      regularWeeks: 3,
      weeks: [
        [[1, 0.429, 0.071], [2, 0.429, 0.071]],
        [[1, 0.6, 0.12], [2, 0.3, 0.05]],
        [[1, 0.8, 0.16], [2, 0.004, 0]],
        [[1, 1, 0.2], [2, 0, 0]],
      ],
    },
  },
};
const pk = (season, originalRoster, round = 1) => ({ season, round, originalRoster });

describe("a traded pick's odds at the trade (D210)", () => {
  it("uses the base rate for a later draft or before the ordering season starts", () => {
    expect(pickOddsAt(pk("2026", 1), { season: "2024", week: 5 }, table).kind).toBe("future");
    expect(pickOddsAt(pk("2025", 1), { season: "2024", week: 1 }, table)).toMatchObject({ kind: "preseason", lottery: 6 / 14 });
  });
  it("reads the replay after the weeks finished, and the final standings after the season", () => {
    expect(pickOddsAt(pk("2025", 1), { season: "2024", week: 3 }, table)).toEqual({ kind: "replay", lottery: 0.8, first: 0.16, weeks: 2 });
    expect(pickOddsAt(pk("2025", 2), { season: "2024", week: 9 }, table)).toMatchObject({ kind: "final", lottery: 0 });
    expect(pickOddsAt(pk("2025", 1), { season: "2025", week: 0 }, table)).toMatchObject({ kind: "final", lottery: 1, first: 0.2 });
  });
  it("says nothing for a season with no replay, or a draft already run", () => {
    expect(pickOddsAt(pk("2027", 1), { season: "2026", week: 4 }, table)).toBeNull();
    expect(pickOddsAt(pk("2024", 1), { season: "2025", week: 1 }, table)).toBeNull();
  });
  it("writes one line", () => {
    expect(pickOddsText(pk("2025", 1, 2), { season: "2024", week: 3 }, table)).toBe("At the trade: 80% lottery, 16% at 2.01 (after week 2)");
    expect(pickOddsText(pk("2025", 2), { season: "2024", week: 3 }, table)).toBe("At the trade: <1% lottery, 0% at 1.01 (after week 2)");
    expect(pickOddsText(pk("2025", 1), { season: "2025", week: 1 }, table)).toBe("At the trade: a lottery pick, 20% at 1.01");
    expect(pickOddsText(pk("2025", 2), { season: "2025", week: 1 }, table)).toBe("At the trade: a playoff team's pick, no lottery chance");
    expect(pickOddsText(pk("2026", 1), { season: "2024", week: 1 }, table)).toBe("At the trade: 43% lottery, 7% at 1.01 (base rate, a later season)");
  });
});

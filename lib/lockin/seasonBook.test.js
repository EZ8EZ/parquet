import { describe, expect, it } from "vitest";
import { seasonBook, weeklyRange } from "./seasonBook.js";

// roster 6, weeks 4 to 9 of 2026: the rule minus you, weeks 4 and 5 known only together
const season = { weeks: [{ from: 4, week: 5, diff: -12 }, { from: 6, week: 6, diff: 16.5 }, { from: 7, week: 7, diff: 7.5 }, { from: 8, week: 8, diff: 0 }, { from: 9, week: 9, diff: -4 }] };

describe("the History tab's season (D266)", () => {
  it("reads as you minus the rule, newest week first", () => {
    const b = seasonBook(season, 10);
    expect(b).toMatchObject({ n: 6, totalText: "−8.0", perWeekText: "−1.3", missing: "Weeks 1-3" });
    expect(b.rows.map((r) => [r.label, r.text, r.side])).toEqual([["Wk 9", "+4.0", "you"], ["Wk 8", "0.0", "even"], ["Wk 7", "−7.5", "rule"], ["Wk 6", "−16.5", "rule"], ["Wk 4-5", "+12.0", "you"]]);
  });
  it("opens the Film Room for a week with its own official total, never for a joint span", () => {
    expect(seasonBook(season, 10).rows.map((r) => r.href)).toEqual(["/report-card?week=9", "/report-card?week=8", "/report-card?week=7", "/report-card?week=6", null]);
  });
  it("gives the range the weekly average could move by luck, and none on a few weeks", () => {
    expect(seasonBook(season, 10).giveText).toBe("11");
    expect(weeklyRange([{ value: 5, weeks: 1 }, { value: -5, weeks: 1 }, { value: 2, weeks: 1 }])).toBeNull();
    // four weeks of +-10: s = 11.55, t(3) = 3.18, over sqrt(4)
    expect(weeklyRange([10, -10, 10, -10].map((value) => ({ value, weeks: 1 })))).toBeCloseTo(18.4, 1);
  });
  it("names scattered weeks it cannot grade, and is null without one it can", () => {
    expect(seasonBook({ weeks: [{ week: 2, diff: 1 }, { week: 4, diff: 1 }] }, 6).missing).toBe("Weeks 1, 3, 5");
    expect(seasonBook({ weeks: [{ week: 1, diff: 1 }] }, 2).missing).toBeNull();
    expect(seasonBook(null, 3)).toBeNull();
  });
});

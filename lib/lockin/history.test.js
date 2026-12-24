import { describe, expect, it } from "vitest";
import { overBy } from "./history.js";

const g = (week, date, fp) => ({ season: "2026", week, date, sp: 1800, fp, complete: true });

describe("when a game counts as over (D157)", () => {
  it("takes a game dated D as over by 09:00 UTC on D+1", () => {
    expect(new Date(overBy("2026-11-29")).toISOString()).toBe("2026-11-30T09:00:00.000Z");
  });
});

describe("the opponent's zero slots from live copies (D158)", async () => {
  const { seasonSignals } = await import("./matchup.js");
  it("counts zero slots only in live copies, per 7 slots, with empty slots from Sleeper's weeks", () => {
    const zlogs = new Map([
      ["a", [g(6, "2026-11-23", 33)]],
      ["b", [g(6, "2026-11-24", 0)]],
    ]);
    const live = [{ week: 6, live: true, certified: true, fetchedAt: "2026-11-30T10:00:00Z", matchups: [{ roster_id: 6, starters: ["a", "b", "a", "b", "a", "b", "a"], starters_points: [33, 0, 33, 0, 33, 0, 33] }] }];
    const sleeperWeeks = [{ week: 6, matchups: [{ roster_id: 6, starters: ["a", "0", "b"], starters_points: [33, 0, 12] }] }];
    const s = seasonSignals(sleeperWeeks, 6, { liveWeeks: live, logs: zlogs, season: "2026" });
    expect(s.emptyPerWeek).toBe(1);
    expect(s.zerosPerWeek).toBeCloseTo(3, 6);
    // no live copy: no zero count at all (Sleeper's re-served weeks undercount them)
    expect(seasonSignals(sleeperWeeks, 6).zerosPerWeek).toBeNull();
  });
});

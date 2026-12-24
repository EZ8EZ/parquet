import { describe, expect, it } from "vitest";
import { numbered, seasonRun, weekSays, yOf } from "./seasonRun.js";

const games = [{ w: 1, opp: 2, r: "W" }, { w: 2, opp: 3, r: "L", pf: 100, pa: 120 }, { w: 3, opp: 4 }, { w: 4, opp: 5 }, { w: 5, opp: 2 }, { w: 6, opp: 3 }];
const replay = { weeks: [{ from: 1, week: 1, banked: 150, modelBanked: 140, diff: -10 }, { from: 2, week: 3, banked: 260, modelBanked: 265, diff: 5 }] };
const levels = new Map([[1, 170], [2, 160], [3, 180], [4, 150], [5, 155]]);
const base = { rosterId: 1, games, finals: { 1: { 1: 150, 2: 130 }, 3: { 1: 160, 4: 175 } }, replay, week: 4, regEnd: 6, now: { me: 168, them: 171 }, levels, names: { 2: "Two", 3: "Three" }, expWins: 1.43, through: 3 };
const run = seasonRun(base);
const at = (w, r = run) => r.weeks[w - 1];

describe("seasonRun (D271)", () => {
  it("reads finished weeks from the finals first, then the board, and counts the record", () => {
    expect([1, 2, 3].map((w) => [at(w).me, at(w).them, at(w).result])).toEqual([[150, 130, "W"], [100, 120, "L"], [160, 175, "L"]]);
    expect(run.record).toBe("1–2");
    expect(run.expected).toBe("1.4");
  });
  it("puts this week at the scoreboard's projection and later weeks at each team's level", () => {
    expect([at(4).me, at(4).them, at(5).me, at(5).them]).toEqual([168, 171, 170, 160]);
    expect(at(5).last).toBe("Last time 150.0 to 130.0");
  });
  it("shows no projection without levels, only who is next", () => {
    const open = seasonRun({ ...base, levels: null, expWins: null });
    expect(at(5, open)).toMatchObject({ me: null, them: null, opp: "Two" });
    expect(open.expected).toBeNull();
    expect(JSON.stringify(open)).not.toContain("170");
    expect(weekSays(at(5, open), "results")).toMatchObject({ when: "Week 5 · to come", title: "Two", me: null });
  });
  it("keeps a win whose score is unknown, and never draws half a week", () => {
    const thin = seasonRun({ ...base, finals: {}, replay: null });
    expect(at(1, thin)).toMatchObject({ result: "W", them: null, href: null });
    expect(weekSays(at(1, thin), "results")).toMatchObject({ when: "Week 1 · won", sub: "Score not on record", me: null });
    expect(at(3, thin).result).toBeNull();
    expect(weekSays(at(3, thin), "results").when).toBe("Week 3 · result pending");
  });
  it("does not compare wins with an expectation from another week", () => {
    expect(seasonRun({ ...base, through: 2 }).expected).toBeNull();
    expect(seasonRun({ ...base, finals: {} }).expected).toBeNull();
  });
  it("sets me against the rule, and says when weeks share a total", () => {
    expect(weekSays(at(1), "locks")).toMatchObject({ title: "You beat the rule", me: "150.0", other: "140.0", tone: "up", href: "/report-card?week=1" });
    expect(weekSays(at(2), "locks")).toMatchObject({ title: "Weeks 2 to 3 together", gap: "−5.0", me: null, href: null });
  });
  it("works from the replay alone, and from nothing", () => {
    const only = seasonRun({ ...base, games: [] });
    expect(only.record).toBeNull();
    expect(at(1, only).rule).toBe(140);
    expect(seasonRun({ rosterId: 1, week: 1 })).toBeNull();
  });
  it("scales each view to its own scores", () => {
    for (const s of Object.values(run.scales)) {
      expect(s.lo).toBeLessThan(s.hi);
      expect(s.ticks.length).toBeGreaterThan(1);
      expect(yOf(s.hi, s)).toBe(0);
      expect(yOf(s.lo, s)).toBe(100);
    }
    expect([10, 11, 12, 15].filter((w) => numbered(w, 11, 20))).toEqual([11, 15]);
  });
});

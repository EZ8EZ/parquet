import { describe, expect, it } from "vitest";
import { GUIDE_COOKIE, guideSeen, guideSteps, PRACTICE, practiceResult, shouldAutoOpen } from "./guide.js";

describe("guideSteps (D258)", () => {
  it("is three cards: a call to make, how to lock, the board's key", () => {
    expect(guideSteps().map((s) => s.id)).toEqual(["try", "lock", "key"]);
  });
  it("says locking happens in Sleeper and that Parquet has to be told", () => {
    const lock = guideSteps().find((s) => s.id === "lock");
    expect(lock.title).toMatch(/Sleeper, then tell Parquet/);
    expect(lock.line).toMatch(/cannot lock for you or see your locks/);
  });
  it("keeps every card to a title and one short line", () => {
    for (const s of guideSteps()) {
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.line.length).toBeLessThanOrEqual(110);
    }
  });
});

describe("practiceResult: the practice call follows the real rule", () => {
  it("a lock banks the score; a hold loses it and the last game stands", () => {
    expect(practiceResult("lock").counts).toBe(PRACTICE.score);
    expect(practiceResult("hold").counts).toBe(PRACTICE.later.at(-1));
    expect(practiceResult(null)).toBeNull();
  });
  it("the lock really was the better call, and the hold's odds are told", () => {
    expect(PRACTICE.score).toBeGreaterThan(PRACTICE.usual);
    expect(PRACTICE.score).toBeGreaterThan(Math.max(...PRACTICE.later));
    expect(practiceResult("hold").text).toContain(PRACTICE.beats);
  });
});

describe("shouldAutoOpen", () => {
  it("opens once a team is picked and the guide has not opened before", () => {
    expect(shouldAutoOpen({ hasTeam: true, seen: false, pathname: "/" })).toBe(true);
    expect(shouldAutoOpen({ hasTeam: true, seen: true, pathname: "/" })).toBe(false);
    expect(shouldAutoOpen({ hasTeam: false, seen: false, pathname: "/" })).toBe(false);
  });
  it("never opens by itself on the team picker or the claim link", () => {
    expect(shouldAutoOpen({ hasTeam: true, seen: false, pathname: "/teams" })).toBe(false);
    expect(shouldAutoOpen({ hasTeam: true, seen: false, pathname: "/teams?next=/odds" })).toBe(false);
    expect(shouldAutoOpen({ hasTeam: true, seen: false, pathname: "/claim/abc" })).toBe(false);
  });
});

describe("guideSeen", () => {
  it("reads the cookie by exact name", () => {
    expect(guideSeen(`a=1; ${GUIDE_COOKIE}=1`)).toBe(true);
    expect(guideSeen(`${GUIDE_COOKIE}x=1`)).toBe(false);
    expect(guideSeen("")).toBe(false);
  });
});

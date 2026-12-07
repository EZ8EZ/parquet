import { describe, expect, it } from "vitest";
import { indexKnownLocks, reportedLock, withKnownLock } from "./knownLocks.js";

const entry = { leagueId: "L", season: "2026", week: 6, rosterId: 4, playerId: "2135", score: 39 };
const at = { leagueId: "L", season: "2026", week: 6, rosterId: 4, playerId: "2135", banked: 39 };
const unknown = { state: "unknown_until_next_tip", reason: "banked_equals_latest_game", certain: false };
// he scored 39 on 11-30 and 10 on 12-04
const weekGames = [
  { date: "2026-11-30", status: "complete", row: { sp: 1, fp: 39 } },
  { date: "2026-12-04", status: "complete", row: { sp: 1, fp: 10 } },
];
const stayed = { rosters: { 4: { 2135: [["2026-11-30T16:00:00Z", null]] } } };
const benched = { rosters: { 4: { 2135: [["2026-11-30T16:00:00Z", "2026-12-02T04:00:00Z"], ["2026-12-03T16:00:00Z", null]] } } };

describe("withKnownLock: locks seen in the Sleeper app", () => {
  const idx = indexKnownLocks([entry]);
  it("turns a recorded lock into a certain one while the score still matches", () => {
    expect(withKnownLock(unknown, at, idx)).toEqual({ state: "locked", reason: "reported_locked", certain: true, score: 39 });
  });
  it("holds when the feed serves his later game's score and he stayed in the lineup (D189)", () => {
    const reset = { state: "reset", reason: "reset_at_tip_now_tracking_live_game", certain: true, score: 10 };
    expect(withKnownLock(reset, { ...at, banked: 10, weekGames, stints: stayed }, idx)).toEqual({ state: "locked", reason: "reported_locked", certain: true, score: 39 });
    expect(reportedLock({ ...at, banked: 10, weekGames, stints: null }, idx)).toEqual({ score: 39 });
  });
  it("is lost when the stints show he left the lineup after the game it matches", () => {
    expect(withKnownLock(unknown, { ...at, banked: 10, weekGames, stints: benched }, idx)).toBe(unknown);
  });
  it("with no game in his log at that score, holds only while the banked score equals it", () => {
    expect(withKnownLock(unknown, { ...at, banked: 12 }, idx)).toBe(unknown);
  });
  it("is keyed by league, season, week, roster and player", () => {
    for (const k of ["leagueId", "season", "week", "rosterId", "playerId"]) {
      expect(withKnownLock(unknown, { ...at, [k]: k === "week" || k === "rosterId" ? 99 : "x" }, idx)).toBe(unknown);
    }
  });
});

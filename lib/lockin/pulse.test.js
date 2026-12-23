import { describe, expect, it } from "vitest";
import { LIVE_ANYWAY_MS, LIVE_REFRESH_MS, UPDATING_ANYWAY_MS, UPDATING_REFRESH_MS, pulseKey, pulseOf, refreshDue, watchOf } from "./pulse.js";

const now = new Date("2026-12-24T01:00:00Z"); // 8 PM on the 23rd in New York
const game = (date, home, away, status) => ({ date, status, home: { team: home }, away: { team: away } });
const build = ({ bos = "in_game", points = [10, 0], theirs = [5], starters = ["a", "b"], other = [1] } = {}) =>
  pulseOf({
    week: 10,
    now,
    schedule: [game("2026-12-22", "BOS", "NYK", "complete"), game("2026-12-23", "BOS", "MIA", bos), game("2026-12-23", "LAL", "DEN", other[0] > 1 ? "in_game" : "pre_game"), game("2026-12-25", "NYK", "CLE", "pre_game")],
    matchups: [
      { roster_id: 6, starters, starters_points: points },
      { roster_id: 9, starters: ["c"], starters_points: theirs },
      { roster_id: 2, starters: ["d"], starters_points: other },
    ],
  });
const watch = watchOf({ status: "in_season", rosterId: 6, cards: [{ team: "BOS" }], opponent: { rosterId: 9, slots: [{ team: "MIA" }, { team: null }] } });
const key = (o) => pulseKey(build(o), watch);

describe("the league pulse (D256)", () => {
  it("covers yesterday's and today's games in Eastern time only", () => {
    expect(build().games).toMatchObject({ BOS: "2026-12-22:complete|2026-12-23:in_game", NYK: "2026-12-22:complete", MIA: "2026-12-23:in_game" });
    expect(build().games.CLE).toBeUndefined();
  });
  it("a board hears only its own matchup and its own players' games", () => {
    expect(key({ other: [40] })).toEqual(key());
    expect(key({ points: [12, 0] })).not.toEqual(key());
    expect(key({ theirs: [9] })).not.toEqual(key());
    expect(key({ bos: "complete" }).state).not.toBe(key().state);
  });
  it("has nothing to compare without a week or an answer", () => {
    expect(watchOf({ status: "offseason" })).toBeNull();
    expect(pulseKey({ error: "unavailable" }, watch)).toBeNull();
    expect(pulseKey(null, watch)).toBeNull();
  });
});

describe("refreshDue", () => {
  const seen = key();
  it("rebuilds within a minute or so of a game ending or a lineup change", () => {
    for (const next of [key({ bos: "complete" }), key({ starters: ["a", "z"] })]) {
      expect(refreshDue({ seen, next, age: UPDATING_REFRESH_MS, live: true })).toBe(true);
      expect(refreshDue({ seen, next, age: UPDATING_REFRESH_MS - 1, live: true })).toBe(false);
    }
  });
  it("lets points tick for four minutes, unless a finished score is being waited for", () => {
    const next = key({ points: [14, 0] });
    expect(refreshDue({ seen, next, age: UPDATING_REFRESH_MS, live: true })).toBe(false);
    expect(refreshDue({ seen, next, age: LIVE_REFRESH_MS, live: true })).toBe(true);
    expect(refreshDue({ seen, next, age: UPDATING_REFRESH_MS, updating: true })).toBe(true);
  });
  it("does nothing while nothing moved, up to a safety net", () => {
    expect(refreshDue({ seen, next: seen, age: LIVE_ANYWAY_MS - 1, live: true })).toBe(false);
    expect(refreshDue({ seen, next: seen, age: LIVE_ANYWAY_MS, live: true })).toBe(true);
    expect(refreshDue({ seen, next: seen, age: UPDATING_ANYWAY_MS, updating: true })).toBe(true);
    expect(refreshDue({ seen, next: seen, age: 24 * 3600_000 })).toBe(false);
  });
  it("falls back to the clock without an answer, only while something is on", () => {
    expect(refreshDue({ seen, next: null, age: LIVE_REFRESH_MS, live: true })).toBe(true);
    expect(refreshDue({ seen, next: null, age: 24 * 3600_000 })).toBe(false);
    expect(refreshDue({ seen: null, next: seen, age: 0 })).toBe(false);
  });
});

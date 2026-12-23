import { describe, expect, it } from "vitest";
import { exactWeek, weekReview, reviewView } from "./review.js";

// a model whose hold value with k games left is r[k] (always plays)
const r = [0, 25, 30, 34, 37, 39, 40, 41];
const model = { r, H: (k, x) => (k >= 1 ? Math.max(x, r[k]) : x), q: { value: 1 } };
const g = (date, fp, sp = 30) => ({ season: "2026", week: 6, date, fp, sp, complete: true });
const logs = new Map([
  ["a", [g("2026-11-23", 33), g("2026-11-25", 22.5)]], // held 33, got 22.5: the rule locks 33
  ["b", [g("2026-11-23", 18), g("2026-11-25", 30.5), g("2026-11-27", 48.5)]], // locked 30.5 with one left: the rule agrees
  ["c", [g("2026-11-24", 12), g("2026-11-26", 0, 0), g("2026-11-28", 26)]], // sat out the middle game
  ["d", [{ ...g("2026-11-24", 40), week: 5 }]], // no game this week
]);
const base = { labels: ["PG", "SG", "SF", "PF"], logs, season: "2026", week: 6, modelAt: () => model, nameOf: (p) => p.toUpperCase() };

describe("weekReview", () => {
  it("replays the rule and finds the first call where it and the manager parted", () => {
    const r = weekReview({ ...base, matchup: { starters: ["a", "b", "c", "d"], starters_points: [22.5, 30.5, 26, 0] } });
    expect(r.slots.map((s) => s.playerId)).toEqual(["a", "b", "c"]);
    const [a, b, c] = r.slots;
    expect(a).toMatchObject({ label: "PG", name: "A", banked: 22.5, modelBanked: 33, diff: 10.5 });
    expect(a.split).toEqual({ date: "2026-11-23", x: 33, k: 1, hold: 25, model: "lock", you: "hold" });
    // b: 18 < r2 = 30 (hold, as he did), then 30.5 >= r1 = 25 (lock, as he did)
    expect(b).toMatchObject({ banked: 30.5, modelBanked: 30.5, diff: 0, split: null });
    // c: 12 < 30 hold; then out, so the unlocked 12 is gone (0 < 25 hold); 26 is the last game
    expect(c).toMatchObject({ banked: 26, modelBanked: 26, split: null });
    expect(c.games.map((x) => x.fp)).toEqual([12, null, 26]);
    expect(r).toMatchObject({ week: 6, banked: 79, modelBanked: 89.5, diff: 10.5, missing: 1 });
  });

  it("reads a lock the rule would have held past as a split the other way", () => {
    const r = weekReview({ ...base, matchup: { starters: ["b"], starters_points: [18] } });
    expect(r.slots[0].split).toMatchObject({ date: "2026-11-23", x: 18, k: 2, hold: 30, model: "hold", you: "lock" });
    expect(r.slots[0]).toMatchObject({ modelBanked: 30.5, diff: 12.5 });
  });

  it("reads a recorded lock over the feed's re-served score (Sleeper serves the latest game)", () => {
    // feed says 22.5 (a's last game); the lock was recorded at 33: banked 33, the rule agrees, no split
    const r = weekReview({ ...base, matchup: { starters: ["a"], starters_points: [22.5] }, lockedScore: (pid) => (pid === "a" ? 33 : null) });
    expect(r.slots[0]).toMatchObject({ banked: 33, modelBanked: 33, diff: 0, split: null });
    // a recorded score matching none of his games this week is ignored
    const off = weekReview({ ...base, matchup: { starters: ["a"], starters_points: [22.5] }, lockedScore: () => 31 });
    expect(off.slots[0].banked).toBe(22.5);
  });

  it("returns null without a usable week", () => {
    expect(weekReview({ ...base, matchup: null })).toBeNull();
    expect(weekReview({ ...base, matchup: { starters: ["d"], starters_points: [0] } })).toBeNull();
  });
});

describe("exactWeek (D261)", () => {
  const review = weekReview({ ...base, matchup: { starters: ["a", "b", "c"], starters_points: [22.5, 30.5, 26] } });
  it("takes the week from the official total, whatever the slots say", () => {
    // the slots add up to 79; the standings say 89.5, which is what the rule banks
    expect(exactWeek(review, 89.5)).toMatchObject({ banked: 89.5, modelBanked: 89.5, diff: 0, exact: true });
    expect(exactWeek(review, 60)).toMatchObject({ banked: 60, diff: 29.5 });
  });
  it("leaves the week alone without an official total, or when a starter's log is missing", () => {
    expect(exactWeek(review, null)).toBe(review);
    expect(exactWeek(null, 80)).toBeNull();
    const short = weekReview({ ...base, matchup: { starters: ["a", "gone"], starters_points: [22.5, 30] } });
    expect(short.unread).toBe(1);
    expect(exactWeek(short, 52.5)).toBe(short);
    // a starter with a log and no game this week banked 0 either way: nothing is missing
    expect(weekReview({ ...base, matchup: { starters: ["a", "d"], starters_points: [22.5, 0] } }).unread).toBe(0);
  });
});

describe("reviewView", () => {
  const review = weekReview({ ...base, matchup: { starters: ["a", "b", "c"], starters_points: [22.5, 30.5, 26] } });
  it("leads with the result and the rule's difference", () => {
    const v = reviewView({ ...exactWeek(review, 79), myTotal: 79, theirTotal: 85 });
    expect(v).toEqual({ week: 6, result: "Lost 79.0 to 85.0", headline: "The model's rule would have banked +10.5 more.", flips: true, exact: true });
    expect(reviewView({ ...exactWeek(review, 95), myTotal: 95, theirTotal: 85 })).toMatchObject({ result: "Won 95.0 to 85.0", headline: "Your calls banked +5.5 more than the model's rule.", flips: false });
    expect(reviewView({ ...exactWeek(review, 89.5), myTotal: 89.5, theirTotal: 95 }).headline).toBe("You and the model's rule banked the same.");
  });
  it("never says the rule would have won from slots that may be wrong", () => {
    expect(reviewView({ ...review, myTotal: 79, theirTotal: 85 }).flips).toBe(false);
    expect(reviewView(null)).toBeNull();
  });
});

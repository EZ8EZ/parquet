import { describe, expect, it } from "vitest";
import { weekReview, reviewView } from "./review.js";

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

describe("reviewView", () => {
  const review = { ...weekReview({ ...base, matchup: { starters: ["a", "b", "c"], starters_points: [22.5, 30.5, 26] } }), myTotal: 160, theirTotal: 170 };

  it("leads with the result and the rule's difference, then the calls that differed", () => {
    const v = reviewView(review);
    expect(v.title).toBe("Week 6, call by call");
    expect(v.result).toBe("Lost 160.0 to 170.0");
    expect(v.headline).toBe("The model's rule would have banked +10.5 more.");
    expect(v.flips).toBe(true);
    expect(v.calls).toHaveLength(1);
    expect(v.calls[0]).toMatchObject({ slot: "PG", name: "A", diffText: "+10.5", tone: "gain" });
    expect(v.calls[0].text).toBe("Mon: 33.0 on the table, 1 game left worth 25.0 if held. The rule locks; you held. Banked 22.5, the rule 33.0.");
    expect(v.same).toEqual(["SG B", "SF C"]);
  });

  it("says when the rule and the manager agreed everywhere", () => {
    const v = reviewView({ ...weekReview({ ...base, matchup: { starters: ["b"], starters_points: [30.5] } }), myTotal: 180, theirTotal: 170 });
    expect(v.result).toBe("Won 180.0 to 170.0");
    expect(v.headline).toBe("You and the model's rule made the same calls.");
    expect(v.flips).toBe(false);
    expect(v.calls).toEqual([]);
  });
});

describe("the official result (D159)", () => {
  it("shows the standings' result and says when the slots don't add up to it (D209)", () => {
    const r = weekReview({ ...base, matchup: { starters: ["a"], starters_points: [22.5] } });
    const v = reviewView({ ...r, myTotal: 28, theirTotal: 30, official: true, liveTotals: { mine: 22.5, theirs: 30 } });
    expect(v.result).toBe("Lost 28.0 to 30.0");
    expect(v.flips).toBe(false);
    expect(v.gapNote).toMatch(/official result is 28.0; the slots below add up to 22.5/);
    expect(v.gapShort).toBe("Slots add up to 22.5, not the official 28.0");
    expect(v.provedNote).toBeNull();
    expect(reviewView({ ...r, myTotal: 28, theirTotal: 30, official: true, proved: 2 }).provedNote).toMatch(/^2 slots worked out from the official total/);
    expect(reviewView({ ...r, myTotal: 22.5, theirTotal: 30, official: true, liveTotals: { mine: 22.5 } }).gapNote).toBeNull();
  });
});

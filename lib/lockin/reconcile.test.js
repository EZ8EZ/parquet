import { describe, it, expect } from "vitest";
import { slotCandidates, reconcileSlots, provedLocks, slotFacts } from "./reconcile.js";

const g = (date, sp, fp, complete = true) => ({ season: "2026", week: 6, date, sp, fp, complete });

describe("slotCandidates (D209)", () => {
  it("lists each played game, plus 0 when the last game was a DNP or there were none", () => {
    expect(slotCandidates([g("2026-11-02", 30, 41.5), g("2026-11-04", 28, 22)])).toEqual([41.5, 22]);
    expect(slotCandidates([g("2026-11-04", 0, 0), g("2026-11-02", 30, 41.5)])).toEqual([41.5, 0]);
    expect(slotCandidates([])).toEqual([0]);
  });
  it("dedupes equal scores and says nothing while a game is unfinished", () => {
    expect(slotCandidates([g("2026-11-02", 30, 20), g("2026-11-04", 30, 20)])).toEqual([20]);
    expect(slotCandidates([g("2026-11-02", 30, 20), g("2026-11-04", 10, 5, false)])).toBeNull();
  });
});

describe("reconcileSlots (D209)", () => {
  it("pins a slot whose score is the same in every way of reaching the total", () => {
    const r = reconcileSlots(60, [{ candidates: [40, 10] }, { candidates: [20, 50] }]);
    expect(r.solutions).toBe(2); // 40+20 and 10+50
    expect(r.pinned).toEqual([null, null]);
    const u = reconcileSlots(60, [{ candidates: [40, 10] }, { candidates: [20, 35] }]);
    expect(u.solutions).toBe(1);
    expect(u.pinned).toEqual([40, 20]);
  });
  it("uses a recorded lock, and claims nothing when the record contradicts the box scores", () => {
    const r = reconcileSlots(60, [{ candidates: [40, 10], known: 10 }, { candidates: [20, 50] }]);
    expect(r.pinned).toEqual([10, 50]);
    expect(reconcileSlots(60, [{ candidates: [40, 10], known: 12 }, { candidates: [20, 50] }])).toBeNull();
  });
  it("finds no solution when no pick adds up, and pins nothing when capped", () => {
    expect(reconcileSlots(99, [{ candidates: [40, 10] }, { candidates: [20, 50] }]).solutions).toBe(0);
    const c = reconcileSlots(0, [{ candidates: [0, 0.001] }, { candidates: [0] }], { max: 1 });
    expect(c.capped).toBe(true);
    expect(c.pinned).toEqual([null, null]);
    expect(reconcileSlots(10, [{ candidates: null }])).toBeNull();
  });
});

describe("provedLocks (D209)", () => {
  const logs = new Map([
    ["a", [g("2026-11-02", 30, 40), g("2026-11-04", 30, 10)]],
    ["b", [g("2026-11-02", 30, 20), g("2026-11-04", 30, 35)]],
  ]);
  it("returns the slots the official total pins", () => {
    const m = provedLocks({ official: 60, starters: ["a", "b", "0"], logs, season: "2026", week: 6 });
    expect([...m]).toEqual([["a", 40], ["b", 20]]);
  });
  it("proves nothing when a starter has no log or there is no official total", () => {
    expect(provedLocks({ official: 60, starters: ["a", "zz"], logs, season: "2026", week: 6 }).size).toBe(0);
    expect(provedLocks({ official: null, starters: ["a", "b"], logs, season: "2026", week: 6 }).size).toBe(0);
  });
});

describe("slotFacts (D261)", () => {
  const g = (date, fp, sp = 30) => ({ season: "2026", week: 6, date, fp, sp, complete: true });
  const logs = new Map([["a", [g("2026-11-23", 20), g("2026-11-25", 30)]], ["b", [g("2026-11-23", 25), g("2026-11-25", 35)]], ["c", [g("2026-11-23", 11), g("2026-11-25", 14)]]]);
  const args = { starters: ["a", "b", "c"], logs, season: "2026", week: 6 };
  it("names a score only when every fit agrees, and lists the rest", () => {
    // 20 + 35 and 30 + 25 both make 55 beside c's 14
    const f = slotFacts({ ...args, official: 69 });
    expect(f.get("c")).toEqual({ proved: 14, possible: [14] });
    expect(f.get("a").proved).toBeNull();
    expect([...f.get("a").possible].sort()).toEqual([20, 30]);
    // one recorded lock settles the others
    expect(slotFacts({ ...args, official: 69, lockedScore: (p) => (p === "a" ? 30 : null) }).get("b")).toEqual({ proved: 25, possible: [25] });
  });
  it("claims nothing when no week fits", () => {
    expect(slotFacts({ ...args, official: 1 }).size).toBe(0);
  });
});

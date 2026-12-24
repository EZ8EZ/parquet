import { describe, expect, it } from "vitest";
import { HELD_DOTS, entryDist, entryValue, heldAgainst, simulateTotals, startChain } from "./winprob.js";

describe("the opponent's lock share at every deadline (D137)", () => {
  const p = { id: "z", sample: [5, 10, 40, 45], q: 1, r: [0, 25, 30, 32, 33, 34, 35], H: (k, x) => Math.max(x, 20 + k), games: [{ plays: true }, { plays: true }, { plays: true }], x: null };
  it("leaves a walk unchanged without a share", () => {
    const a = simulateTotals({ fixed: 0, riders: [], slots: [p] }, { sims: 400, seed: 3 });
    const b = simulateTotals({ fixed: 0, riders: [], slots: [p], lockShare: null }, { sims: 400, seed: 3 });
    expect(Array.from(a)).toEqual(Array.from(b));
  });
  it("with a share of 1 he keeps his first game's score", () => {
    const t = simulateTotals({ fixed: 0, riders: [], slots: [p], lockShare: 1 }, { sims: 400, seed: 3 });
    for (const v of t) expect(p.sample).toContain(v);
  });
  it("a share below 1 pulls the mean toward a random lock (here down)", () => {
    const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
    const none = simulateTotals({ fixed: 0, riders: [], slots: [p] }, { sims: 3000, seed: 3 });
    const some = simulateTotals({ fixed: 0, riders: [], slots: [p], lockShare: 0.3 }, { sims: 3000, seed: 3 });
    expect(mean(Array.from(some))).toBeLessThan(mean(Array.from(none)));
  });
});

describe("where a hold ends up (D262)", () => {
  const mean = (d) => d.reduce((t, [y, m]) => t + y * m, 0);
  const mass = (d) => d.reduce((t, [, m]) => t + m, 0);
  const A = { id: "a", sample: [5, 12, 20, 31, 44], q: 0.9, games: [{ p: 0.97 }, { p: 0.6 }, { plays: null }] };
  const B = { id: "b", sample: [10, 18, 26], q: 0.8, games: [{ p: 0.8 }, { plays: false }, { plays: true }] };
  const live = { ...startChain(A, B), first: { ...A, games: A.games.slice(0, 1), xLive: { mean: 22, sd: 6 } } };
  it("is a whole distribution whose mean is the engine's expected value, for every kind of entry", () => {
    for (const e of [A, B, startChain(A, B), startChain(A, null, { allowAfter: false }), live]) {
      expect(mass(entryDist(e))).toBeCloseTo(1, 9);
      expect(mean(entryDist(e))).toBeCloseTo(entryValue(e), 9);
    }
    expect(entryDist(null)).toEqual([[0, 1]]);
  });
  it("by hand: two games, a 10 or a 30 each, always plays: 30 three times in four", () => {
    const d = entryDist({ sample: [10, 30], q: 1, games: [{ p: 1 }, { p: 1 }] });
    expect(d).toEqual([[10, 0.25], [30, 0.75]]);
    const v = heldAgainst(d, 20);
    expect(v).toMatchObject({ pHigher: 0.75, higherBy: 10, pLower: 0.25, lowerBy: 10 });
    expect(v.ends).toHaveLength(HELD_DOTS);
    expect(v.ends.filter((y) => y === 30)).toHaveLength(15);
  });
  it("the chance and the size of each side add back up to the expected change", () => {
    const x = 24;
    const v = heldAgainst(entryDist(A), x);
    expect(v.pHigher * v.higherBy - v.pLower * v.lowerBy).toBeCloseTo(entryValue(A) - x, 9);
  });
});

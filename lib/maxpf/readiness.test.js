import { describe, expect, it } from "vitest";
import { avgRanks, pearson, permutationP, pooledSpearman, rhoInterval, spearman } from "./stats.js";
import { readinessRead, strength } from "./readiness.js";
import { READINESS } from "./readiness.data.js";

describe("rank statistics (D185)", () => {
  it("averages tied ranks", () => {
    expect(avgRanks([10, 30, 20, 30])).toEqual([4, 1.5, 3, 1.5]);
    expect(avgRanks([10, 30, 20], "asc")).toEqual([1, 3, 2]);
  });
  it("Spearman is 1 for any increasing relation and -1 for a decreasing one", () => {
    expect(spearman([1, 2, 3, 4, 5], [1, 4, 9, 16, 25])).toBeCloseTo(1, 10);
    expect(spearman([1, 2, 3, 4, 5], [5, 3, 2, 1, 0])).toBeCloseTo(-1, 10);
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNull();
  });
  it("pools within-group ranks, so a level shift between groups does not count", () => {
    const g = [{ x: [1, 2, 3], y: [10, 20, 30] }, { x: [100, 200, 300], y: [3, 2, 1] }];
    expect(pooledSpearman(g)).toEqual({ rho: 0, n: 6 });
    expect(pooledSpearman([{ x: [1, 2, 3, 4], y: [1, 2, 3, 4] }]).rho).toBeCloseTo(1, 10);
  });
  it("gives an interval around rho and a reproducible permutation p", () => {
    const [lo, hi] = rhoInterval(0.5, 42);
    expect(lo).toBeLessThan(0.5);
    expect(hi).toBeGreaterThan(0.5);
    const groups = [{ x: [1, 2, 3, 4, 5, 6, 7, 8], y: [1, 2, 3, 4, 5, 6, 7, 8] }];
    const p = permutationP(groups, { iterations: 2000 });
    expect(p).toBe(permutationP(groups, { iterations: 2000 }));
    expect(p).toBeLessThan(0.01);
  });
});

describe("the readiness read (D185)", () => {
  it("is measured on 4 seasons x 14 rosters, and 3 season pairs for last season -> this", () => {
    expect(READINESS.same.n).toBe(56);
    expect(READINESS.early.n).toBe(56);
    expect(READINESS.prev.n).toBe(42);
    expect(READINESS.same.seasons).toEqual(["2022", "2023", "2024", "2025"]);
    expect(READINESS.same.top4.n + READINESS.same.rest.n).toBe(56);
    // 8 of 14 make the playoffs each season
    expect(READINESS.same.top4.playoffs + READINESS.same.rest.playoffs).toBe(32);
  });

  it("words the strength plainly and never as a verdict", () => {
    expect(strength(0.1)).toBe("little");
    expect(strength(0.3)).toBe("weak");
    expect(strength(0.49)).toBe("moderate");
    expect(strength(0.7)).toBe("strong");
    expect(strength(null)).toBe("unknown");
    const r = readinessRead();
    expect(r.sentence).toContain(`n = ${READINESS.prev.n}`);
    expect(r.sentence).toContain(strength(READINESS.prev.wins.rho));
    expect(r.sentence).not.toMatch(/\b(ready|should|winner|loser)\b/i);
    expect(r.caveat).toMatch(/offseason/);
    expect(r.figures.map((f) => f.key)).toEqual(["prev", "early", "same"]);
    expect(r.table[0].top).toBe(`${READINESS.prev.top4.playoffs} of ${READINESS.prev.top4.n}`);
  });

  it("says when last season's true max is no closer than last season's wins", () => {
    const fake = structuredClone(READINESS);
    fake.prev.wins.rho = 0.1;
    fake.prevWins.wins.rho = 0.5;
    expect(readinessRead(fake).sentence).toMatch(/little guide .* no closer than/);
    fake.prev.wins.rho = 0.6;
    expect(readinessRead(fake).sentence).toMatch(/a little closer than/);
  });
});

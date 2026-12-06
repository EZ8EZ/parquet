import { describe, expect, it } from "vitest";
import { BANDS, competitionRanks, gradeWeek, letterForRank, zScores } from "./grade.js";

const lettersFor = (n) => Array.from({ length: n }, (_, i) => letterForRank(i + 1, n)).join("");

describe("letterForRank", () => {
  it("reproduces the owner's twelve-team bands exactly", () => {
    expect(lettersFor(12)).toBe("AABBCCCCDDFF");
  });
  it("keeps the bands as shares of the field for this league's fourteen", () => {
    expect(lettersFor(14)).toBe("AABBBCCCCDDDFF");
  });
  it("covers small fields without a gap", () => {
    expect(lettersFor(1)).toBe("C");
    expect(lettersFor(6)).toBe("ABCCDF");
    for (let n = 1; n <= 20; n++) expect(lettersFor(n)).toMatch(/^A*B*C*D*F*$/);
  });
  it("returns null for nonsense", () => {
    expect(letterForRank(0, 12)).toBeNull();
    expect(letterForRank(1, 0)).toBeNull();
  });
  it("ends at F with the whole field", () => {
    expect(BANDS.at(-1)).toEqual({ letter: "F", upTo: 1 });
  });
});

describe("zScores", () => {
  it("uses the population SD", () => {
    const z = zScores([1, 2, 3]);
    expect(z[0]).toBeCloseTo(-1.2247, 4);
    expect(z[1]).toBe(0);
    expect(z[2]).toBeCloseTo(1.2247, 4);
  });
  it("gives every z 0 when the SD is 0, and handles one value or none", () => {
    expect(zScores([5, 5, 5])).toEqual([0, 0, 0]);
    expect(zScores([7])).toEqual([0]);
    expect(zScores([])).toEqual([]);
  });
});

describe("competitionRanks", () => {
  it("shares the better rank on a tie", () => {
    expect(competitionRanks([10, 8, 8, 3])).toEqual([1, 2, 2, 4]);
  });
  it("ignores float dust", () => {
    expect(competitionRanks([0.1 + 0.2, 0.3])).toEqual([1, 1]);
  });
});

describe("gradeWeek", () => {
  const twelve = Array.from({ length: 12 }, (_, i) => ({ rosterId: i + 1, lock: 12 - i, bench: 0.9 - i * 0.01 }));

  it("ranks twelve rosters into the owner's bands, best first", () => {
    const g = gradeWeek(twelve);
    expect(g.n).toBe(12);
    expect(g.rows.map((r) => r.overall.letter).join("")).toBe("AABBCCCCDDFF");
    expect(g.rows[0].rosterId).toBe(1);
    expect(g.rows[0].lock.letter).toBe("A");
    expect(g.rows[0].bench.letter).toBe("A");
    expect(g.rows[0].overall.basis).toBe("both");
  });

  it("weights the two parts equally (mean of the z-scores)", () => {
    const g = gradeWeek([
      { rosterId: 1, lock: 10, bench: 0.5 },
      { rosterId: 2, lock: 0, bench: 1.0 },
      { rosterId: 3, lock: 5, bench: 0.75 },
    ]);
    const s = Object.fromEntries(g.rows.map((r) => [r.rosterId, r.overall.score]));
    expect(s[1]).toBeCloseTo(0, 9);
    expect(s[2]).toBeCloseTo(0, 9);
    expect(s[3]).toBeCloseTo(0, 9);
    // all tied: everyone shares rank 1
    expect(g.rows.every((r) => r.overall.rank === 1)).toBe(true);
  });

  it("ties share the better letter", () => {
    const rows = twelve.map((r) => ({ ...r }));
    rows[2] = { ...rows[1], rosterId: 3 }; // 3 ties 2 on both parts
    const g = gradeWeek(rows);
    const third = g.rows.find((r) => r.rosterId === 3);
    expect(third.overall.rank).toBe(2);
    expect(third.overall.letter).toBe("A");
  });

  it("grades a roster with one part missing on the other part alone", () => {
    const rows = twelve.map((r) => (r.rosterId === 5 ? { ...r, bench: null } : r));
    const g = gradeWeek(rows);
    const five = g.rows.find((r) => r.rosterId === 5);
    expect(five.bench).toBeNull();
    expect(five.overall.basis).toBe("lock");
    expect(five.overall.score).toBeCloseTo(five.lock.z, 12);
    // the bench part is ranked among the eleven that have it
    expect(g.rows.find((r) => r.rosterId === 1).bench.n).toBe(11);
  });

  it("leaves a roster with no data ungraded and last", () => {
    const g = gradeWeek([...twelve.slice(0, 3), { rosterId: 99, lock: null, bench: undefined }]);
    expect(g.n).toBe(3);
    const last = g.rows.at(-1);
    expect(last.rosterId).toBe(99);
    expect(last.overall).toBeNull();
  });

  it("gives every z 0 when a part does not vary", () => {
    const g = gradeWeek([
      { rosterId: 1, lock: 0, bench: 0.9 },
      { rosterId: 2, lock: 0, bench: 0.8 },
    ]);
    expect(g.rows.every((r) => r.lock.z === 0 && r.lock.rank === 1)).toBe(true);
    expect(g.rows[0].rosterId).toBe(1);
  });
});

import { describe, expect, it } from "vitest";
import { regradeLine, regradeShift } from "./regrade.js";

const NOW = { id: "R3", date: "2027-01-10" };

it("never compares a joint span with one week's grade (D263)", () => {
  const r = regradeShift([{ from: 4, week: 5, diff: 7.5 }, { from: 6, week: 6, diff: 3 }], { version: "R1", weeks: [{ week: 5, diff: -2.5 }, { week: 6, diff: 1 }] });
  expect(r.moved.map((m) => m.week)).toEqual([6]);
});

describe("re-grading past weeks (D243)", () => {
  it("says nothing moved when there is no earlier version, or it is today's", () => {
    expect(regradeShift([{ week: 1, diff: 2 }], null, NOW)).toBeNull();
    expect(regradeShift([{ week: 1, diff: 2 }], { version: "R3", weeks: [] }, NOW)).toBeNull();
    expect(regradeLine(null, NOW).text).toBe("Graded with today's rules (R3, Jan 10).");
  });
  it("lists the weeks whose grade moved under the new rules, and counts the rest", () => {
    const s = regradeShift(
      [
        { week: 1, diff: 4.0 },
        { week: 2, diff: -1.5 },
        { week: 3, diff: 0 },
        { week: 4, diff: 2 },
      ],
      { version: "R1", weeks: [{ week: 1, diff: 4.02 }, { week: 2, diff: 3.5 }, { week: 3, diff: 0 }] },
      NOW,
    );
    expect(s.from).toBe("R1");
    expect(s.moved).toEqual([{ week: 2, before: 3.5, after: -1.5 }]);
    expect(s.same).toBe(2);
    expect(regradeLine(s, NOW).text).toBe("Graded with today's rules (R3, Jan 10). Re-graded since R1: 1 week moved.");
    expect(regradeLine(s, NOW).why[0]).toMatch(/^R2: /);
  });
  it("says so plainly when a rules change moved no finished week", () => {
    const s = regradeShift([{ week: 1, diff: 1 }], { version: "R1", weeks: [{ week: 1, diff: 1 }] }, NOW);
    expect(regradeLine(s, NOW).text).toMatch(/no finished week moved\.$/);
  });
});

import { describe, expect, it } from "vitest";
import { maxPfSeason, maxPfSeasons } from "./index.js";

describe("true max PF (D146)", () => {
  it("covers every season on record", () => {
    expect(maxPfSeasons()).toEqual(expect.arrayContaining(["2022", "2023", "2024", "2025"]));
  });
  it("never puts the true max under Sleeper's starters-only max, or the banked total over either", () => {
    for (const s of maxPfSeasons()) {
      const d = maxPfSeason(s);
      expect(d.rows.length).toBe(14);
      for (const r of d.rows) {
        expect(r.trueMax).toBeGreaterThanOrEqual(r.starterMax - 0.05);
        if (r.actual != null) expect(r.actual).toBeLessThanOrEqual(r.starterMax + 0.05);
      }
    }
  });
  it("fills this season's banked column from the standings only when it covers every week played", () => {
    const cur = maxPfSeasons()[0];
    const d = maxPfSeason(cur);
    const live = new Map(d.rows.map((r) => [r.rosterId, 100]));
    expect(maxPfSeason(cur, { liveActual: live, gamesPlayed: d.weeks }).rows[0].actual).toBe(100);
    const stale = maxPfSeason(cur, { liveActual: live, gamesPlayed: d.weeks + 1 });
    expect(stale.stale).toBe(true);
  });
});

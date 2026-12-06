import { describe, expect, it } from "vitest";
import { maxPfSeason, maxPfSeasons } from "./index.js";
import { rankChange, rankLabel, rosterTrend, shortSeason, trendLine } from "./trend.js";
import { TRUE_MAX_PF } from "./trueMaxPf.data.js";

// A tiny record: two seasons, three rosters, roster 3 changes managers between them.
const tiny = {
  builtAt: "2026-12-06",
  genesis: "2024",
  seasons: {
    2024: { regularWeeks: 2, owners: { 1: "a", 2: "b", 3: "c" }, teams: { 1: "A", 2: "B", 3: "C" }, weeks: { 1: [[1, 100, 90, 80], [2, 120, 110, 100], [3, 110, 100, 90]], 2: [[1, 100, 90, 80], [2, 120, 110, 100], [3, 90, 80, 70]], 3: [[1, 999, 999, 999], [2, 1, 1, 1], [3, 1, 1, 1]] } },
    2025: { regularWeeks: 3, owners: { 1: "a", 2: "b", 3: "z" }, teams: { 1: "A", 2: "B", 3: "Zed" }, weeks: { 1: [[1, 130, 120, 110], [2, 100, 90, 80], [3, 130, 120, 100]] } },
  },
};

describe("season ranking (D185)", () => {
  it("ranks a season by regular-season true max, ties sharing a rank, playoff weeks left out", () => {
    const s = maxPfSeason("2024", { data: tiny });
    expect(s.rows.map((r) => [r.rosterId, r.trueMax, r.rank])).toEqual([[2, 240, 1], [1, 200, 2], [3, 200, 2]]);
    expect(s.weeks).toBe(2);
    expect(s.regularWeeks).toBe(2);
    expect(maxPfSeason("2025", { data: tiny }).rows.filter((r) => r.rank === 1).map((r) => r.rosterId).sort()).toEqual([1, 3]);
  });

  it("keeps only the first N weeks when asked (the readiness study's early read)", () => {
    const s = maxPfSeason("2024", { data: tiny, throughWeek: 1 });
    expect(s.weeks).toBe(1);
    expect(s.rows.map((r) => r.rosterId)).toEqual([2, 3, 1]);
  });

  it("every real season ranks 14 rosters 1..14 in true max order", () => {
    for (const season of maxPfSeasons()) {
      const rows = maxPfSeason(season).rows;
      expect(rows).toHaveLength(14);
      expect(rows[0].rank).toBe(1);
      for (let i = 1; i < rows.length; i++) expect(rows[i].rank).toBe(rows[i].trueMax === rows[i - 1].trueMax ? rows[i - 1].rank : i + 1);
    }
  });
});

describe("a roster across seasons (D185)", () => {
  it("follows the roster id, marks manager changes and the partial season", () => {
    const t = rosterTrend(3, tiny);
    expect(t.map((s) => s.season)).toEqual(["2024", "2025"]);
    expect(t.map((s) => s.rank)).toEqual([2, 1]);
    expect(t[0].managerChanged).toBe(true); // "c" ran it in 2024, "z" now
    expect(t[1].managerChanged).toBe(false);
    expect(t[0].partial).toBe(false);
    expect(t[1]).toMatchObject({ partial: true, weeks: 1, regularWeeks: 3, team: "Zed" });
    expect(t[0].change).toBeNull();
    expect(t[1].change).toMatchObject({ places: 1, sign: "up", label: "▲1" });
    expect(trendLine(t)).toBe("#2 → #1");
    expect(rosterTrend(null, tiny)).toBeNull();
    expect(rosterTrend(99, tiny).every((s) => s.rank == null)).toBe(true);
  });

  it("covers 2022-23 to the season in play for every real roster, the last one partial", () => {
    for (let rid = 1; rid <= 14; rid++) {
      const t = rosterTrend(rid, TRUE_MAX_PF);
      expect(t[0].season).toBe("2022");
      expect(t.every((s) => s.rank >= 1 && s.rank <= 14)).toBe(true);
      expect(t.slice(0, -1).every((s) => !s.partial)).toBe(true);
    }
    // roster 11 changed hands between 2024 and 2025 (lib/playoffs.js); its trend says so
    expect(rosterTrend(11, TRUE_MAX_PF).map((s) => s.managerChanged)).toEqual([true, true, true, false, false]);
  });

  it("prints ranks and changes compactly", () => {
    expect(rankLabel(3)).toBe("#3");
    expect(rankLabel(null)).toBeNull();
    expect(rankChange(9, 7)).toMatchObject({ label: "▲2", spoken: "up 2 places" });
    expect(rankChange(4, 5)).toMatchObject({ label: "▼1", spoken: "down 1 place", sign: "down" });
    expect(rankChange(4, 4)).toMatchObject({ label: "=", sign: "same" });
    expect(rankChange(null, 4)).toBeNull();
    expect(shortSeason("2026")).toBe("26-27");
    expect(shortSeason("2099")).toBe("99-00");
  });
});

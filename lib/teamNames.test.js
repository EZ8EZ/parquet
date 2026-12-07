import { describe, expect, it } from "vitest";
import { TEAM_NAMES, managerAt } from "./teamNames.data.js";

describe("team-name directory (D207)", () => {
  it("has exactly one name per roster per season, 2022-2026, all 14 rosters", () => {
    for (const season of ["2022", "2023", "2024", "2025", "2026"]) {
      for (let rid = 1; rid <= 14; rid++) {
        expect(TEAM_NAMES.filter((t) => t.rosterId === rid && t.seasons.includes(season))).toHaveLength(1);
      }
    }
  });
  it("finds the manager for a roster that season", () => {
    expect(managerAt("2024", 2)).toBe("Yag");
    expect(managerAt(2025, 11)).toBe("DeWitt");
    expect(managerAt("2023", 11)).toBe("DTKB");
    expect(managerAt("2019", 1)).toBeNull();
  });
  it("returns nothing when the resolved team name doesn't match (another league)", () => {
    expect(managerAt("2024", 2, "Team yagevlevi")).toBe("Yag");
    expect(managerAt("2024", 2, "Fixture Team")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { candidates, eastern, namesAt } from "./snapshot-report.mjs";

describe("live official injury report (D151)", () => {
  it("reads the Eastern wall clock", () => {
    expect(eastern(new Date("2026-11-30T22:05:00Z"))).toEqual({ ymd: "2026-11-30", minutes: 17 * 60 + 5 });
  });
  it("names both stamp styles", () => {
    expect(namesAt("2026-11-30", 17 * 60)).toEqual(["Injury-Report_2026-11-30_05_00PM.pdf", "Injury-Report_2026-11-30_05PM.pdf"]);
    expect(namesAt("2026-11-30", 17 * 60 + 15)).toEqual(["Injury-Report_2026-11-30_05_15PM.pdf"]);
    expect(namesAt("2026-11-30", 11 * 60 + 30)).toEqual(["Injury-Report_2026-11-30_11_30AM.pdf"]);
  });
  it("tries newest first and stops at the report it already has", () => {
    const c = candidates(new Date("2026-11-30T22:20:00Z"), "Injury-Report_2026-11-30_04_45PM.pdf");
    expect(c).toEqual(["Injury-Report_2026-11-30_05_15PM.pdf", "Injury-Report_2026-11-30_05_00PM.pdf", "Injury-Report_2026-11-30_05PM.pdf"]);
  });
});

import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { parseReport, parseReportText, categorize } from "./officialReport.js";

// Trimmed `pdftotext -layout` output of real reports (ak-static.cms.nba.com/referee/injury/).
const fixture = (name) => readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");
const find = (rows, player) => rows.find((r) => r.player === player);

describe("parseReportText: 2022-10-18 05PM (two game dates, NOT YET SUBMITTED)", () => {
  const r = parseReportText(fixture("report-2022-10-18.txt"));

  it("reads the title time and every status line", () => {
    expect(r.reportedAt).toBe("2022-10-18 05:30 PM");
    expect(r.rows).toHaveLength(20);
    expect(r.unparsed).toEqual([]);
  });

  it("carries date, time, matchup and team down to continuation rows", () => {
    expect(find(r.rows, "Williams III, Robert")).toMatchObject({ gameDate: "2022-10-18", gameTime: "07:30", matchup: "PHI@BOS", team: "Boston Celtics", teamAbbr: "BOS", status: "Out", reason: "Injury/Illness - Left Knee; Surgery", category: "surgery" });
    expect(find(r.rows, "Westbrook, Russell")).toMatchObject({ gameDate: "2022-10-18", matchup: "LAL@GSW", teamAbbr: "LAL", status: "Probable", category: "soreness" });
  });

  it("switches to the next game date mid-report (late reports list tomorrow's games)", () => {
    expect(find(r.rows, "Bagley III, Marvin")).toMatchObject({ gameDate: "2022-10-19", matchup: "ORL@DET", teamAbbr: "DET" });
    // matchup with no time on its line inherits the time above
    expect(find(r.rows, "Curry, Seth")).toMatchObject({ gameDate: "2022-10-19", gameTime: "07:00", matchup: "NOP@BKN", teamAbbr: "BKN", category: "reconditioning" });
    expect(find(r.rows, "Hayes, Jaxson")).toMatchObject({ matchup: "NOP@BKN", teamAbbr: "NOP", status: "Questionable", category: "tear" });
  });

  it("records teams that had not filed", () => {
    expect(r.notSubmitted.map((x) => x.teamAbbr)).toEqual(["MEM", "NYK", "MIN", "OKC", "UTA"]);
    expect(r.notSubmitted[0]).toMatchObject({ gameDate: "2022-10-19", matchup: "NYK@MEM" });
    // the team after a NOT YET SUBMITTED line is the filing team, not the non-filer
    expect(find(r.rows, "Gillespie, Collin")).toMatchObject({ teamAbbr: "DEN", matchup: "DEN@UTA", category: "fracture" });
  });
});

describe("parseReportText: 2025-01-20 (a row split across a page break)", () => {
  const rows = parseReport(fixture("report-2025-01-20.txt"));

  it("joins the reason tail at the top of the next page to the last row of the previous page", () => {
    expect(find(rows, "Ball, Lonzo")).toMatchObject({
      teamAbbr: "CHI",
      matchup: "CHI@LAC",
      status: "Questionable",
      reason: "Injury/Illness - Right Quadricep; Contusion; Left Knee; Injury Management",
      category: "soreness",
    });
    expect(find(rows, "Carter, Jevon")).toMatchObject({ teamAbbr: "CHI", reason: "Injury/Illness - N/a; Illness", category: "illness" });
  });

  it("reassembles reasons wrapped above and below the player line", () => {
    expect(find(rows, "Dosunmu, Ayo")).toMatchObject({ status: "Questionable", reason: "Injury/Illness - Right Soleus; Strain; Injury Management", category: "strain" });
    expect(find(rows, "LaVine, Zach")).toMatchObject({ status: "Probable", reason: "Injury/Illness - Right Patella Tendon; Tendonitis", category: "soreness" });
  });

  it("classes non-injury rows", () => {
    expect(find(rows, "Harper Jr., Ron").category).toBe("g-league");
    expect(find(rows, "Reeves, Antonio").category).toBe("g-league");
    expect(find(rows, "Duarte, Chris").category).toBe("personal");
    expect(rows).toHaveLength(12);
  });
});

describe("parseReportText: 2026-11-25 05_00PM (newer layout: wrapped reasons, no ';')", () => {
  const r = parseReportText(fixture("report-2026-11-25.txt"));

  it("parses all rows on two pages", () => {
    expect(r.reportedAt).toBe("2026-11-25 05:00 PM");
    expect(r.rows).toHaveLength(34);
    expect(r.unparsed).toEqual([]);
    expect(new Set(r.rows.map((x) => x.gameDate))).toEqual(new Set(["2026-11-25"]));
  });

  it("joins a three-line wrapped reason", () => {
    expect(find(r.rows, "Hukporti, Ariel")).toMatchObject({ teamAbbr: "PHI", status: "Out", reason: "Injury/Illness - Right Achilles Tendon Rupture / Tear", category: "tear" });
    expect(find(r.rows, "Kalkbrenner, Ryan")).toMatchObject({ teamAbbr: "CHA", reason: "Injury/Illness - Left Hip Soreness / Tightness", category: "soreness" });
  });

  it("keeps team context across a page that starts mid-team with no date line", () => {
    expect(find(r.rows, "Knueppel, Kon")).toMatchObject({ teamAbbr: "CHA", matchup: "CHI@CHA", gameTime: "07:00" });
    expect(find(r.rows, "Mobley, Evan")).toMatchObject({ teamAbbr: "CLE", matchup: "CLE@NYK", gameTime: "07:30", category: "sprain" });
    expect(find(r.rows, "Beringer, Joan")).toMatchObject({ teamAbbr: "MIN", matchup: "MIN@OKC", gameTime: "07:30", status: "Available" });
  });

  it("appends a reason continued on the next page", () => {
    expect(find(r.rows, "Edwards, Anthony")).toMatchObject({ reason: "Injury/Illness - Right Knee Arthroscopy", category: "surgery" });
    expect(find(r.rows, "Zikarsky, Rocco")).toMatchObject({ teamAbbr: "MIN", category: "g-league" });
  });

  it("handles names with suffixes, hyphens and apostrophes", () => {
    expect(find(r.rows, "Udeh Jr., Ernest").category).toBe("g-league");
    expect(find(r.rows, "Towns, Karl-Anthony")).toMatchObject({ status: "Probable", category: "soreness" });
    expect(find(r.rows, "Tomlin, Nae'Qwan")).toMatchObject({ category: "fracture" });
    expect(find(r.rows, "Allen, Grayson").category).toBe("concussion");
  });
});

describe("categorize", () => {
  it.each([
    ["Injury/Illness - Left Knee; Surgery", "surgery"],
    ["Injury/Illness - Left Knee; ACL Repair", "surgery"],
    ["Injury/Illness - Right Hand; Metacarpal Fractures", "fracture"],
    ["Injury/Illness - Right Hamstring; Tear", "tear"],
    ["Injury/Illness - Right Knee; MCL Sprain", "sprain"],
    ["Injury/Illness - Left Adductor Strain", "strain"],
    ["Injury/Illness - Left Foot; Contusion", "soreness"],
    ["Injury/Illness - Upper Back; Tightness", "soreness"],
    ["Injury/Illness - Illness; Non-Covid", "illness"],
    ["Health and Safety Protocols", "illness"],
    ["Rest", "rest"],
    ["Injury/Illness - Left Knee; Injury Management", "rest"],
    ["Return to Competition Reconditioning", "reconditioning"],
    ["Not With Team", "personal"],
    ["Personal Reasons", "personal"],
    ["Trade Pending", "personal"],
    ["G League - Two-Way", "g-league"],
    ["G League - On Assignment", "g-league"],
    ["League Suspension", "suspension"],
    ["Coach's Decision", "coach"],
    ["Concussion Protocol", "concussion"],
    ["-", "none"],
    ["Injury/Illness - Face; Mask", "other"],
  ])("%s -> %s", (reason, cat) => {
    expect(categorize(reason)).toBe(cat);
  });
});

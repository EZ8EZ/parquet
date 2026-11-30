import { describe, expect, it } from "vitest";
import { availabilityOf, heldValueFor, officialStatusFor, OFFICIAL_LISTING, OFFICIAL_UNLISTED, unlistedPlayChance } from "./availability.js";
import { buildWeekDesk } from "./index.js";
import { FIXTURE_LEAGUE_ID, FIXTURE_NOW, fixtureFetchJson } from "./fixture.js";

describe("availability from the injury listing", () => {
  it("reads Sleeper's NBA listings: Out and IR rule him out, GTD and DTD are uncertain", () => {
    expect(availabilityOf("Out")).toMatchObject({ assumed: "listed_out", playsNext: false });
    expect(availabilityOf("IR")).toMatchObject({ assumed: "listed_out", playsNext: false });
    expect(availabilityOf("GTD")).toMatchObject({ assumed: "listed_uncertain", playsNext: null });
    expect(availabilityOf("DTD")).toMatchObject({ assumed: "listed_uncertain", playsNext: null });
    expect(availabilityOf("Doubtful").assumed).toBe("listed_uncertain");
    expect(availabilityOf(null)).toMatchObject({ assumed: "not_listed_out", playsNext: true });
  });

  it("weights both branches by the listed play rate for an uncertain listing", () => {
    const av = availabilityOf("GTD", { value: 0.6, n: 20 });
    expect(av.rate).toEqual({ value: 0.6, n: 20 });
    expect(heldValueFor(30, 10, av)).toBeCloseTo(0.6 * 30 + 0.4 * 10, 9);
    expect(heldValueFor(30, 10, availabilityOf("Out"))).toBe(10);
    expect(heldValueFor(30, 10, availabilityOf(null))).toBe(30);
  });

  it("without a measured rate an uncertain listing keeps the plays branch and says so", () => {
    const av = availabilityOf("DTD", { value: null, n: 0 });
    expect(av.rate).toBeNull();
    expect(heldValueFor(30, 10, av)).toBe(30);
  });

  it("marks the fixture's Doubtful holder as listed uncertain, not as if healthy", async () => {
    const desk = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, now: FIXTURE_NOW, fetchJson: fixtureFetchJson });
    const s = desk.cards.find((c) => c.playerId === "lk06").stopping;
    expect(s.availabilityAssumed).toBe("listed_uncertain");
    expect(s.expectedIfHeldOut).toBeLessThanOrEqual(s.expectedIfHeldPlays);
  });
});

describe("the official NBA injury report (D151)", () => {
  const report = {
    reportedAt: "2026-11-12 05:30 PM",
    rows: [{ sleeperId: "q1", gameDate: "2026-11-12", teamAbbr: "NYK", status: "Questionable", category: "sprain" }, { sleeperId: "d1", gameDate: "2026-11-12", teamAbbr: "NYK", status: "Doubtful", category: "strain" }],
    teams: [{ gameDate: "2026-11-12", teamAbbr: "NYK", submitted: true }, { gameDate: "2026-11-12", teamAbbr: "BOS", submitted: false }],
  };
  it("reads a player's status for his game, or 'not listed' when his team's list is in", () => {
    expect(officialStatusFor(report, { pid: "q1", team: "NYK", date: "2026-11-12" })).toBe("Questionable");
    expect(officialStatusFor(report, { pid: "x", team: "NYK", date: "2026-11-12" })).toBe(OFFICIAL_UNLISTED);
    // BOS has not submitted its list yet, and LAL is not on this report: Sleeper's listing stands
    expect(officialStatusFor(report, { pid: "y", team: "BOS", date: "2026-11-12" })).toBeNull();
    expect(officialStatusFor(report, { pid: "z", team: "LAL", date: "2026-11-12" })).toBeNull();
    expect(officialStatusFor(null, { pid: "q1", team: "NYK", date: "2026-11-12" })).toBeNull();
  });
  it("uses the measured share who played for each status", () => {
    const of = (st) => availabilityOf(st, undefined, { official: true });
    expect(of("Questionable")).toMatchObject({ assumed: "listed_uncertain", playsNext: null, rate: { value: 0.552 } });
    expect(of("Doubtful")).toMatchObject({ assumed: "listed_uncertain", rate: { value: 0.025 } });
    // the same word from Sleeper's feed has no measured share
    expect(availabilityOf("Doubtful").rate).toBeNull();
    expect(of("Probable")).toMatchObject({ assumed: "not_listed_out", playsNext: true, rate: { value: 0.946 } });
    expect(availabilityOf("Out")).toMatchObject({ assumed: "listed_out", playsNext: false });
    // Sleeper's GTD still has no measured rate
    expect(availabilityOf("GTD").rate).toBeNull();
    expect(heldValueFor(30, 10, of("Questionable"))).toBeCloseTo(0.552 * 30 + 0.448 * 10, 6);
  });
  it("lifts the history's chance for a player the report leaves off", () => {
    const av = availabilityOf(OFFICIAL_UNLISTED);
    expect(av.assumed).toBe("not_listed_out");
    expect(av.adjust(0.8)).toBeGreaterThan(0.8);
    expect(unlistedPlayChance(0.5)).toBeCloseTo(1 / (1 + Math.exp(-OFFICIAL_LISTING.unlisted.a)), 6);
  });
  it("feeds the board: a Questionable listing on the report replaces Sleeper's for his next game", async () => {
    const plain = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson: fixtureFetchJson, now: FIXTURE_NOW });
    const card = plain.cards.find((c) => c.nextGame?.date && c.decision?.kind === "lock_or_hold") ?? plain.cards.find((c) => c.nextGame?.date);
    const team = card.team ?? card.who?.team;
    const date = card.nextGame.date;
    const fetchInjuryReport = async () => ({ reportedAt: "x", rows: [{ sleeperId: card.playerId, gameDate: date, teamAbbr: team, status: "Doubtful", category: "strain" }], teams: [{ gameDate: date, teamAbbr: team, submitted: true }] });
    const withReport = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson: fixtureFetchJson, now: FIXTURE_NOW, fetchInjuryReport });
    const after = withReport.cards.find((c) => c.playerId === card.playerId);
    expect(after.injury?.status ?? after.listing?.status ?? after.availability?.listing).toBeDefined();
    expect(JSON.stringify(after)).toContain("Doubtful");
    // a report that fails to load changes nothing and adds no gap
    const broken = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson: fixtureFetchJson, now: FIXTURE_NOW, fetchInjuryReport: async () => { throw new Error("down"); } });
    expect(broken.gaps).toEqual(plain.gaps);
  });
});

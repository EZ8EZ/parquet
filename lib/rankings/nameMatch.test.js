import { describe, expect, it } from "vitest";
import { buildNameIndex, isoDate, matchName, normalizeName, normalizeTeamCode } from "./nameMatch.js";

describe("normalizeName", () => {
  it("drops accents, punctuation and suffixes", () => {
    expect(normalizeName("Alperen Şengün")).toBe("alperen sengun");
    expect(normalizeName("Nikola Đurić")).toBe("nikola duric");
    expect(normalizeName("Jaren Jackson Jr.")).toBe("jaren jackson");
    expect(normalizeName("Trey Murphy III")).toBe("trey murphy");
    expect(normalizeName("Kel'el Ware")).toBe("kelel ware");
    expect(normalizeName("P.J. Washington")).toBe("pj washington");
    expect(normalizeName("Shai Gilgeous-Alexander")).toBe("shai gilgeous alexander");
  });
  it("keeps a first name that happens to look like a suffix", () => {
    expect(normalizeName("V Example")).toBe("v example");
  });
});

describe("team codes and dates", () => {
  it("maps source codes to Sleeper's", () => {
    expect(normalizeTeamCode("sa")).toBe("SAS");
    expect(normalizeTeamCode("PHO")).toBe("PHX");
    expect(normalizeTeamCode("BOS")).toBe("BOS");
    expect(normalizeTeamCode(null)).toBe("");
  });
  it("reads both date shapes", () => {
    expect(isoDate("1/4/2004")).toBe("2004-01-04");
    expect(isoDate("2004-01-04")).toBe("2004-01-04");
    expect(isoDate("Jan 4")).toBeNull();
  });
});

describe("matchName", () => {
  const players = [
    { playerId: "1", fullName: "Alperen Sengun", team: "HOU", birthDate: "2002-07-25" },
    { playerId: "2", fullName: "Jaylin Williams", team: "OKC", birthDate: "2002-06-29" },
    { playerId: "3", fullName: "Jaylin Williams", team: null, birthDate: "2000-07-26" },
    { playerId: "4", fullName: "Bub Carrington", team: "WAS", birthDate: "2005-07-21" },
    { playerId: "5", fullName: "Jalen Example", team: "BOS", birthDate: null },
    { playerId: "6", fullName: "Sam Twin", team: "MIA", birthDate: null },
    { playerId: "7", fullName: "Sam Twin", team: "MIA", birthDate: null },
    { playerId: "8", fullName: "Nicolas Sample", team: "BKN", birthDate: null },
  ];
  const idx = buildNameIndex(players);
  it("matches through accents and suffixes", () => {
    expect(matchName(idx, { name: "Alperen Şengün" })).toEqual({ playerId: "1", how: "exact" });
  });
  it("tells namesakes apart by team or birth date", () => {
    expect(matchName(idx, { name: "Jaylin Williams", team: "OKC" }).playerId).toBe("2");
    expect(matchName(idx, { name: "Jaylin Williams", dob: "7/26/2000" }).playerId).toBe("3");
  });
  it("leaves namesakes it cannot tell apart unmatched, never guessing", () => {
    expect(matchName(idx, { name: "Jaylin Williams" })).toEqual({ playerId: null, how: "ambiguous" });
    expect(matchName(idx, { name: "Sam Twin", team: "MIA" })).toEqual({ playerId: null, how: "ambiguous" });
  });
  it("uses the alias table for spellings met in live sources", () => {
    expect(matchName(idx, { name: "Carlton Carrington", team: "WAS" })).toEqual({ playerId: "4", how: "alias" });
  });
  it("falls back to surname + team + initial only when exactly one player fits", () => {
    expect(matchName(idx, { name: "Nic Sample", team: "BKN" })).toEqual({ playerId: "8", how: "loose" });
    expect(matchName(idx, { name: "Nic Sample", team: "NYK" })).toEqual({ playerId: null, how: "none" });
    expect(matchName(idx, { name: "Nic Sample" })).toEqual({ playerId: null, how: "none" });
  });
  it("reports a stranger as unmatched", () => {
    expect(matchName(idx, { name: "Nobody Known", team: "BOS" })).toEqual({ playerId: null, how: "none" });
    expect(matchName(idx, { name: "" })).toEqual({ playerId: null, how: "none" });
  });
});

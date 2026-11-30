import { describe, it, expect } from "vitest";
import { buildNameIndex, normalizePart, splitName } from "./names.js";

// Real Sleeper ids and spellings (from /v1/players/nba), trimmed to the cases under test.
const PLAYERS = {
  1085: { full_name: "Stephen Curry", first_name: "Stephen", last_name: "Curry", team: "GSW" },
  1254: { full_name: "Dennis Schröder", first_name: "Dennis", last_name: "Schröder", team: "CHA" },
  1416: { full_name: "Marcus Morris Sr.", first_name: "Marcus", last_name: "Morris Sr.", team: null },
  1613: { full_name: "Karl-Anthony Towns", first_name: "Karl-Anthony", last_name: "Towns", team: "NYK" },
  1658: { full_name: "Nikola Jokić", first_name: "Nikola", last_name: "Jokić", team: "DEN" },
  1868: { full_name: "Justin Jackson", first_name: "Justin", last_name: "Jackson", team: null },
  1924: { full_name: "Jaren Jackson Jr.", first_name: "Jaren", last_name: "Jackson Jr.", team: "UTA" },
  1986: { full_name: "Marvin Bagley III", first_name: "Marvin", last_name: "Bagley III", team: "DEN" },
  2009: { full_name: "Kevin Porter Jr.", first_name: "Kevin", last_name: "Porter Jr.", team: null },
  2193: { full_name: "Jae'Sean Tate", first_name: "Jae'Sean", last_name: "Tate", team: "HOU" },
  2190: { full_name: "KJ Martin", first_name: "KJ", last_name: "Martin", team: "UTA" },
  2543: { full_name: "Nate Williams", first_name: "Nate", last_name: "Williams", team: null },
  2715: { full_name: "Bub Carrington", first_name: "Bub", last_name: "Carrington", team: "WAS" },
  2733: { full_name: "Alex Sarr", first_name: "Alex", last_name: "Sarr", team: "WAS" },
  2757: { full_name: "Nikola Đurišić", first_name: "Nikola", last_name: "Đurišić", team: null },
  2839: { full_name: "Yongxi Cui", first_name: "Yongxi", last_name: "Cui", team: null },
  5006: { full_name: "Justin Jackson", first_name: "Justin", last_name: "Jackson", team: null },
};
const { match } = buildNameIndex(PLAYERS);
const id = (name, team, opts) => match(name, team, opts)?.id ?? null;

describe("normalizePart / splitName", () => {
  it("drops accents, punctuation and generational suffixes", () => {
    expect(normalizePart("Jokić")).toBe("jokic");
    expect(normalizePart("Bagley III")).toBe("bagley");
    expect(normalizePart("Porter Jr.")).toBe("porter");
    expect(normalizePart("Jae'Sean")).toBe("jaesean");
    expect(normalizePart("Karl-Anthony")).toBe("karl anthony");
    expect(normalizePart("Đurišić")).toBe("djurisic");
  });
  it("splits 'Last, First' and 'First Last'", () => {
    expect(splitName("Morris Sr., Marcus")).toEqual({ first: "marcus", last: "morris" });
    expect(splitName("Kevin Porter Jr.")).toEqual({ first: "kevin", last: "porter" });
  });
});

describe("buildNameIndex().match", () => {
  it("matches the official 'Last, First' form", () => {
    expect(id("Curry, Stephen", "GSW")).toBe("1085");
    expect(id("Bagley III, Marvin", "DET")).toBe("1986");
    expect(id("Porter Jr., Kevin", "HOU")).toBe("2009");
    expect(id("Morris Sr., Marcus", "LAC")).toBe("1416");
    expect(id("Towns, Karl-Anthony", "NYK")).toBe("1613");
    expect(id("Tate, Jae'Sean", "HOU")).toBe("2193");
  });
  it("matches across accents the report leaves out", () => {
    expect(id("Jokic, Nikola", "DEN")).toBe("1658");
    expect(id("Schroder, Dennis", "LAL")).toBe("1254");
    expect(id("Djurisic, Nikola", "ATL")).toBe("2757");
  });
  it("matches ESPN's 'First Last' form", () => {
    expect(id("Jaren Jackson Jr.", "UTA")).toBe("1924");
    expect(id("Stephen Curry", "GSW")).toBe("1085");
  });
  it("handles family-name-first listings, aliases and first-name prefixes", () => {
    expect(match("Yongxi, Cui", "BKN")).toEqual({ id: "2839", how: "swapped" });
    expect(match("Martin, Kenyon", "HOU")).toEqual({ id: "2190", how: "alias" });
    expect(match("Williams, Jeenathan", "POR")).toEqual({ id: "2543", how: "alias" });
    expect(match("Carrington, Carlton", "WAS")).toEqual({ id: "2715", how: "alias" });
    expect(match("Sarr, Alexandre", "WAS")).toEqual({ id: "2733", how: "prefix" });
  });
  it("uses the team at the time to separate namesakes, and refuses to guess otherwise", () => {
    expect(id("Jackson, Justin", "BOS")).toBeNull();
    const teamAt = (pid) => ({ 1868: "BOS", 5006: null })[pid];
    expect(id("Jackson, Justin", "BOS", { teamAt })).toBe("1868");
    expect(id("Jackson, Justin", "MIL", { teamAt })).toBeNull();
  });
  it("returns null for unknown players", () => {
    expect(id("Nobody, Some", "BOS")).toBeNull();
    expect(id("", "BOS")).toBeNull();
  });
});

import { readFileSync } from "node:fs";
import { describe, it, expect, vi } from "vitest";
import { parseEspnInjuries, fetchEspnInjuries, ESPN_INJURIES_URL } from "./espn.js";

// Recorded from the live feed on 2026-11-30 and trimmed (7 teams x 3 players; logos/links dropped).
const FEED = JSON.parse(readFileSync(new URL("./__fixtures__/espn-injuries-2026-11-30.json", import.meta.url), "utf8"));

const PLAYERS = {
  1085: { full_name: "Stephen Curry", first_name: "Stephen", last_name: "Curry", team: "GSW" },
  1752: { full_name: "Lauri Markkanen", first_name: "Lauri", last_name: "Markkanen", team: "UTA" },
  1803: { full_name: "Josh Hart", first_name: "Josh", last_name: "Hart", team: "NYK" },
  1924: { full_name: "Jaren Jackson Jr.", first_name: "Jaren", last_name: "Jackson Jr.", team: "UTA" },
  2317: { full_name: "Jock Landale", first_name: "Jock", last_name: "Landale", team: "ATL" },
  2577: { full_name: "Victor Wembanyama", first_name: "Victor", last_name: "Wembanyama", team: "SAS" },
};

describe("parseEspnInjuries", () => {
  const rows = parseEspnInjuries(FEED, { players: PLAYERS });
  const by = (name) => rows.find((r) => r.name === name);

  it("flattens every team's entries", () => {
    expect(rows).toHaveLength(20);
    expect(rows.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.returnDate))).toBe(true);
  });

  it("normalizes one entry", () => {
    expect(by("Jock Landale")).toEqual({
      name: "Jock Landale",
      team: "ATL",
      status: "Out",
      returnDate: "2026-12-01",
      type: "Toe",
      detail: "Sprain",
      side: "Right",
      updatedAt: "2026-11-29T02:13Z",
      comment: "Landale (toe) has been ruled out for Sunday's game against the Knicks.",
      espnId: "541412",
      sleeperId: "2317",
    });
  });

  it("maps ESPN team abbreviations to Sleeper's", () => {
    expect(by("Stephen Curry").team).toBe("GSW");
    expect(by("Josh Hart").team).toBe("NYK");
    expect(by("Victor Wembanyama").team).toBe("SAS");
    expect(by("Lauri Markkanen").team).toBe("UTA");
    expect(by("Felix Okpara").team).toBe("WAS");
  });

  it("keeps ESPN's status words and missing details as null", () => {
    expect(by("Josh Hart")).toMatchObject({ status: "Day-To-Day", detail: null, side: "Left" });
    expect(by("Felix Okpara")).toMatchObject({ status: "Suspension", type: "Suspension" });
  });

  it("maps names (with suffixes) to Sleeper ids, null when unknown", () => {
    expect(by("Jaren Jackson Jr.").sleeperId).toBe("1924");
    expect(by("Victor Wembanyama").sleeperId).toBe("2577");
    expect(by("Felix Okpara").sleeperId).toBeNull();
  });

  it("tolerates an empty or malformed payload", () => {
    expect(parseEspnInjuries(null)).toEqual([]);
    expect(parseEspnInjuries({ injuries: [{ injuries: [{}] }] })).toEqual([]);
    expect(parseEspnInjuries(FEED)[0].sleeperId).toBeNull(); // no players given
  });
});

describe("fetchEspnInjuries", () => {
  it("fetches the feed URL and parses it", async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => FEED }));
    const out = await fetchEspnInjuries({ players: PLAYERS, fetchImpl });
    expect(fetchImpl).toHaveBeenCalledWith(ESPN_INJURIES_URL, expect.any(Object));
    expect(out.fetchedAt).toBe("2026-11-30T22:13:03Z");
    expect(out.injuries).toHaveLength(20);
  });
  it("throws on an HTTP error", async () => {
    const fetchImpl = async () => ({ ok: false, status: 503 });
    await expect(fetchEspnInjuries({ fetchImpl })).rejects.toThrow("HTTP 503");
  });
});

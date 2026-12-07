import { describe, expect, it } from "vitest";
import { buildStints, latestSeenScore, matchingGameDate, seenNow, withBenchReturn } from "./stints.js";

const snap = (at, starters) => ({ fetchedAt: at, payload: [{ roster_id: 6, starters }] });
const locked = { state: "locked", reason: "banked_matches_earlier_game", certain: true, score: 26 };
const games = [
  { date: "2026-11-30", status: "complete", row: { sp: 1, fp: 26 } },
  { date: "2026-12-01", status: "complete", row: { sp: 1, fp: 14 } },
  { date: "2026-12-06", status: "pre_game", row: null },
];

describe("starter stints and the bench-return rule (D168)", () => {
  const stints = buildStints([
    snap("2026-11-30T16:00:00Z", ["j", "r"]),
    snap("2026-12-02T04:20:00Z", ["s", "r"]), // j benched
    snap("2026-12-03T10:00:00Z", ["s"]), // stray read without r ...
    snap("2026-12-03T10:10:00Z", ["s", "r"]), // ... back 10 minutes later
    snap("2026-12-04T17:00:00Z", ["j", "r"]), // j returns
  ]);

  it("keeps stints, ignoring a stray gap shorter than 25 minutes", () => {
    expect(stints.rosters[6].j).toEqual([["2026-11-30T16:00:00Z", "2026-12-02T04:20:00Z"], ["2026-12-04T17:00:00Z", null]]);
    expect(stints.rosters[6].r).toEqual([["2026-11-30T16:00:00Z", null]]);
    expect(stints.updatedAt).toBe("2026-12-04T17:00:00Z");
  });

  it("reads a lock as unknown when he came back from the bench after the game it matches", () => {
    expect(matchingGameDate(26, games)).toBe("2026-11-30");
    expect(withBenchReturn(locked, { stints, rosterId: 6, playerId: "j", banked: 26, weekGames: games })).toMatchObject({ state: "reset", reason: "returned_from_bench", certain: false, score: 26 });
  });

  it("makes his latest game's score lock-ineligible too when he left the lineup after it (D174)", () => {
    const open = { state: "unknown_until_next_tip", reason: "banked_equals_latest_game", certain: false, score: 14 };
    expect(withBenchReturn(open, { stints, rosterId: 6, playerId: "j", banked: 14, weekGames: games })).toMatchObject({ state: "reset", reason: "returned_from_bench", certain: false, score: 14 });
  });

  it("leaves everything else alone", () => {
    expect(withBenchReturn(locked, { stints, rosterId: 6, playerId: "r", banked: 26, weekGames: games })).toBe(locked);
    expect(withBenchReturn(locked, { stints: null, rosterId: 6, playerId: "j", banked: 26, weekGames: games })).toBe(locked);
    const reported = { ...locked, reason: "reported_locked" };
    expect(withBenchReturn(reported, { stints, rosterId: 6, playerId: "j", banked: 26, weekGames: games })).toBe(reported);
    // an open latest-game score of a player who stayed in the lineup
    const open = { state: "unknown_until_next_tip", reason: "banked_equals_latest_game", certain: false, score: 14 };
    expect(withBenchReturn(open, { stints, rosterId: 6, playerId: "r", banked: 14, weekGames: games })).toBe(open);
    // a copy that has him out of the lineup now is behind the live lineup: no claim
    const behind = buildStints([snap("2026-11-30T16:00:00Z", ["j"]), snap("2026-12-02T04:20:00Z", [])]);
    expect(withBenchReturn(locked, { stints: behind, rosterId: 6, playerId: "j", banked: 26, weekGames: games })).toBe(locked);
  });
});

describe("latest game's score once seen (D176)", () => {
  const wg = [
    { date: "2026-11-30", status: "complete", row: { sp: 1, fp: 26 } },
    { date: "2026-12-01", status: "complete", row: { sp: 1, fp: 14 } },
    { date: "2026-12-06", status: "pre_game", row: null },
  ];
  const at = (iso) => ({ 6: { j: { 26: "2026-12-06T17:00:00Z", 14: iso } } });

  it("records every score a slot showed while he started, with the last copy", () => {
    const st = buildStints([
      { fetchedAt: "2026-12-02T10:00:00Z", payload: [{ roster_id: 6, starters: ["j", "0"], starters_points: [14, 0] }] },
      { fetchedAt: "2026-12-02T10:10:00Z", payload: [{ roster_id: 6, starters: ["j"], starters_points: [26] }] },
      { fetchedAt: "2026-12-02T10:20:00Z", payload: [{ roster_id: 6, starters: ["j"], starters_points: [26] }] },
    ]);
    expect(st.seen).toEqual({ 6: { j: { 14: "2026-12-02T10:00:00Z", 26: "2026-12-02T10:20:00Z" } } });
  });

  // j left the lineup on 2 Dec and came back on 4 Dec (the Jabari case); k stayed in it
  const trip = { rosters: { 6: { j: [["2026-11-30T16:00:00Z", "2026-12-02T04:20:00Z"], ["2026-12-04T17:00:00Z", null]], k: [["2026-11-30T16:00:00Z", null]] } } };

  it("swaps a stale earlier game's score for the latest one seen on or after its date, after a bench trip", () => {
    expect(latestSeenScore(26, { seen: at("2026-12-02T03:00:00Z"), stints: trip, rosterId: 6, playerId: "j", weekGames: wg })).toEqual({ banked: 14, from: 26 });
    // seen only before that game: no claim
    expect(latestSeenScore(26, { seen: at("2026-11-30T20:00:00Z"), stints: trip, rosterId: 6, playerId: "j", weekGames: wg }).from).toBeNull();
    // this request's own reads count too
    expect(latestSeenScore(26, { seen: {}, stints: trip, rosterId: 6, playerId: "j", weekGames: wg, alsoSeen: [26, 14] }).banked).toBe(14);
  });

  it("keeps the earlier score for a player who stayed in the lineup, or without stints (D189)", () => {
    const seenK = { 6: { k: { 26: "2026-12-06T17:00:00Z", 14: "2026-12-02T03:00:00Z" } } };
    expect(latestSeenScore(26, { seen: seenK, stints: trip, rosterId: 6, playerId: "k", weekGames: wg })).toEqual({ banked: 26, from: null });
    expect(latestSeenScore(26, { seen: at("2026-12-02T03:00:00Z"), stints: null, rosterId: 6, playerId: "j", weekGames: wg, alsoSeen: [26, 14] })).toEqual({ banked: 26, from: null });
  });

  it("leaves every other score alone", () => {
    const seen = at("2026-12-02T03:00:00Z");
    for (const b of [14, 0, 9.5, null]) expect(latestSeenScore(b, { seen, stints: trip, rosterId: 6, playerId: "j", weekGames: wg }).from).toBeNull();
    expect(latestSeenScore(26, { seen, stints: trip, rosterId: 7, playerId: "j", weekGames: wg }).from).toBeNull();
  });

  it("reads this request's disputed values for a slot", () => {
    expect(seenNow([{ rosterId: 6, slot: 2, values: { 26: 2, 14: 1 } }], 6, 2).sort()).toEqual([14, 26]);
    expect(seenNow([{ rosterId: 6, slot: 2, values: { 26: 2 } }], 6, 1)).toEqual([]);
  });
});

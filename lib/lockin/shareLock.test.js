import { describe, expect, it } from "vitest";
import { resolveReport, rowsToEntries, shareFor } from "./shareLock.js";
import { indexKnownLocks } from "./knownLocks.js";
import { slotLockState } from "./slotLock.js";

const desk = {
  status: "in_season", leagueId: "L1", season: "2026", week: 7, rosterId: 6,
  slots: [{ index: 0, playerId: "2445", banked: 18.5 }, { index: 1, playerId: "2457", banked: 0 }, { index: 2, playerId: null, banked: null }],
  opponent: { rosterId: 12, slots: [{ index: 0, playerId: "100", banked: 31.04 }] },
};

describe("resolveReport (D195)", () => {
  it("takes the player, team and score from the board, not the request", () => {
    expect(resolveReport(desk, { side: "mine", slot: 0, state: "locked" })).toEqual({ key: { leagueId: "L1", season: "2026", week: 7, rosterId: 6, playerId: "2445" }, state: "locked", score: 18.5 });
    expect(resolveReport(desk, { side: "theirs", slot: 0, state: "locked" })).toMatchObject({ key: { rosterId: 12, playerId: "100" }, score: 31 });
  });
  it("refuses a lock on a zero score, an empty slot, a bad side or an off-season board", () => {
    expect(resolveReport(desk, { side: "mine", slot: 1, state: "locked" }).error).toBe("no_score");
    expect(resolveReport(desk, { side: "mine", slot: 2, state: "locked" }).error).toBe("no_player");
    expect(resolveReport(desk, { side: "both", slot: 0, state: "locked" }).error).toBe("bad_side");
    expect(resolveReport({ ...desk, status: "offseason" }, { side: "mine", slot: 0, state: "locked" }).error).toBe("not_in_season");
    expect(resolveReport({ ...desk, leagueId: null }, { side: "mine", slot: 0, state: "locked" }).error).toBe("no_week");
  });
  it("clears any occupied slot, score or not", () => {
    expect(resolveReport(desk, { side: "mine", slot: 1, state: "clear" })).toMatchObject({ state: "clear", key: { playerId: "2457" } });
  });
});

describe("shareFor (D195)", () => {
  const L = { side: "mine", slot: 0, state: "locked" };
  const R = { ...L, said: true };
  it("shares a lock the viewer says is real, and clears it when he takes it back", () => {
    expect(shareFor(null, R)).toBe("locked");
    expect(shareFor(L, R)).toBe("locked");
    expect(shareFor(R, null)).toBe("clear");
    expect(shareFor(null, { ...L, state: "open" }, true)).toBe("clear");
  });
  it("a what-if writes nothing and erases nothing, whatever it replaces (D260)", () => {
    for (const a of [null, L, { ...L, score: 30 }, { ...L, state: "open" }]) for (const b of [null, L, { ...L, score: 30 }, { ...L, state: "open" }]) expect(shareFor(a, b)).toBeNull();
  });
});

describe("shared reports reach the slot (D195)", () => {
  const games = [{ gameId: "g1", date: "2026-12-05", status: "complete", row: { sp: 1, fp: 18.5 } }];
  const base = { season: "2026", resolved: { week: 7 }, stints: null };
  it("a shared report read by the loader makes the slot a certain lock", () => {
    const shared = rowsToEntries([{ leagueId: "L1", season: "2026", week: 7, rosterId: 6, playerId: "2445", score: 18.5 }]);
    const L = { ...base, knownIndex: indexKnownLocks(shared) };
    const out = slotLockState({ L, sp: 18.5, slotIndex: 0, rosterId: 6, leagueId: "L1", playerId: "2445", weekGames: games });
    expect(out.ls).toMatchObject({ state: "locked", reason: "reported_locked", certain: true, score: 18.5 });
  });
  it("without one the slot is not read as a reported lock", () => {
    const L = { ...base, knownIndex: indexKnownLocks([]) };
    const out = slotLockState({ L, sp: 18.5, slotIndex: 0, rosterId: 6, leagueId: "L1", playerId: "2445", weekGames: games });
    expect(out.ls.reason).not.toBe("reported_locked");
  });
  it("drops rows without a finite score", () => {
    expect(rowsToEntries([{ leagueId: "L1", season: "2026", week: 7, rosterId: 6, playerId: "1", score: null }])).toEqual([]);
  });
});

/**
 * D189: the week-7 timeline from the snapshot job's live copies (2026-11-30 to 2026-12-06), cut
 * down to the moments that decide each slot. Times are the copies' real times (UTC); scores are
 * what each copy showed. Davion Mitchell held 22.5 across his next tip (a lock the copies prove);
 * Devin Vassell, Toumani Camara and OG Anunoby, locked per the Sleeper app, were reset by the feed
 * at their next tip exactly like James Harden, who was not locked; Jabari Smith Jr. left the
 * lineup and came back (a real unlock, D168/D174).
 */
import { describe, expect, it } from "vitest";
import { HOLD_MIN_SHARE, buildStints, heldLock, settledScore } from "./stints.js";
import { slotLockState } from "./slotLock.js";
import { indexKnownLocks } from "./knownLocks.js";

const game = (id, date, tip, status, fp) => ({ gameId: id, date, tip: Date.parse(tip), status, row: fp == null ? null : { sp: fp === "dnp" ? 0 : 1, fp: fp === "dnp" ? 0 : fp } });
const GAMES = {
  mitchell: [game("m1", "2026-12-01", "2026-12-02T00:30:00Z", "complete", 22.5), game("m2", "2026-12-03", "2026-12-04T00:30:00Z", "complete", 28)],
  vassell: [game("v1", "2026-11-30", "2026-12-01T01:00:00Z", "complete", 39), game("v2", "2026-12-02", "2026-12-03T01:00:00Z", "complete", 19.5), game("v3", "2026-12-04", "2026-12-05T02:30:00Z", "complete", 10)],
  camara: [game("c0", "2026-12-01", "2026-12-02T04:00:00Z", "complete", 21), game("c1", "2026-12-03", "2026-12-04T03:00:00Z", "complete", 27), game("c2", "2026-12-05", "2026-12-06T03:00:00Z", "complete", 10)],
  nembhard: [game("n1", "2026-12-01", "2026-12-02T00:00:00Z", "complete", 10), game("n2", "2026-12-02", "2026-12-03T01:00:00Z", "complete", 25)],
  harden: [game("h1", "2026-12-03", "2026-12-04T01:00:00Z", "complete", 22.5), game("h2", "2026-12-06", "2026-12-06T23:00:00Z", "in_game", null)],
  anunoby: [game("a0", "2026-12-01", "2026-12-02T01:00:00Z", "complete", 17), game("a1", "2026-12-02", "2026-12-03T01:00:00Z", "complete", 37.5), game("a2", "2026-12-06", "2026-12-06T23:00:00Z", "in_game", null)],
  jabari: [game("j1", "2026-11-30", "2026-12-01T01:00:00Z", "complete", 26), game("j2", "2026-12-01", "2026-12-02T00:00:00Z", "complete", 14), game("j3", "2026-12-06", "2026-12-06T23:30:00Z", "pre_game", null)],
  // D192: Jokic NOT locked and Bridges locked at 22.0, per the Sleeper app (Sun 6 Dec, 4:42 PM PT)
  jokic: [game("k1", "2026-11-30", "2026-12-01T00:00:00Z", "complete", 38), game("k2", "2026-12-02", "2026-12-03T00:00:00Z", "complete", 36.5), game("k3", "2026-12-06", "2026-12-07T02:00:00Z", "pre_game", null)],
  bridges: [game("b1", "2026-12-01", "2026-12-02T00:00:00Z", "complete", 22), game("b2", "2026-12-02", "2026-12-03T01:00:00Z", "complete", 21), game("b3", "2026-12-06", "2026-12-06T23:00:00Z", "in_game", null)],
};
const tips = new Map(Object.values(GAMES).flat().map((g) => [g.gameId, g.tip]));
const tipOf = (g) => tips.get(g?.gameId) ?? null;

// slot order: roster 7 [mitchell, vassell, camara's slot, nembhard], roster 11 [harden, anunoby], roster 6 [jabari's slot]
const ID = { mitchell: "2301", vassell: "2146", camara: "2613", nembhard: "2461", harden: "1240", anunoby: "1831", jabari: "4547", jokic: "1658", bridges: "1975", other: "9999" };
const state = { mitchell: 0, vassell: 0, camara: null, nembhard: 0, harden: 0, anunoby: 0, jabari: 0, jokic: 0, bridges: 0 };
const steps = [
  ["2026-11-30T16:03:00Z", {}], // the week's first copy
  ["2026-12-01T05:18:00Z", { vassell: 39, jabari: 26, jokic: 38 }],
  ["2026-12-02T03:41:00Z", { mitchell: 22.5, nembhard: 10, anunoby: 17, jabari: 14, bridges: 22 }],
  ["2026-12-02T04:20:00Z", { jabari: null }], // Jabari benched
  ["2026-12-02T09:22:00Z", {}],
  ["2026-12-03T03:09:00Z", { vassell: 17, nembhard: 23, anunoby: 32.5 }], // TOR and MIL live
  ["2026-12-03T03:19:00Z", { vassell: 39, nembhard: 26, anunoby: 37.5 }], // a stray 39
  ["2026-12-03T03:29:00Z", { vassell: 19.5, nembhard: 25, jokic: 36.5, bridges: 21 }], // both moved ~1 h after their games ended
  ["2026-12-03T08:30:00Z", { jokic: 38 }], // strays of the earlier scores
  ["2026-12-03T08:50:00Z", { jokic: 36.5 }],
  ["2026-12-04T04:08:00Z", { camara: 20, harden: 22.5 }], // first copy after Mitchell's WAS tip: still 22.5
  ["2026-12-04T05:29:00Z", { camara: 27 }],
  ["2026-12-04T05:49:00Z", { mitchell: 28, bridges: 22 }], // stray reads of his later game
  ["2026-12-04T05:59:00Z", { mitchell: 22.5, nembhard: 10, bridges: 21 }], // and a stray 10 for Nembhard
  ["2026-12-04T06:09:00Z", { nembhard: 25 }],
  ["2026-12-04T17:00:00Z", { jabari: 26 }], // Jabari back; the feed serves his earlier 26
  ["2026-12-05T02:20:00Z", {}],
  ["2026-12-05T02:33:00Z", { vassell: 0 }], // DAL tip: reset like an open slot
  ["2026-12-05T05:05:00Z", { vassell: 10 }],
  ["2026-12-06T02:54:00Z", {}],
  ["2026-12-06T03:04:00Z", { camara: 0 }], // MEM tip: reset like an open slot
  ["2026-12-06T05:37:00Z", { camara: 10 }],
  ["2026-12-06T22:27:00Z", { vassell: 39 }], // stray
  ["2026-12-06T22:38:00Z", { vassell: 10 }],
  ["2026-12-06T22:58:00Z", {}],
  ["2026-12-06T23:08:00Z", { anunoby: 0, harden: 0, bridges: 0 }], // WAS and ORL tip: all reset
  ["2026-12-06T23:18:00Z", { harden: 1 }],
  ["2026-12-06T23:28:00Z", { harden: 5 }],
  ["2026-12-06T23:38:00Z", { anunoby: 37.5, camara: 27 }], // strays
  ["2026-12-06T23:48:00Z", { anunoby: 0, camara: 10, harden: 7, bridges: 6 }],
];
const snaps = steps.map(([at, change]) => {
  Object.assign(state, change);
  const slot = (k) => (state[k] == null ? [ID.other, 0] : [ID[k], state[k]]);
  const roster = (rid, keys) => {
    const s = keys.map(slot);
    return { roster_id: rid, starters: s.map((x) => x[0]), starters_points: s.map((x) => x[1]) };
  };
  return { fetchedAt: at, payload: [roster(7, ["mitchell", "vassell", "camara", "nembhard"]), roster(11, ["harden", "anunoby"]), roster(6, ["jabari"]), roster(5, ["jokic", "bridges"])] };
});
const stints = buildStints(snaps);
const L = { stints, disputedSlots: [{ rosterId: 7, slot: 0, values: { 22.5: 2, 28: 1 } }], season: "2026", resolved: { week: 7 } };
const ROSTER = { mitchell: 7, vassell: 7, camara: 7, nembhard: 7, harden: 11, anunoby: 11, jabari: 6, jokic: 5, bridges: 5 };
const SLOT = { mitchell: 0, vassell: 1, camara: 2, nembhard: 3, harden: 0, anunoby: 1, jabari: 0, jokic: 0, bridges: 1 };
const read = (k, sp, knownIndex = indexKnownLocks([])) => slotLockState({ L, sp, slotIndex: SLOT[k], rosterId: ROSTER[k], leagueId: "1347007735815766016", playerId: ID[k], weekGames: GAMES[k], tipOf, knownIndex });

describe("week 7: locks the live copies prove (D189)", () => {
  it("records how long each score was served, block by block (D265)", () => {
    const after = stints.served[7][ID.mitchell].filter(([h]) => h * 3_600_000 >= Date.parse("2026-12-04T03:00:00Z"));
    const total = (k) => after.reduce((t, [, m]) => t + (m[k] ?? 0), 0);
    expect(total("22.5")).toBeGreaterThan(20 * total("28"));
    expect(total("28")).toBe(10);
  });

  it("Mitchell held 22.5 across his next tip: a lock, whatever later reads serve", () => {
    expect(heldLock({ stints, rosterId: 7, playerId: ID.mitchell, weekGames: GAMES.mitchell, tipOf })).toMatchObject({ score: 22.5, gameDate: "2026-12-01" });
    for (const sp of [22.5, 28]) expect(read("mitchell", sp)).toMatchObject({ banked: 22.5, ls: { state: "locked", reason: "held_through_next_tip", certain: false } });
  });

  it("the feed reset Vassell, Camara and Anunoby at their next tip just as it reset Harden: the copies cannot prove those locks", () => {
    for (const k of ["vassell", "camara", "anunoby", "harden", "nembhard"]) expect(heldLock({ stints, rosterId: ROSTER[k], playerId: ID[k], weekGames: GAMES[k], tipOf })).toBeNull();
    expect(read("vassell", 10).banked).toBe(10);
    expect(read("camara", 10).banked).toBe(10);
    expect(read("anunoby", 0)).toMatchObject({ banked: 0, ls: { state: "reset" } });
    expect(read("harden", 7).banked).toBe(7);
    // a stray earlier score for a player who was not locked changes nothing
    expect(read("nembhard", 25)).toMatchObject({ banked: 25, ls: { reason: "final_game_score_stands" } });
  });

  it("a reported lock holds through the feed's reset while he stays in the lineup", () => {
    const known = indexKnownLocks([
      { leagueId: "1347007735815766016", season: "2026", week: 7, rosterId: 7, playerId: ID.vassell, score: 39 },
      { leagueId: "1347007735815766016", season: "2026", week: 7, rosterId: 7, playerId: ID.camara, score: 27 },
      { leagueId: "1347007735815766016", season: "2026", week: 7, rosterId: 11, playerId: ID.anunoby, score: 37.5 },
      { leagueId: "1347007735815766016", season: "2026", week: 7, rosterId: 6, playerId: ID.jabari, score: 26 },
    ]);
    expect(read("vassell", 10, known)).toMatchObject({ banked: 39, ls: { state: "locked", reason: "reported_locked" } });
    expect(read("camara", 10, known)).toMatchObject({ banked: 27, ls: { state: "locked", reason: "reported_locked" } });
    expect(read("anunoby", 0, known)).toMatchObject({ banked: 37.5, ls: { state: "locked", reason: "reported_locked" } });
    const r7 = ["mitchell", "vassell", "camara", "nembhard"].map((k) => read(k, { mitchell: 28, vassell: 10, camara: 10, nembhard: 25 }[k], known).banked);
    expect(r7.reduce((a, b) => a + b, 0)).toBe(22.5 + 39 + 27 + 25);
    // Jabari left the lineup after his 26: the report no longer holds
    expect(read("jabari", 26, known).ls.reason).not.toBe("reported_locked");
  });

  it("a real unlock: Jabari left the lineup and came back, so his latest 14 counts and cannot be locked", () => {
    const L2 = { ...L, stints: { ...stints, seen: { 6: { [ID.jabari]: { 26: "2026-12-06T23:48:00Z", 14: "2026-12-04T18:00:00Z" } } } } };
    const r = slotLockState({ L: L2, sp: 26, slotIndex: 0, rosterId: 6, leagueId: "x", playerId: ID.jabari, weekGames: GAMES.jabari, tipOf, knownIndex: indexKnownLocks([]) });
    expect(r).toMatchObject({ banked: 14, ls: { state: "reset", reason: "returned_from_bench" } });
  });
});

describe("week 7: a score that lingers is not a lock (D192)", () => {
  const known = (entries) => indexKnownLocks(entries.map((e) => ({ leagueId: "1347007735815766016", season: "2026", week: 7, ...e })));
  it("Jokic's 38.0 lingered past his next tip but the feed then settled on 36.5: no lock from the copies", () => {
    expect(heldLock({ stints, rosterId: 5, playerId: ID.jokic, weekGames: GAMES.jokic, tipOf })).toBeNull();
    expect(read("jokic", 36.5).ls.state).not.toBe("locked");
  });
  it("locked Bridges left the same trace, so only the report proves his lock", () => {
    expect(heldLock({ stints, rosterId: 5, playerId: ID.bridges, weekGames: GAMES.bridges, tipOf })).toBeNull();
    const idx = known([{ rosterId: 5, playerId: ID.bridges, score: 22 }]);
    expect(read("bridges", 6, idx)).toMatchObject({ banked: 22, ls: { state: "locked", reason: "reported_locked", certain: true } });
  });
  it("a slot reported NOT locked never reads as locked, even when a stray serves the earlier score", () => {
    const idx = known([{ rosterId: 5, playerId: ID.jokic, open: true }]);
    for (const sp of [36.5, 38]) expect(read("jokic", sp, idx).ls.state).not.toBe("locked");
  });
});

describe("a feed that switches between two scores on every read (D265)", () => {
  const T0 = Date.parse("2026-12-24T00:30:00Z"); // the second game's tip
  const games = [game("s1", "2026-12-21", "2026-12-22T00:30:00Z", "complete", 27), game("s2", "2026-12-23", "2026-12-24T00:30:00Z", "complete", 26), game("s3", "2026-12-26", "2026-12-27T00:30:00Z", "pre_game", null)];
  const tip = (g) => g.tip;
  // one copy every 10 minutes from five hours after the tip; `old` of every 10 still show the first game
  const copies = (old, n = 30, late = 26) => buildStints([
    { fetchedAt: "2026-12-21T16:00:00Z", payload: [{ roster_id: 6, starters: ["9"], starters_points: [0] }] },
    ...Array.from({ length: n }, (_, i) => ({ fetchedAt: new Date(T0 + 5 * 3_600_000 + i * 600_000).toISOString(), payload: [{ roster_id: 6, starters: ["9"], starters_points: [(i * 7) % 10 < old ? 27 : late] }] })),
  ]);
  const ask = (stints, sp) => slotLockState({ L: { stints, season: "2026", resolved: { week: 10 } }, sp, slotIndex: 0, rosterId: 6, leagueId: "x", playerId: "9", weekGames: games, tipOf: tip, knownIndex: indexKnownLocks([]) });

  it("reads a lock from a score still served on a large share of reads, though no two in a row agree", () => {
    expect(HOLD_MIN_SHARE).toBeLessThan(0.5);
    for (const sp of [27, 26]) expect(ask(copies(5), sp)).toMatchObject({ banked: 27, ls: { state: "locked", reason: "held_through_next_tip" } });
  });
  it("gives an open slot his latest score whichever read this request drew", () => {
    for (const sp of [27, 26]) {
      const r = ask(copies(1), sp);
      expect(r.banked).toBe(26);
      expect(r.ls.state).not.toBe("locked");
    }
  });
  it("reads the runs in a file written before the change", () => {
    const old = { ...copies(0), served: undefined, held: { 6: { 9: [["2026-12-24T04:00:00Z", "2026-12-24T12:00:00Z", 27], ["2026-12-24T12:10:00Z", "2026-12-24T14:00:00Z", 26]] } } };
    expect(heldLock({ stints: old, rosterId: 6, playerId: "9", weekGames: games, tipOf: tip })).toMatchObject({ score: 27 });
  });
  it("says nothing until an hour of settled time has passed", () => {
    const s = copies(5, 4);
    expect(heldLock({ stints: s, rosterId: 6, playerId: "9", weekGames: games, tipOf: tip })).toBeNull();
    expect(settledScore({ stints: s, rosterId: 6, playerId: "9", weekGames: games, tipOf: tip })).toBeNull();
  });
  it("a player put in the slot after his game keeps the 0 the feed serves, not that game's score", () => {
    expect(settledScore({ stints: copies(0, 30, 0), rosterId: 6, playerId: "9", weekGames: games, tipOf: tip })).toBe(0);
  });
});

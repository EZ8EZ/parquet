import { describe, expect, it } from "vitest";
import { SEASON_LOCKS } from "./seasonLocks.data.js";
import { recordedDate, recordedMatchups, recordedWeek, weeksTotal } from "./seasonLocks.js";
import { officialTotal, seedCopies, standingsByGames } from "./standings.js";
import { filmSlots } from "../reportcard/film.js";

const { leagueId, season, rosterId, weeks } = SEASON_LOCKS;
const byGames = standingsByGames(seedCopies(season, leagueId));
const official = (rid, from, to) => (byGames.has(to) && (from === 1 || byGames.has(from - 1)) ? officialTotal(byGames, rid, from, to) : null);
const base = { leagueId, season, official };

describe("the recorded season (D270)", () => {
  it("has seven locks a week, each on its own player and date, adding up to the week's final", () => {
    for (const [week, w] of Object.entries(weeks)) {
      expect(w.locks, week).toHaveLength(7);
      expect(new Set(w.locks.map((l) => l[0])).size, week).toBe(7);
      expect(w.locks.reduce((t, l) => t + l[2], 0), week).toBe(w.totals[rosterId]);
      for (const [, , , date] of w.locks) {
        const day = (Date.parse(date) - Date.parse("2026-10-19")) / 86400000;
        expect(Math.floor(day / 7) + 1, `${week} ${date}`).toBe(Number(week));
      }
    }
  });

  it("agrees with the official standings", () => {
    expect(byGames.size).toBeGreaterThan(0);
    for (const n of byGames.keys()) {
      const mine = Array.from({ length: n }, (_, i) => weeks[i + 1].totals[rosterId]).reduce((t, x) => t + x, 0);
      expect(official(rosterId, 1, n), `after week ${n}`).toBe(mine);
    }
  });

  it("answers only for its own league, season and roster", () => {
    expect(recordedWeek("other", season, 1)).toBeNull();
    expect(recordedWeek(leagueId, "2025", 1)).toBeNull();
    expect(recordedWeek(leagueId, season, 19)).toBeNull();
    expect(recordedDate(leagueId, season, 8, 6, "2722")).toBe("2026-12-13");
    expect(recordedDate(leagueId, season, 8, 1, "2722")).toBeNull();
  });

  it("gives the opponent's row a total and no lineup", () => {
    const [me, opp] = recordedMatchups(leagueId, season, 1);
    expect(me.starters).toHaveLength(7);
    expect(opp).toMatchObject({ roster_id: 10, points: 176.5, starters: [] });
    expect(opp.matchup_id).toBe(me.matchup_id);
  });
});

describe("weeksTotal", () => {
  const d = { leagueId: "L", season: "2026", rosterId: 1, weeks: { 2: { opponent: 2, totals: { 1: 110, 2: 90 }, locks: [] }, 3: { opponent: 3, totals: { 1: 120, 3: 95 }, locks: [] } } };
  const run = { 3: { 1: 330, 2: 300 } };
  const off = (rid, from, to) => (from === 1 && run[to] ? (run[to][rid] ?? null) : null);
  const t = (rid, from, to) => weeksTotal({ leagueId: "L", season: "2026", rosterId: rid, from, to, last: 3, official: off }, d);
  it("uses a recorded final for its week, and works out the week left over", () => {
    expect([t(1, 1, 1), t(1, 2, 2), t(1, 3, 3)]).toEqual([100, 110, 120]);
  });
  it("leaves a week alone when it cannot be told apart", () => {
    expect(t(2, 2, 2)).toBe(90);
    expect(t(2, 1, 1)).toBeNull();
    expect(t(2, 1, 3)).toBe(300);
    expect(t(4, 1, 1)).toBeNull();
  });
  it("prefers the standings", () => {
    expect(weeksTotal({ leagueId: "L", season: "2026", rosterId: 1, from: 2, to: 2, official: () => 111 }, d)).toBe(111);
  });
  it("splits my real weeks 1 to 6", () => {
    expect([1, 2, 3, 4, 5, 6].map((w) => weeksTotal({ ...base, rosterId, from: w, to: w, last: 9 }))).toEqual([200.5, 208.5, 215, 218.5, 212.5, 165.5]);
  });
});

describe("the same score twice in a week", () => {
  const review = { slots: [{ playerId: "p", label: "SG", bankedKnown: true, you: 23, model: 23, games: [{ date: "2026-12-08", fp: 23 }, { date: "2026-12-11", fp: 18 }, { date: "2026-12-13", fp: 23 }], split: null }] };
  it("takes the date on record, else the first", () => {
    const args = { review, facts: new Map([["p", { proved: 23, possible: [23] }]]), logs: new Map([["p", []]]), season: "2026", week: 8, lockedScore: () => 23 };
    const dated = filmSlots({ ...args, lockedDate: () => "2026-12-13" });
    const plain = filmSlots(args);
    expect(dated[0].you?.game).toBe(2);
    expect(dated[0].reported).toBe(false);
    expect(plain[0].you?.game).toBe(0);
  });
});

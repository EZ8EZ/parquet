import { describe, expect, it } from "vitest";
import { bestLineup, scheduleShift, scheduleWeeks, slopeThroughOrigin, slotBank } from "./schedule.js";
import { SCHEDULE_FIT } from "./scheduleFit.data.js";

// r[k]: the score worth keeping with k games to go (r[0] unused), as lib/lockin/model.js returns
const R = [NaN, 20, 26, 29, 31, 32, 33];

describe("the schedule in the weekly lines (D179)", () => {
  it("banks more from more games, nothing from none, and caps at the engine's six", () => {
    expect(slotBank(R, 1, 0)).toBe(0);
    expect(slotBank(R, 1, 1)).toBe(20);
    expect(slotBank(R, 1, 3)).toBe(29);
    expect(slotBank(R, 1, 9)).toBe(slotBank(R, 1, 6));
    // a 50% play chance: one game banks half of r1; two games walk back from the last
    expect(slotBank(R, 0.5, 1)).toBe(10);
    expect(slotBank(R, 0.5, 2)).toBe(0.5 * 26 + 0.5 * 10);
    for (let k = 1; k < 6; k++) expect(slotBank(R, 0.8, k + 1)).toBeGreaterThan(slotBank(R, 0.8, k));
  });

  it("starts each slot with an eligible player and counts the games of those it starts", () => {
    const labels = ["PG", "C", "UTIL"];
    const rows = [
      { pos: ["PG"], value: 30, games: 3 },
      { pos: ["C"], value: 25, games: 2 },
      { pos: ["C"], value: 20, games: 4 },
      { pos: ["SF"], value: 5, games: 1 },
      { pos: ["PG"], value: 0, games: 0 }, // no game: banks nothing, counts no game
    ];
    expect(bestLineup(labels, rows)).toEqual({ total: 75, games: 9, filled: 3 });
    // a PG slot nobody can fill stays empty
    expect(bestLineup(["PG"], [{ pos: ["C"], value: 10, games: 2 }])).toEqual({ total: 0, games: 0, filled: 0 });
    expect(bestLineup([], rows)).toEqual({ total: 0, games: 0, filled: 0 });
  });

  it("projects each week from the games and shifts it against the roster's own average week", () => {
    const labels = ["UTIL"];
    const players = [{ pos: ["PG"], r: R, q: 1, games: [1, 3, 4] }];
    const sw = scheduleWeeks(labels, players, 3);
    expect(sw.weeks.map((w) => w.total)).toEqual([20, 29, 31]);
    expect(sw.weeks.map((w) => w.games)).toEqual([1, 3, 4]);
    expect(sw.avg).toBeCloseTo(80 / 3, 9);
    // a light week pulls the level down, a heavy one lifts it, and over the weeks the shifts cancel
    const shifts = sw.weeks.map((w) => scheduleShift(w.total, sw.avg, 0.78));
    expect(shifts[0]).toBeLessThan(0);
    expect(shifts[2]).toBeGreaterThan(0);
    expect(shifts.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 9);
  });

  it("fits y on x through the origin with a 95% interval", () => {
    const f = slopeThroughOrigin([1, 2, 3, 4], [2, 4, 6, 8]);
    expect(f.b).toBe(2);
    expect(f.se).toBe(0);
    expect(f.n).toBe(4);
    const noisy = slopeThroughOrigin([1, -1, 2, -2], [1.5, -0.5, 2, -2.5]);
    expect(noisy.ci[0]).toBeLessThan(noisy.b);
    expect(noisy.ci[1]).toBeGreaterThan(noisy.b);
    expect(Number.isNaN(slopeThroughOrigin([0, 0], [1, 2]).b)).toBe(true);
  });

  it("ships the study's fit with its n and its out-of-sample check", () => {
    expect(SCHEDULE_FIT.n).toBeGreaterThan(1000);
    expect(SCHEDULE_FIT.ci[0]).toBeLessThan(SCHEDULE_FIT.b);
    expect(SCHEDULE_FIT.ci[1]).toBeGreaterThan(SCHEDULE_FIT.b);
    expect(SCHEDULE_FIT.ci[0]).toBeGreaterThan(0); // the effect is there; its size is uncertain
    expect(SCHEDULE_FIT.rmseFit).toBeLessThan(SCHEDULE_FIT.rmseNone);
    expect(Object.keys(SCHEDULE_FIT.bySeason)).toEqual(SCHEDULE_FIT.seasons);
  });
});

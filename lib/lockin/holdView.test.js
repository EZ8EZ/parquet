import { describe, expect, it } from "vitest";
import { holdFigure, oddsText, pairNotes } from "./holdView.js";

const game = (date, day, opponent, extra = {}) => ({ date, day, opponent, away: true, status: "pre_game", played: null, fp: null, ...extra });
const ENDS = [0, 9, 11, 12, 14, 16, 17, 18, 20, 21, 22, 23, 26, 30, 31, 32, 33, 35, 36, 40];
const card = (over = {}, st = {}) => ({
  playerId: "naz",
  name: "Naz Reid",
  weekGames: [game("2026-12-21", "Mon", "PHI", { status: "complete", played: true, fp: 29.5, away: false }), game("2026-12-23", "Wed", "ORL"), game("2026-12-26", "Sat", "ATL"), game("2026-12-27", "Sun", "MIA")],
  lockLines: [{ date: "2026-12-23", line: 24.2, after: 2 }, { date: "2026-12-26", line: 19.5, after: 1 }, { date: "2026-12-27", line: null, after: 0 }],
  availability: { perGame: [{ date: "2026-12-23", pPlay: 0.97 }, { date: "2026-12-26", pPlay: 0.93 }, { date: "2026-12-27", pPlay: 0.91 }], pAll: 0.82, n: 40 },
  stopping: { x: 29.5, k: 3, expectedIfHeld: 26.3, heldEnds: { ends: ENDS, higherBy: 4.9, lowerBy: 7.9 }, ...st },
  ...over,
});

describe("the hold figure (D262)", () => {
  it("draws every ending once, on its own side of the line, and counts the unplayed apart", () => {
    const g = holdFigure(card());
    expect(g.ends).toMatchObject({ above: 7, below: 12, none: 1, of: 20 });
    expect(g.ends.dots).toHaveLength(19);
    for (const d of g.ends.dots) {
      if (d.up) expect(d.cy + g.r).toBeLessThanOrEqual(g.x.y + 0.6);
      else expect(d.cy - g.r).toBeGreaterThanOrEqual(g.x.y - 0.6);
      expect(d.cx + g.r).toBeLessThanOrEqual(g.W);
      expect(d.cx - g.r).toBeGreaterThanOrEqual(g.cols.at(-1).x1);
    }
  });
  it("counts an ending equal to the score as even, neither above nor below", () => {
    const g = holdFigure(card({}, { heldEnds: { ends: [...ENDS.slice(0, 18), 29.5, 29.5].sort((a, b) => a - b), higherBy: 3, lowerBy: 8 } }));
    expect(g.ends).toMatchObject({ even: 2, none: 1 });
    const ties = g.ends.dots.filter((d) => d.cy === g.x.y);
    expect(ties).toHaveLength(2);
    for (const t of ties) for (const d of g.ends.dots) if (d !== t) expect(Math.hypot(d.cx - t.cx, d.cy - t.cy)).toBeGreaterThanOrEqual(2 * g.r - 0.5);
    expect(g.ends.above + g.ends.even + g.ends.below).toBe(g.ends.dots.length);
  });
  it("names each game's lock score and chance to play; the last one stands", () => {
    const g = holdFigure(card());
    expect(g.cols.map((c) => c.line)).toEqual([24.2, 19.5, null]);
    expect(g.cols[0].say).toBe("plays 97% · lock at 24.2 or more");
    expect(g.cols[2].mark).toBe("any");
    expect(g.alt).toContain("7 of 20 equally likely endings beat 29.5");
  });
  it("stops his games where a teammate takes the slot, and drops his lock scores", () => {
    const hc = { playerId: "ware", name: "Kel'el Ware", from: "2026-12-26", after: "naz" };
    const g = holdFigure(card({}, { expectedIfHeldBasis: "slot_continuation", heldContinuation: hc }));
    expect(g.cols.map((c) => c.day)).toEqual(["Wed", "Sat"]);
    expect(g.cols[1]).toMatchObject({ where: "Ware", handover: { playerId: "ware" } });
    expect(g.hasLines).toBe(false);
    const straight = holdFigure(card({}, { expectedIfHeldBasis: "slot_continuation", heldContinuation: { ...hc, after: null } }));
    expect(straight.cols).toHaveLength(1);
    expect(pairNotes(card({}, { expectedIfHeldBasis: "slot_continuation", heldContinuation: hc })).held).toBe("then Kel'el Ware");
  });
  it("stays inside its box at the edges: every ending the same, a score above them all, one game left", () => {
    for (const [ends, x] of [[Array(20).fill(12), 60], [Array(20).fill(44), 3], [Array(20).fill(0), 18]]) {
      const c = card({}, { x, k: 1, heldEnds: { ends, higherBy: 1, lowerBy: 1 } });
      c.weekGames = c.weekGames.slice(0, 2);
      const g = holdFigure(c);
      for (const d of g.ends.dots) {
        expect(d.cx + g.r).toBeLessThanOrEqual(g.W);
        expect(d.cy).toBeGreaterThanOrEqual(g.plot.y0);
        expect(d.cy).toBeLessThanOrEqual(g.plot.y1);
      }
    }
    expect(holdFigure({ stopping: null })).toBeNull();
    expect(holdFigure(card({}, { heldEnds: null }))).toBeNull();
  });
  it("says the odds in rough words that match the dots", () => {
    expect(oddsText(ENDS, 29.5, { higherBy: 4.9, lowerBy: 7.9 })).toBe("About 1 in 3 endings beat 29.5, by about 5. The rest fall short by about 8.");
    expect(oddsText(Array(20).fill(5), 29.5, { higherBy: 0, lowerBy: 24.5 })).toMatch(/^Almost no endings beat 29\.5\. They fall short by about 2[45]\.$/);
    expect(oddsText(Array(20).fill(40), 29.5, { higherBy: 10.5, lowerBy: 0 })).toMatch(/^Almost all endings beat 29\.5, by about 1[01]\.$/);
    expect(oddsText([...Array(10).fill(5), ...Array(10).fill(30)], 29.5, { higherBy: 0.5, lowerBy: 24 })).toBe("About half the endings beat 29.5, by under a point. The rest fall short by about 24.");
  });
  it("says which game the score came from", () => {
    expect(pairNotes(card())).toEqual({ now: "Mon vs PHI", held: "3 games left" });
  });
});

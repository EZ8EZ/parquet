import { describe, expect, it } from "vitest";
import { lineView, miniLine, outOf20, pairNotes, rowFacts } from "./holdView.js";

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

describe("the line (D278)", () => {
  const meetings = (...fps) => fps.map((fp, i) => ({ date: `2026-01-0${i + 1}`, fp, minutes: 30 }));
  const facing = [{ date: "2026-12-23", day: "Wed", away: true, opponent: "ORL", meetings: meetings(18, 31, 40) }];
  it("draws every ending once, at its own score, and counts the unplayed apart", () => {
    const g = lineView(card());
    expect(g.ends).toMatchObject({ none: 1, of: 20 });
    expect(g.ends.marks.map((m) => m.v)).toEqual(ENDS.slice(1));
    const slope = (g.W - 2 * g.pad) / (g.hi - g.lo);
    for (const m of g.ends.marks) expect(m.cx).toBeCloseTo(g.pad + (m.v - g.lo) * slope, 0);
    expect(g.alt).toContain("7 of 20 equally likely endings beat 29.5, and 1 is no score");
  });
  it("gives each game its lock score and his past games there, on the same axis", () => {
    const g = lineView(card({ opponentsAhead: facing }));
    expect(g.nights.map((n) => n.gateText)).toEqual(["24.2", "19.5", null]);
    expect(g.nights[2]).toMatchObject({ last: true, say: "last game, score stands", past: null });
    expect(g.nights[0].past.marks.map((m) => m.v)).toEqual([18, 31, 40]);
    expect(g.nights[0].past.marks[1].cx).toBe(g.ends.marks.find((m) => m.v === 31).cx);
    expect(g.alt).toContain("beat it in 2 of 3 past games");
  });
  it("stops his games where a teammate takes the slot, and drops his lock scores", () => {
    const hc = { playerId: "ware", name: "Kel'el Ware", from: "2026-12-26", after: "naz" };
    const g = lineView(card({}, { expectedIfHeldBasis: "slot_continuation", heldContinuation: hc }));
    expect(g.nights.map((c) => c.title)).toEqual(["Wed at ORL"]);
    expect(g.nights[0].gate).toBeNull();
    expect(g.then).toMatchObject({ playerId: "ware", text: "From Sat, Kel'el Ware" });
    const straight = lineView(card({}, { expectedIfHeldBasis: "slot_continuation", heldContinuation: { ...hc, after: null } }));
    expect(straight.nights).toHaveLength(0);
    expect(pairNotes(card({}, { expectedIfHeldBasis: "slot_continuation", heldContinuation: hc })).held).toBe("then Kel'el Ware");
  });
  it("stays inside its box at the edges: every ending the same, a score above them all, no ending at all", () => {
    for (const [ends, x] of [[Array(20).fill(12), 60], [Array(20).fill(44), 3], [Array(20).fill(0), 18]]) {
      const c = card({}, { x, k: 1, heldEnds: { ends, higherBy: 1, lowerBy: 1 } });
      for (const g of [lineView(c), miniLine(c)].filter(Boolean)) {
        const lane = g.ends ?? g;
        for (const m of lane.marks) {
          expect(m.cx - lane.r).toBeGreaterThanOrEqual(0);
          expect(m.cx + lane.r).toBeLessThanOrEqual(g.W);
          expect(m.cy - lane.r).toBeGreaterThanOrEqual(0);
          expect(m.cy + lane.r).toBeLessThanOrEqual(lane.h);
        }
      }
    }
    expect(lineView({ stopping: null })).toBeNull();
    expect(lineView(card({}, { heldEnds: null }))).toBeNull();
    expect(miniLine(card({}, { heldEnds: null }))).toBeNull();
  });
  it("says the odds out of the same 20, roughly", () => {
    expect(rowFacts(card()).odds).toBe("About 7 in 20 beat it");
    expect([0, 1, 19, 20].map(outOf20)).toEqual(["Almost none", "About 1 in 20", "About 19 in 20", "Almost all"]);
  });
  it("says which game the score came from", () => {
    expect(pairNotes(card())).toEqual({ now: "Mon vs PHI", held: "3 games left" });
  });
});

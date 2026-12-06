import { describe, expect, it } from "vitest";
import { boardProblem, MARKET_IDS, pickBoard, validBoard } from "./board.js";
import { ODDS_BOARD } from "./board.data.js";

const clone = (b) => JSON.parse(JSON.stringify(b));

describe("the kept odds board (D164)", () => {
  it("accepts the bundled board", () => {
    expect(boardProblem(ODDS_BOARD)).toBeNull();
    expect(ODDS_BOARD.markets.map((m) => m.id)).toEqual(MARKET_IDS);
  });

  it("rejects malformed boards, naming the problem", () => {
    expect(boardProblem(null)).toBe("not an object");
    expect(boardProblem({ ...clone(ODDS_BOARD), asOf: "Dec 7" })).toBe("asOf");
    const missing = clone(ODDS_BOARD);
    missing.markets.pop();
    expect(boardProblem(missing)).toBe("markets");
    const badOdds = clone(ODDS_BOARD);
    badOdds.markets[0].rows[0].odds = "4.5";
    expect(boardProblem(badOdds)).toBe("champion: row odds");
    const noNo = clone(ODDS_BOARD);
    delete noNo.markets.find((m) => m.id === "playoffs").rows[0].no;
    expect(boardProblem(noNo)).toBe("playoffs: row no");
    const lopsided = clone(ODDS_BOARD);
    lopsided.markets[0].rows[0].fair += 0.1;
    expect(boardProblem(lopsided)).toMatch(/^champion: chances add to/);
  });

  it("shows the kept board when it is valid and at least as new, else the bundled one", () => {
    const newer = { ...clone(ODDS_BOARD), asOf: "2099-01-01", afterWeek: 7 };
    expect(pickBoard(newer)).toBe(newer);
    const same = clone(ODDS_BOARD);
    expect(pickBoard(same)).toBe(same);
    expect(pickBoard({ ...clone(ODDS_BOARD), asOf: "2000-01-01" })).toBe(ODDS_BOARD);
    expect(pickBoard({ ...newer, sims: 5 })).toBe(ODDS_BOARD);
    expect(pickBoard(null)).toBe(ODDS_BOARD);
    expect(validBoard(newer)).toBe(true);
  });

  it("orders two boards of the same day by when each was built (D179)", () => {
    const day = clone(ODDS_BOARD);
    const bundled = { ...day, builtAt: "2026-12-06T18:00:00.000Z" };
    // the morning's kept copy, from before boards carried builtAt, does not hide a later build
    const { builtAt: _b, ...morning } = clone(bundled);
    expect(pickBoard(morning, bundled)).toBe(bundled);
    const later = { ...clone(bundled), builtAt: "2026-12-06T21:00:00.000Z" };
    expect(pickBoard(later, bundled)).toBe(later);
    const earlier = { ...clone(bundled), builtAt: "2026-12-06T09:00:00.000Z" };
    expect(pickBoard(earlier, bundled)).toBe(bundled);
    // neither has one: the kept board, as before
    const { builtAt: _c, ...plain } = clone(bundled);
    expect(pickBoard(clone(plain), plain)).not.toBe(plain);
    expect(boardProblem({ ...clone(ODDS_BOARD), builtAt: "today" })).toBe("builtAt");
  });

  it("prefers a newer season over a later date in an older one", () => {
    const next = { ...clone(ODDS_BOARD), season: String(Number(ODDS_BOARD.season) + 1), asOf: "2000-01-01" };
    expect(pickBoard(next)).toBe(next);
  });
});

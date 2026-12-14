import { describe, expect, it } from "vitest";
import { asOfText, fieldShares, marketImageLayout, marketText, offTheBoard, payout, seasonSpan, shownRows } from "./share.js";
import { ODDS_BOARD } from "./board.data.js";
import { fairOdds, fmtOdds } from "./price.js";

const board = { league: "NSL Fantasy Hoops", asOf: "2026-11-30", afterWeek: 6 };
const market = {
  id: "champion",
  title: "2026-27 Champion",
  subtitle: "Who wins the league this season",
  rows: [
    { rosterId: 7, team: "The Terror Twins", odds: "+300", implied: 0.25, fair: 0.2 },
    { rosterId: 9, team: "zachgoldy", odds: "+50000", implied: 0.002, fair: 0 },
  ],
};

describe("odds board share formats (D145)", () => {
  it("lists the lines a book would post, and names the teams off the board (D162)", () => {
    const rows = [
      { rosterId: 1, team: "Lock", odds: "-10000", fair: 0.995, offered: false },
      { rosterId: 2, team: "Live", odds: "+100", fair: 0.5, offered: true },
      { rosterId: 3, team: "Gone", odds: "+50000", fair: 0.001, offered: false },
    ];
    expect(shownRows({ rows }).map((r) => r.team)).toEqual(["Live"]);
    expect(offTheBoard({ rows })).toEqual({ locks: ["Lock"], out: ["Gone"] });
    expect(marketImageLayout(board, { ...market, rows }).rows).toHaveLength(1);
    expect(ODDS_BOARD.markets.map((m) => m.id)).toEqual(["champion", "top-seed", "playoffs", "last-to-win", "first-to-two", "first-pick"]);
    expect(ODDS_BOARD.markets.every((m) => m.show == null)).toBe(true);
  });
  it("shows both sides of a two-way market (to make the playoffs)", () => {
    const two = { ...market, twoWay: true, rows: [{ rosterId: 7, team: "The Terror Twins", odds: "-2000", no: "+2000", fair: 0.95, offered: true }] };
    expect(marketText(board, two).split("\n").slice(3)).toEqual(["                     Yes      No", "The Terror Twins   -2000   +2000"]);
    expect(marketImageLayout(board, two)).toMatchObject({ columns: ["Yes", "No"], rows: [{ team: "The Terror Twins", odds: "-2000", no: "+2000" }] });
    // shares carry American odds only, never a percentage
    expect(marketText(board, two)).not.toMatch(/%/);
    expect(JSON.stringify(marketImageLayout(board, two))).not.toMatch(/%|fair|implied/);
  });
  it("says when the lines were set", () => {
    expect(asOfText(board)).toBe("Lines as of Nov 30, after week 6");
  });
  it("shares a market as aligned text: heading, date, every team, nothing else", () => {
    const t = marketText(board, market).split("\n");
    expect(t).toEqual(["NSL Fantasy Hoops · 2026-27 Champion", "Lines as of Nov 30, after week 6", "", "The Terror Twins    +300", "zachgoldy         +50000"]);
  });
  it("lays out a clean image: kicker, title, team, colour and odds only", () => {
    const l = marketImageLayout(board, market);
    expect(l).toEqual({
      kicker: "NSL Fantasy Hoops · After week 6",
      heading: "2026-27 Champion",
      // D219: each team in its colour, a lane against the favourite and a slice of the field, all from the price
      rows: [
        { team: "The Terror Twins", odds: "+300", color: "#B14AED", lane: 1, slice: 0.992 },
        { team: "zachgoldy", odds: "+50000", color: "#9AD62A", lane: 0.008, slice: 0.008 },
      ],
    });
  });
  it("ships a board whose prices make sense: every team priced fair, favourites shortest", () => {
    for (const mk of ODDS_BOARD.markets) {
      expect(mk.rows.length).toBeGreaterThan(1);
      expect(mk.overround).toBeUndefined();
      // D148: each price is its chance rounded to the nearest step, no margin
      for (const r of mk.rows) expect(r.odds).toBe(fmtOdds(fairOdds(r.fair)));
      // one winner per market, except the playoffs: eight teams make it
      const fair = mk.rows.reduce((s, r) => s + r.fair, 0);
      const winners = mk.id === "playoffs" ? 8 : 1;
      expect(fair).toBeGreaterThan(winners - 0.02);
      expect(fair).toBeLessThan(winners + 0.02);
      const num = (o) => Number(o.replace("+", ""));
      for (let i = 1; i < mk.rows.length; i++) expect(num(mk.rows[i].odds)).toBeGreaterThanOrEqual(num(mk.rows[i - 1].odds));
    }
    // D162: both long markets count past titles; past champions are out of last to win and shortest to two
    const last = ODDS_BOARD.markets.find((m) => m.id === "last-to-win");
    const two = ODDS_BOARD.markets.find((m) => m.id === "first-to-two");
    const champs = new Set(ODDS_BOARD.pastChampions.map((c) => c.team));
    for (const r of last.rows) expect(champs.has(r.team)).toBe(false);
    expect(two.rows).toHaveLength(14);
    expect(two.rows.slice(0, 4).filter((r) => champs.has(r.team)).length).toBeGreaterThanOrEqual(3);
    // every offered line is inside the book's range, every other one outside it
    const ok = (p) => p >= 100 / 10100 && p <= 900 / 1000;
    for (const mk of ODDS_BOARD.markets) for (const r of mk.rows) expect(r.offered).toBe(ok(r.fair) && (!mk.twoWay || ok(1 - r.fair)));
  });
});

describe("the board's toys (D219)", () => {
  it("pays a ticket the way a book does, stake included", () => {
    expect(payout("+400", 10)).toBe(50);
    expect(payout("+100", 20)).toBe(40);
    expect(payout("-150", 15)).toBeCloseTo(25);
    expect(payout("EVEN", 10)).toBeNull();
    expect(payout(undefined, 10)).toBeNull();
  });
  it("splits the field into slices that fill one bar, from the posted prices only", () => {
    const f = fieldShares(market);
    expect(f.map((x) => x.rosterId)).toEqual([7, 9]);
    expect(f.reduce((s, x) => s + x.share, 0)).toBeCloseTo(1);
    expect(f[0].share).toBeGreaterThan(f[1].share);
    // lines off the board are not in the field
    expect(fieldShares({ rows: [...market.rows, { rosterId: 3, team: "x", odds: "+50000", implied: 0.5, offered: false }] })).toHaveLength(2);
  });
});

describe("market titles (D163)", () => {
  it("names a season the way the NBA does: 2026 is 2026-27", () => {
    expect(seasonSpan("2026")).toBe("2026-27");
    expect(seasonSpan("2099")).toBe("2099-00");
    expect(seasonSpan("")).toBe("");
  });
  it("titles every market in headline case, champion with its season", () => {
    expect(ODDS_BOARD.markets.map((m) => m.title)).toEqual([
      `${seasonSpan(ODDS_BOARD.season)} Champion`,
      "No. 1 Seed",
      "To Make the Playoffs",
      "Last to Win a Title",
      "First to Two Titles",
      "No. 1 Pick",
    ]);
  });
});

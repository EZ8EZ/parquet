import { describe, expect, it } from "vitest";
import { asOfText, marketImageLayout, marketText, shownRows } from "./share.js";
import { ODDS_BOARD } from "./board.data.js";
import { fairOdds, fmtOdds } from "./price.js";

const board = { league: "NSL Fantasy Hoops", asOf: "2026-11-30", afterWeek: 6 };
const market = {
  id: "champion",
  title: "2026 champion",
  subtitle: "Who wins the league this season",
  rows: [
    { rosterId: 7, team: "The Terror Twins", odds: "+300", implied: 0.25, fair: 0.2 },
    { rosterId: 9, team: "zachgoldy", odds: "+50000", implied: 0.002, fair: 0 },
  ],
};

describe("odds board share formats (D145)", () => {
  it("lists the top 10 where a market says so, every team otherwise (D149)", () => {
    const rows = Array.from({ length: 14 }, (_, i) => ({ rosterId: i, team: `T${i}`, odds: "+100", fair: 0.1 }));
    expect(shownRows({ rows, show: 10 })).toHaveLength(10);
    expect(shownRows({ rows })).toHaveLength(14);
    expect(marketText(board, { ...market, rows, show: 10 }).split("\n")).toHaveLength(13);
    expect(marketImageLayout(board, { ...market, rows, show: 10 }).rows).toHaveLength(10);
    expect(ODDS_BOARD.markets.map((m) => [m.id, m.show ?? null])).toEqual([["champion", 10], ["top-seed", 10], ["playoffs", null], ["last-to-win", null], ["first-to-two", null]]);
  });
  it("says when the lines were set", () => {
    expect(asOfText(board)).toBe("Lines as of Nov 30, after week 6");
  });
  it("shares a market as aligned text: heading, date, every team, nothing else", () => {
    const t = marketText(board, market).split("\n");
    expect(t).toEqual(["NSL Fantasy Hoops · 2026 champion", "Lines as of Nov 30, after week 6", "", "The Terror Twins    +300", "zachgoldy         +50000"]);
  });
  it("lays out a clean image: kicker, title, team and odds only", () => {
    const l = marketImageLayout(board, market);
    expect(l).toEqual({
      kicker: "NSL Fantasy Hoops · After week 6",
      heading: "2026 champion",
      rows: [
        { team: "The Terror Twins", odds: "+300" },
        { team: "zachgoldy", odds: "+50000" },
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
    // D161: last to win and first to two price all 14 teams; past champions are shortest to two
    const last = ODDS_BOARD.markets.find((m) => m.id === "last-to-win");
    const two = ODDS_BOARD.markets.find((m) => m.id === "first-to-two");
    expect(last.rows).toHaveLength(14);
    expect(two.rows).toHaveLength(14);
    const champs = new Set(ODDS_BOARD.pastChampions.map((c) => c.team));
    expect(new Set(two.rows.slice(0, 4).map((r) => r.team)).size).toBe(4);
    expect(two.rows.slice(0, 4).filter((r) => champs.has(r.team)).length).toBeGreaterThanOrEqual(3);
  });
});

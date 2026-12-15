import { describe, expect, it } from "vitest";
import {
  consensusBoardView,
  consensusLine,
  isSplit,
  sidesOnConsensus,
  spreadSentence,
  spreadTokens,
} from "./consensusView.js";

describe("tokens and sentences", () => {
  it("orders tokens HB, DD, FP, SL, Ours and skips missing sources", () => {
    expect(spreadTokens({ ours: 15, hb: 9, sl: 11 }).map((t) => `${t.short} ${t.rank}`)).toEqual(["HB 9", "SL 11", "Ours 15"]);
  });
  it("speaks the whole spread, and says unknown rather than guessing", () => {
    expect(spreadSentence({ rank: 12, ranks: { hb: 9, ours: 15 } })).toBe(
      "Consensus rank 12. Hashtag Basketball 9, Our value score 15.",
    );
    expect(spreadSentence({ rank: null, ranks: { ours: 400 } })).toMatch(/^No consensus rank: too few sources/);
    expect(spreadSentence(null)).toBe("Consensus rank unknown.");
  });
});

describe("isSplit", () => {
  it("ignores small arguments at the top and flags real ones", () => {
    expect(isSplit({ hb: 2, dd: 4 })).toBe(false); // the case a pure ratio got wrong
    expect(isSplit({ hb: 5, dd: 20 })).toBe(true);
    expect(isSplit({ hb: 50, dd: 109 })).toBe(false);
    expect(isSplit({ hb: 50, dd: 110 })).toBe(true);
    expect(isSplit({ hb: 3 })).toBe(false);
  });
});

describe("sidesOnConsensus and consensusLine", () => {
  const players = { a: { rank: 1, value: 900 }, b: { rank: 30, value: 300 }, c: { rank: null, value: null } };
  it("sums each side and counts what it cannot price", () => {
    const s = sidesOnConsensus([{ id: "a" }], [{ id: "b" }, { id: "c" }, { id: "zz" }], players, { getPicks: 1 });
    expect(s.give).toEqual({ total: 900, ranked: 1, unranked: 0, picks: 0 });
    expect(s.get).toEqual({ total: 300, ranked: 1, unranked: 2, picks: 1 });
    expect(s.getShare).toBeCloseTo(0.25, 6);
    const line = consensusLine(s);
    expect(line.pct).toBe(25);
    expect(line.text).toBe("You send 900, you get 300: 25% of the package comes your way.");
    expect(line.leftOut).toBe("Left out: 1 pick and 2 unranked players.");
  });
  it("has nothing to say about a package of picks and unknowns", () => {
    expect(consensusLine(sidesOnConsensus([{ id: "c" }], [], players, { givePicks: 2 }))).toBeNull();
    expect(consensusLine(null)).toBeNull();
  });
  it("never words a verdict", () => {
    const line = consensusLine(sidesOnConsensus([{ id: "a" }], [{ id: "b" }], players));
    expect(line.text).not.toMatch(/\b(win|lose|winner|loser|should|good|bad|fair|steal|overpay)\b/i);
  });
});

describe("consensusBoardView", () => {
  const row = (playerId, rank, extra) => ({ playerId, rank, thin: rank == null, ranks: { hb: rank ?? 400, ours: rank ?? 400 }, marketRank: rank, oursRank: rank, gap: 0, ...extra });
  const c = {
    rows: [
      row("1", 1),
      row("2", 2, { gap: -0.9, marketRank: 60, oursRank: 24 }), // we rank him higher
      row("3", 3, { gap: 0.8, marketRank: 12, oursRank: 28 }), // the market ranks him higher
      row("4", 4, { gap: 0.2, marketRank: 4, oursRank: 5 }), // too small a gap
      row("5", 5, { gap: 1.2, marketRank: 240, oursRank: 800 }), // outside the market's top 200, unrostered
      row("6", 6, { gap: 1.1, marketRank: 240, oursRank: 700 }), // same, but rostered here
      row("7", null),
    ],
    sources: [
      { id: "hb", status: "ok", rows: 10, matched: 9, weight: 3 },
      { id: "dd", status: "failed", rows: 0, matched: 0, weight: null },
      { id: "ours", status: "ok", rows: 7, matched: 7, weight: 1 },
    ],
  };
  const players = new Map([["2", { fullName: "Two Player", team: "BOS", position: "C" }]]);
  const owners = new Map([
    ["2", { rosterId: 4, name: "Team Four" }],
    ["6", { rosterId: 9, name: "Team Nine" }],
  ]);
  const v = consensusBoardView(c, { players, owners, me: 4, limit: 3 });
  it("splits the gaps by side, keeps only relevant and wide ones", () => {
    expect(v.oursHigher.map((r) => r.playerId)).toEqual(["2"]);
    expect(v.marketHigher.map((r) => r.playerId)).toEqual(["6", "3"]);
    expect(v.oursHigher[0]).toMatchObject({ name: "Two Player", owner: "Team Four", mine: true, marketRank: 60, oursRank: 24 });
  });
  it("boards ranked players only, up to the limit", () => {
    expect(v.board.map((r) => r.rank)).toEqual([1, 2, 3]);
    expect(v.boardTotal).toBe(6);
    expect(v.board[0].name).toBe("Unknown player");
  });
  it("reports sources and weight shares", () => {
    expect(v.stats).toMatchObject({ sourcesOk: 2, sourcesAll: 3, ranked: 6, matched: 9, printed: 10, matchPct: 90 });
    expect(v.sources.map((s) => s.share)).toEqual([75, null, 25]);
  });
});

import { describe, expect, it } from "vitest";
import { duelRows, duelSide, surname } from "./duel.js";

const t = (o) => ({ index: 0, label: "PG", side: "mine", playerId: "1", name: "Jalen Suggs", key: "unknown", value: 27, gamesLeft: 1, ...o });

describe("the matchup, slot against slot", () => {
  it("prints the surname, without a suffix", () => {
    expect(surname("Shai Gilgeous-Alexander")).toBe("Gilgeous-Alexander");
    expect(surname("Jaime Jaquez Jr.")).toBe("Jaquez");
    expect(surname("Jimmy Butler III")).toBe("Butler");
    expect(surname("Karl-Anthony Towns")).toBe("Towns");
    expect(surname("Nene")).toBe("Nene");
    expect(surname(null)).toBe("");
  });
  it("says a score may be locked, never that it is", () => {
    expect(duelSide(t())).toMatchObject({ score: "27.0", left: "1 left", mark: null });
    expect(duelSide(t({ side: "theirs" })).mark).toBe("maybe");
    expect(duelSide(t({ key: "locked" })).mark).toBe("locked");
  });
  it("tells a lock you said is real from a what-if", () => {
    expect(duelSide(t({ assumed: "locked", said: true })).mark).toBe("marked");
    expect(duelSide(t({ assumed: "locked" })).mark).toBe("whatif");
    expect(duelSide(t({ assumed: "locked", typedScore: 30, assumedScore: 30 }))).toMatchObject({ mark: "whatif", score: "30.0", typed: true });
    expect(duelSide(t({ side: "theirs", assumed: "locked" })).mark).toBe("whatif");
  });
  it("shows when your player plays, never 0.0, and nothing invented for theirs", () => {
    expect(duelSide(t({ key: "yet", value: 0, text: "7 PM" })).score).toBe("7 PM");
    expect(duelSide(t({ side: "theirs", key: "yet", value: undefined, banked: 0, gamesLeft: 2 }))).toMatchObject({ score: "\u2014", left: "2 left" });
  });
  it("keeps the score that counts when his week is done", () => {
    expect(duelSide(t({ key: "final", gamesLeft: 0 }))).toMatchObject({ score: "27.0", left: "done", mark: null });
  });
  it("a score that counts but cannot be locked is not shown as wiped", () => {
    expect(duelSide(t({ key: "benched", value: 18 }))).toMatchObject({ mark: "ineligible", score: "18.0", faint: false });
    expect(duelSide(t({ key: "reset", value: 0 }))).toMatchObject({ mark: "reset", faint: true });
  });
  it("pairs by slot and keeps a slot only one side has", () => {
    const rows = duelRows([t(), t({ index: 1, label: "SG" })], [t({ side: "theirs", index: 1, label: "SG" })]);
    expect(rows.map((r) => [r.label, !!r.mine, !!r.theirs])).toEqual([["PG", true, false], ["SG", true, true]]);
    expect(duelSide(rows[0].theirs)).toMatchObject({ name: "Empty", mark: null });
  });
});

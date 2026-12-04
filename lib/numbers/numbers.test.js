import { describe, expect, it } from "vitest";
import { NUMBERS } from "./numbers.data.js";
import { numbersProblem, pickNumbers, validNumbers } from "./load.js";
import { BUY_SELL_GAP, BUY_SELL_MIN_GP, BUY_SELL_TOP, asOfLabel, buySell, lockValueRows, weeksAhead } from "./view.js";

const clone = (x) => JSON.parse(JSON.stringify(x));
const me = NUMBERS.teams[0].rosterId;

describe("the Numbers data (D166)", () => {
  it("accepts the bundled copy and rejects malformed ones, naming the problem", () => {
    expect(numbersProblem(NUMBERS)).toBeNull();
    expect(numbersProblem(null)).toBe("not an object");
    expect(numbersProblem({ ...clone(NUMBERS), asOf: "Dec 3" })).toBe("asOf");
    const bad = clone(NUMBERS);
    bad.players[0].bank = [1];
    expect(numbersProblem(bad)).toMatch(/^player bank/);
    const tw = clone(NUMBERS);
    tw.teamWeeks.pop();
    expect(numbersProblem(tw)).toBe("teamWeeks");
  });

  it("shows the kept copy only when valid and at least as new", () => {
    const newer = { ...clone(NUMBERS), asOf: "2099-01-01" };
    expect(pickNumbers(newer)).toBe(newer);
    expect(pickNumbers({ ...clone(NUMBERS), asOf: "2000-01-01" })).toBe(NUMBERS);
    expect(pickNumbers({ ...newer, players: [] })).toBe(NUMBERS);
    expect(validNumbers(newer)).toBe(true);
  });

  it("banks nothing from a player with no game in a week, and never more than his 3-game value from one game", () => {
    for (const p of NUMBERS.players) {
      p.games.forEach((g, i) => {
        if (g === 0) expect(p.bank[i]).toBe(0);
        if (g === 1 && p.mean != null) expect(p.bank[i]).toBeLessThanOrEqual(p.r3 + 0.05);
      });
    }
  });
});

describe("Lock Value", () => {
  it("sorts best first on the chosen measure and filters by position and team", () => {
    const { rows, sort } = lockValueRows(NUMBERS, { sort: "standard" });
    expect(sort).toBe("standard");
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].value).toBeGreaterThanOrEqual(rows[i].value);
    expect(rows[0].rank).toBe(1);
    expect(lockValueRows(NUMBERS, { pos: "C" }).rows.every((r) => r.pos.split("/").includes("C"))).toBe(true);
    expect(lockValueRows(NUMBERS, { rosterId: me }).rows.every((r) => r.rosterId === me)).toBe(true);
    expect(lockValueRows(NUMBERS, { sort: "nope" }).sort).toBe("week");
    expect(lockValueRows(NUMBERS).rows[0].sub).toMatch(/games? this week/);
  });
});

describe("Weeks Ahead", () => {
  it("ranks every team within each week and marks yours", () => {
    const v = weeksAhead(NUMBERS, me);
    expect(v.rows).toHaveLength(NUMBERS.teams.length);
    expect(v.weeks.map((w) => w.week)).toEqual(NUMBERS.weeks);
    v.weeks.forEach((_, i) => expect(new Set(v.rows.map((r) => r.ranks[i])).size).toBe(v.rows.length));
    expect(v.rows.filter((r) => r.mine)).toHaveLength(1);
    expect(v.mine.players.every((p) => p.games.length === NUMBERS.weeks.length)).toBe(true);
    expect(weeksAhead(NUMBERS, null).mine).toBeNull();
  });
});

describe("Buy / Sell", () => {
  it("lists bargains that bank far above their value rank, and stashes the reverse", () => {
    const v = buySell(NUMBERS, me);
    expect(v.n).toBeGreaterThan(50);
    for (const r of v.bargains) expect(r.bankRank <= BUY_SELL_TOP && r.gap >= BUY_SELL_GAP).toBe(true);
    for (const r of v.stashes) expect(r.valueRank <= BUY_SELL_TOP && -r.gap >= BUY_SELL_GAP).toBe(true);
    const pids = new Set(v.bargains.map((r) => r.pid));
    expect(v.stashes.some((r) => pids.has(r.pid))).toBe(false);
    const thin = NUMBERS.players.filter((p) => p.gp < BUY_SELL_MIN_GP).map((p) => p.pid);
    expect([...v.bargains, ...v.stashes].some((r) => thin.includes(r.pid))).toBe(false);
    expect(v.mine.every((r) => r.rosterId === me)).toBe(true);
  });

  it("dates the data", () => {
    expect(asOfLabel({ asOf: "2026-12-03" })).toBe("Thu, Dec 3");
  });
});

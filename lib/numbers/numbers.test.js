import { describe, expect, it } from "vitest";
import { NUMBERS } from "./numbers.data.js";
import { numbersProblem, pickNumbers, validNumbers } from "./load.js";
import { STYLE_SHARE, asOfLabel, lockValueRows, styleOf, tierBreaks, weeksAhead } from "./view.js";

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

describe("Tiers (D167)", () => {
  it("never splits a run of equal values and ends early only at a real cliff", () => {
    const { tierOf, tiers } = tierBreaks([40, 39.5, 30, 29.8, 29.6, 29.4, 29.2, 20]);
    expect(tierOf).toEqual([1, 1, 2, 2, 2, 3, 3, 4]);
    expect(tiers[0]).toMatchObject({ n: 1, hi: 40, lo: 39.5, size: 2, cliff: true });
    expect(tiers[0].drop).toBeCloseTo(9.5);
    expect(tiers[1].cliff).toBe(false); // ran its full reach of 3 with no cliff
    expect(tiers.at(-1).drop).toBeNull();
    expect(tierBreaks([10, 10, 10, 10]).tiers.every((t) => !t.cliff)).toBe(true);
    expect(tierBreaks([]).tiers).toEqual([]);
  });

  it("labels every row with its league-wide tier, ascending down the board, also on My team", () => {
    const all = lockValueRows(NUMBERS, { limit: 100 });
    for (let i = 1; i < all.rows.length; i++) expect(all.rows[i].tier).toBeGreaterThanOrEqual(all.rows[i - 1].tier);
    expect(all.tiers.map((t) => t.n)).toEqual([...new Set(all.rows.map((r) => r.tier))]);
    const tierOf = new Map(all.rows.map((r) => [r.pid, r.tier]));
    for (const r of lockValueRows(NUMBERS, { rosterId: me, limit: 100 }).rows) if (tierOf.has(r.pid)) expect(r.tier).toBe(tierOf.get(r.pid));
  });

  it("tags a quarter of the qualified board each way", () => {
    const s = styleOf(NUMBERS);
    const swing = [...s.values()].filter((x) => x === "swing").length;
    expect(swing).toBe([...s.values()].filter((x) => x === "steady").length);
    expect(swing).toBeGreaterThan(10);
    const pool = NUMBERS.players.filter((p) => p.gp >= 5 && p.edge > 0 && p.mean > 0).length;
    expect(swing).toBe(Math.floor(pool * STYLE_SHARE));
  });

  it("dates the data", () => {
    expect(asOfLabel({ asOf: "2026-12-03" })).toBe("Thu, Dec 3");
  });
});

import { describe, expect, it } from "vitest";
import { NUMBERS } from "./numbers.data.js";
import { numbersProblem, pickNumbers, validNumbers } from "./load.js";
import { LAB_LEADERS, LAB_MIN_GP, LAB_RELEVANT, LAB_STATS, STYLE_SHARE, asOfLabel, labView, lockValueRows, styleOf, tierBreaks } from "./view.js";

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

describe("Lock Lab (D220)", () => {
  const lab = labView(NUMBERS, me);
  const by = new Map(lab.players.map((p) => [p.pid, p]));
  it("ranks every qualified player twice, by Sleeper's average and by lock value, and the gap is the difference", () => {
    expect(lab.n).toBe(lab.players.length);
    expect(lab.players.every((p) => p.gap === p.sleeperRank - p.lockRank)).toBe(true);
    expect(new Set(lab.players.map((p) => p.lockRank)).size).toBe(lab.n);
    expect(new Set(lab.players.map((p) => p.sleeperRank)).size).toBe(lab.n);
    // lock value leaves injuries out, like Sleeper's average: his level plus his lock premium
    const raw = NUMBERS.players.find((p) => p.pid === lab.players[0].pid);
    expect(lab.players[0].value).toBeCloseTo(raw.mean + raw.edge, 1);
    expect(lab.players.every((p) => p.mine === (p.rosterId === me))).toBe(true);
    expect(lab.players.every((p) => NUMBERS.players.find((r) => r.pid === p.pid).gp >= LAB_MIN_GP)).toBe(true);
  });
  it("fills every leaders board, best first, from players who matter at that end", () => {
    for (const key of Object.keys(LAB_STATS)) expect(lab.leaders[key].length).toBe(LAB_LEADERS);
    const risers = lab.leaders.risers.map((id) => by.get(id));
    expect(risers.every((p) => p.gap > 0 && p.lockRank <= LAB_RELEVANT)).toBe(true);
    for (let i = 1; i < risers.length; i++) expect(risers[i - 1].gap).toBeGreaterThanOrEqual(risers[i].gap);
    const fallers = lab.leaders.fallers.map((id) => by.get(id));
    expect(fallers.every((p) => p.gap < 0 && p.sleeperRank <= LAB_RELEVANT)).toBe(true);
    const prem = lab.leaders.premium.map((id) => by.get(id).premium);
    for (let i = 1; i < prem.length; i++) expect(prem[i - 1]).toBeGreaterThanOrEqual(prem[i]);
    expect(lab.featured).toBe(lab.leaders.risers[0]);
  });
  it("draws the trend through the middle of the board", () => {
    const resid = lab.players.map((p) => p.value - (lab.trend.intercept + lab.trend.slope * p.avg));
    expect(Math.abs(resid.reduce((s, x) => s + x, 0) / resid.length)).toBeLessThan(1e-6);
    expect(lab.trend.slope).toBeGreaterThan(0);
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

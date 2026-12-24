import { describe, expect, it } from "vitest";
import { ANY_POSITION, bestSeven, maskOf, LATER, onCurve, pack, reading, shapeProblem, shapeReader, unpack } from "./shape.js";
import { closest, project, titleCurves } from "../../scripts/trade/shape-model.mjs";

/** Every way to seat players in the seven slots: slow and plainly right. */
function brute(values, masks, slot = 0, used = 0) {
  if (slot === 7) return 0;
  let best = brute(values, masks, slot + 1, used);
  values.forEach((v, i) => {
    if (used & (1 << i) || (slot < 5 && !((masks[i] >> slot) & 1))) return;
    best = Math.max(best, v + brute(values, masks, slot + 1, used | (1 << i)));
  });
  return best;
}

const flat = (points) => pack([{ points, share: 1 }]);
const player = (b, m = ANY_POSITION, later = [b, b, b]) => ({ m, b, a: 1, f: later.map((x) => flat(x)) });
function league(extra = {}) {
  const players = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`p${i}`, player(10 + i)]));
  const curve = [[0, 0.1, 0.3], [0.2, 0.5, 0.9]];
  return {
    season: "2026", asOf: "2026-12-24", weeksLeft: 10, grid: [-30, 0, 30], curves: { 1: curve, 2: curve },
    players: { ...players, ...extra },
    picks: { 1: [flat(20), flat(30), flat(40)], 2: [flat(5), flat(6), flat(7)], 3: [flat(1), flat(1), flat(1)] },
  };
}
const ids = (from, to) => Array.from({ length: to - from }, (_, i) => `p${from + i}`);

describe("best seven", () => {
  it("matches trying every lineup", () => {
    let s = 5;
    const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
    for (let n = 0; n < 60; n++) {
      const size = 5 + Math.floor(r() * 5);
      const values = Array.from({ length: size }, () => Math.floor(r() * 40));
      const masks = Array.from({ length: size }, () => 1 + Math.floor(r() * 31));
      expect(bestSeven(values, masks)).toBe(brute(values, masks));
    }
  });
  it("leaves a slot empty when nobody can play it", () => {
    const c = maskOf(["C"]);
    expect(bestSeven([40, 39, 38, 37], [c, c, c, c])).toBe(40 + 39 + 38);
  });
});

describe("one side of a trade", () => {
  it("counts only what reaches the best seven", () => {
    const r = shapeReader(league({ star: player(40) }));
    // the eighth man (10) goes and a 40 comes: the lineup swaps its seventh man (11) for the star
    const s = r.side({ rosterId: 1, roster: ids(0, 8), out: ["p0"], into: ["star"] });
    expect(s.now.points).toBeCloseTo(0.83 * 29, 5);
    expect(s.now.paper).toBeCloseTo(0.83 * 30, 5);
    expect(s.later[0].points).toBeCloseTo(LATER[0].shrink * 29, 5);
    expect(s.now.title.from).toBe(0.1);
    expect(s.now.title.to).toBeGreaterThan(0.2);
  });
  it("a bench swap changes nothing, and two-for-one costs the empty chair", () => {
    const r = shapeReader(league());
    expect(r.side({ rosterId: 1, roster: ids(0, 9), out: ["p0"], into: ["p10"] }).now.way).toBe("up");
    const deep = r.side({ rosterId: 1, roster: ids(2, 12), out: ["p2"], into: ["p0"] });
    expect([deep.now.way, deep.now.title.to]).toEqual(["same", deep.now.title.from]);
    expect(r.side({ rosterId: 1, roster: ids(0, 7), out: ["p5", "p6"], into: ["p19"] }).now.points).toBeCloseTo(0.83 * (29 - 31), 5);
  });
  it("a pick plays from the season after its draft and never this one", () => {
    const r = shapeReader(league());
    const pick = (season) => r.side({ rosterId: 1, roster: ids(0, 7), out: [], into: [], picksIn: [{ id: `x${season}`, season, round: 1 }] });
    expect(pick("2027").now.points).toBe(0);
    // seven men of 10 to 16: a 20 replaces the 10
    expect(pick("2027").later[0].points).toBeCloseTo(LATER[0].shrink * 10, 5);
    expect(pick("2028").later[0].points).toBe(0);
    expect(pick("2028").later[1].points).toBeCloseTo(LATER[1].shrink * 10, 5);
  });
  it("a first is worth where its first owner's finish puts it (D275)", () => {
    const file = { ...league(), firsts: { early: [flat(40), flat(40), flat(40)], late: [flat(20), flat(20), flat(20)], chance: { 1: [0, 0.2, 0.3], 2: [1, 0.7, 0.5] } } };
    expect(shapeProblem({ ...file, players: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`p${i}`, player(10)])) })).toBeNull();
    const r = shapeReader(file);
    const first = (id) => r.side({ rosterId: 1, roster: ids(0, 7), out: [], into: [], picksIn: [{ id, season: id.slice(0, 4), round: Number(id[5]) }] }).later;
    // seven men of 10 to 16: the pick replaces the 10
    expect(first("2027-1-1")[0].points).toBeCloseTo(LATER[0].shrink * 10, 5);
    expect(first("2027-1-2")[0].points).toBeCloseTo(LATER[0].shrink * 30, 5);
    const half = first("2029-1-2")[2].points / LATER[2].shrink;
    expect(half).toBeGreaterThan(18);
    expect(half).toBeLessThan(22);
    expect([r.topSix("2028-1-2"), r.topSix("2028-2-2"), r.topSix("2031-1-2")]).toEqual([0.7, null, null]);
    // a second still counts as its round's average
    expect(first("2027-2-2")[0].points).toBe(0);
  });
  it("refuses a file with a broken chance", () => {
    const firsts = { early: [flat(1), flat(1), flat(1)], late: [flat(1), flat(1), flat(1)], chance: { 1: [0.2, 0.3, 0.4], 2: [0.2, 1.3, 0.4] } };
    expect(shapeProblem({ ...league(), firsts })).toBe("firsts chance");
  });
  it("sending a pick is the mirror of getting it", () => {
    const r = shapeReader(league());
    const p = { id: "x", season: "2027", round: 1 };
    const got = r.side({ rosterId: 1, roster: ids(0, 7), out: [], into: [], picksIn: [p] });
    const sent = r.side({ rosterId: 1, roster: ids(0, 7), out: [], into: [], picksOut: [p] });
    got.later.forEach((g, h) => expect(sent.later[h].points).toBeCloseTo(-g.points, 9));
  });
  it("says nothing when a piece is not in the file, or not on the roster it leaves", () => {
    expect(shapeReader(league()).side({ rosterId: 1, roster: ids(0, 7), out: ["p9"], into: ["p10"] })).toBeNull();
    expect(shapeReader(league()).side({ rosterId: 1, roster: ids(0, 7), out: ["p0"], into: ["p1"] })).toBeNull();
    expect(shapeReader(league()).side({ rosterId: 1, roster: ids(0, 7), out: ["p0"], into: ["nobody"] })).toBeNull();
  });
});

describe("how sure", () => {
  it("under a point is even, and bigger changes are surer", () => {
    const doubt = { shrink: 1, spread: 5, growth: 0 };
    expect(reading(0, doubt).way).toBe("same");
    expect(reading(0.9, doubt).way).toBe("even");
    expect(reading(-2, doubt).way).toBe("down");
    expect(reading(5, doubt).chance).toBeCloseTo(0.841, 2);
    const wider = reading(5, { ...doubt, growth: 1 });
    expect(wider.high - wider.low).toBeGreaterThan(12.8);
  });
  it("curves are straight between points and flat past the ends", () => {
    expect(onCurve([0, 10], [1, 2], 5)).toBe(1.5);
    expect(onCurve([0, 10], [1, 2], 99)).toBe(2);
    expect(onCurve([0, 10], [1, 2], -9)).toBe(1);
  });
});

describe("the daily file", () => {
  it("packs outcomes three characters each and reads them back", () => {
    const back = unpack(pack([{ points: 41.4, share: 0.5, mask: 9 }, { points: 0, share: 0 }]));
    expect(back.map((o) => [o.points, Math.round(o.share * 100), o.mask])).toEqual([[41, 51, 9], [0, 0, 0]]);
  });
  it("is refused when a part is missing or broken", () => {
    expect(shapeProblem(league())).toBeNull();
    expect(shapeProblem(null)).toBe("not an object");
    expect(shapeProblem({ ...league(), grid: [0, 0, 1] })).toBe("grid");
    expect(shapeProblem({ ...league(), curves: { 1: [[0], [0]], 2: [[0], [0]] } })).toBe("curve 1");
    expect(shapeProblem(league({ bad: { m: 1, b: 1, a: 1, f: ["", "", ""] } }))).toBe("player seasons bad");
  });
});

describe("the daily job", () => {
  it("projects a better price and form higher, never below zero", () => {
    const base = { form: 25, longRun: 25, premium: 5, share: 0.9 };
    expect(project({ ...base, rank: 5 }).points).toBeGreaterThan(project({ ...base, rank: 150 }).points);
    expect(project({ form: 0, longRun: 0, premium: 0, share: 0, rank: null }).points).toBeGreaterThanOrEqual(0);
  });
  it("finds the nearest past players with a finished season, never himself", () => {
    const past = [["me", 2023, 10, 25, 50, 1, 50, 1, null, null], ["near", 2023, 11, 25, 30, 1, 31, 1, null, null], ["far", 2020, 200, 34, 5, 1, 4, 1, 3, 1]];
    expect(closest(past, { id: "me", rank: 10, age: 25 }, 1, 1)).toEqual([{ points: 30, share: 1 }]);
    expect(closest(past, { id: "me", rank: 10, age: 25 }, 3, 5)).toEqual([{ points: 3, share: 1 }]);
  });
  it("more points never lower a team's title odds, and eight teams make the playoffs", () => {
    const teams = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, mu: 200 + i, wins: 3, pf: 1000 + i }));
    const pairs = Array.from({ length: 4 }, (_, w) => Array.from({ length: 5 }, (_, i) => [i, 5 + ((i + w) % 5)]));
    const c = titleCurves({ teams, pairs, sigma: 30, levelSd: 15, grid: [-20, 0, 20], sims: 3000 });
    for (const [title, playoffs] of Object.values(c)) {
      expect(title[2]).toBeGreaterThan(title[1]);
      expect(title[1]).toBeGreaterThan(title[0]);
      expect(playoffs[2]).toBeGreaterThan(playoffs[0]);
    }
    const sum = (k) => Object.values(c).reduce((s, x) => s + x[k][1], 0);
    expect(sum(0)).toBeCloseTo(1, 2);
    expect(sum(1)).toBeCloseTo(8, 2);
  });
});

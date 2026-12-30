import { describe, expect, it } from "vitest";
import { movesInto, planReuse, planSpots, preparePool, REUSE, walkSpot, usesOf, distOf } from "./reuse.js";

const T0 = Date.parse("2026-12-30T00:00:00Z");
const H = 3600000;
const dateOf = (h) => new Date(T0 + (h - 5) * H).toISOString().slice(0, 10);
const flat = (mean, spread = 8) => Array.from({ length: 21 }, (_, i) => mean + spread * ((i - 10) / 5));
/** games: [[hours after tonight's first tip | { date }, chance]] */
const player = (id, positions, games, sample, over = {}) => ({ id, name: id, positions: positions.split("/"), starter: false, status: null, sample, games: games.map(([h, p]) => (typeof h === "number" ? { at: T0 + h * H, date: dateOf(h), p } : { at: null, date: h.date, p })), ...over });
const spot = (index, label, playerId, x, positions = label) => ({ index, label, playerId, x, positions: positions.split("/"), live: null });
const reasonOf = (row, id) => row.passed.find((t) => t.playerId === id)?.reason ?? null;

// one PF score of 26.5 whose player is back in two days, and a taker tonight
const holder = player("held", "C/PF", [[44, 0.9], [90, 0.9]], flat(22), { starter: true });
const good = player("good", "C/PF", [[0, 0.97], [47, 0.93]], flat(23, 10));
const one = (players, over = {}) => planReuse({ spots: [spot(3, "PF", "held", 26.5, "C/PF")], players, ...over }).held.get("held");

describe("the walk over a spot's games", () => {
  it("games that overlap cannot share a spot; a later one can use it if the first score is not kept", () => {
    const value = (...ps) => walkSpot(ps.flatMap((p) => usesOf({ ...p, d: distOf(p.sample) })).sort((a, b) => a.t - b.t)).value;
    const a = player("a", "PF", [[0, 1]], flat(20));
    const same = player("b", "PF", [[0, 1]], flat(20));
    const later = player("b", "PF", [[3, 1]], flat(20));
    expect(value(a, same)).toBeCloseTo(value(a), 6);
    expect(value(a, later)).toBeGreaterThan(value(a) + 2);
  });
  it("a game with no listed start fills its day", () => {
    const u = usesOf({ ...player("a", "PF", [[{ date: "2026-12-29" }, 1]], flat(20)), d: distOf(flat(20)) })[0];
    expect(u.at).toBeNull();
    expect(u.end - u.t).toBeGreaterThan(12 * H);
  });
});

describe("who could use the spot, and by when", () => {
  it("a bench player worth starting tonight sets the deadline", () => {
    const r = one([holder, good]);
    expect(r.by).toMatchObject({ playerId: "good", at: T0 });
    expect(r.deadlineAt).toBe(T0);
    expect(r.ownAt).toBe(T0 + 44 * H);
    expect(r.returns).toBe(true);
  });
  it("a low scorer and a player who is out do not", () => {
    const low = player("low", "PF/SF", [[0, 0.95], [47, 0.95]], flat(9, 5));
    const out = player("out", "C/PF", [[1, 0], [48, 0]], flat(30));
    const r = one([holder, low, out]);
    expect(r).toMatchObject({ by: null, deadlineAt: null, takers: [] });
    expect([reasonOf(r, "low"), reasonOf(r, "out")]).toEqual(["low", "out"]);
  });
  it("only players who can fill the spot are named at all", () => {
    const r = one([holder, player("guard", "PG", [[0, 1]], flat(40))]);
    expect([...r.takers, ...r.passed]).toEqual([]);
  });
  it("no games tonight, or only games after the player's own next one: the deadline stays theirs", () => {
    expect(one([holder, { ...good, games: [{ at: T0 + 47 * H, date: dateOf(47), p: 0.9 }] }]).by).toBeNull();
  });
  it("last game played: any bench game this week can use the spot, and the player does not come back", () => {
    const r = one([good]);
    expect(r).toMatchObject({ ownAt: null, returns: false });
    expect(r.by?.playerId).toBe("good");
  });
  it("a bench game with no listed start never sets a deadline; an unknown own start is compared by date", () => {
    const blank = { ...good, games: [{ at: null, date: dateOf(0), p: 0.97 }] };
    expect(one([holder, blank]).by).toBeNull();
    const late = { ...holder, games: [{ at: null, date: dateOf(44), p: 0.9 }] };
    expect(one([late, good]).by?.playerId).toBe("good");
    expect(one([{ ...holder, games: [{ at: null, date: dateOf(0), p: 0.9 }] }, good]).by).toBeNull();
  });
  it("letting the first start pass costs nothing when an equal one follows: the later start sets the deadline", () => {
    const early = player("early", "C/PF", [[0, 0.97]], flat(23, 10));
    const late = player("late", "C/PF", [[2, 0.97]], flat(23, 10)); // tips before the first is over
    const r = one([holder, early, late]);
    expect(r.takers.map((t) => t.playerId).sort()).toEqual(["early", "late"]);
    expect(r.by).toMatchObject({ playerId: "late", at: T0 + 2 * H });
  });
});

describe("which locks and which players count", () => {
  // the same evening with a score just high enough to keep, and a second, weaker start after the first
  const second = player("second", "C/PF", [[2, 0.97]], flat(21, 10));
  const r0 = one([holder, good, second]);
  const x = Math.round((r0.value + 0.5) * 10) / 10;
  const at = (over = {}, more = {}, ps = [holder, good, second]) => planReuse({ spots: [{ ...spot(3, "PF", "held", x, "C/PF"), sd: 10, since: T0 - 20 * H, ...over }], players: ps, ...more }).held.get("held");
  it("a marginal lock names who else could use the spot; a clear one, or one of unknown spread, does not", () => {
    expect(at()).toMatchObject({ lock: true, by: { playerId: "good" }, deadlineAt: T0 });
    for (const over of [{ x: x + 6 }, { sd: null }]) expect(at(over)).toMatchObject({ lock: true, by: null, deadlineAt: null, takers: [] });
  });
  it("after the first such start a marginal lock is ordinary, though a weaker one is still to come", () => {
    const { positions, sample } = good;
    const gone = [{ positions, sample, p: 0.97, at: T0 - 0.5 * H, date: "2026-12-29" }];
    const rest = [holder, second];
    const y = Math.round((one(rest).value + 0.5) * 10) / 10;
    expect(at({ x: y }, {}, rest).by).toMatchObject({ playerId: "second" });
    expect(at({ x: y }, { gone }, rest)).toMatchObject({ lock: true, by: null, deadlineAt: null, takers: [] });
    // a start from before the score was final, a guard, or somebody with no shot changes nothing
    for (const g of [{ ...gone[0], at: T0 - 21 * H }, { ...gone[0], positions: ["PG"] }, { ...gone[0], sample: flat(9, 4) }]) expect(at({ x: y }, { gone: [g] }, rest).by).toMatchObject({ playerId: "second" });
  });
  it("a player without a real shot at the score is passed as low", () => {
    const r = one([holder, good], { minBeat: 0.99 });
    expect([r.by, r.takers, reasonOf(r, "good")]).toEqual([null, [], "low"]);
    expect(reasonOf(one([holder, good], { minLock: 0.99 }), "good")).toBe("low");
    for (const t of r0.takers) expect(t.pBeat >= REUSE.minBeat && t.pLock >= REUSE.minLock).toBe(true);
  });
  it("a player the board starts elsewhere by that tip is needed there, on a lock card too", () => {
    const taken = new Map([["good", T0]]);
    expect(reasonOf(one([holder, good, second], { taken }), "good")).toBe("needed");
    const r = at({}, { taken });
    expect(r.takers.some((t) => t.playerId === "good")).toBe(false);
    expect(reasonOf(one([holder, good], { taken: new Map([["good", T0 + H]]) }), "good")).toBeNull();
  });
});

describe("the whole lineup at once", () => {
  it("a bench player already wanted in another spot is needed there", () => {
    const spots = [spot(3, "PF", "held", 26.5, "C/PF"), { ...spot(4, "C", null, null), positions: [] }];
    const r = planReuse({ spots, players: [holder, good] }).held.get("held");
    expect(r.by).toBeNull();
    expect(reasonOf(r, "good")).toBe("needed");
  });
  it("one bench player is started for one score only", () => {
    const h2 = player("held2", "C/PF", [[44, 0.9]], flat(16), { starter: true });
    const { held, starts } = planReuse({ spots: [spot(3, "PF", "held", 14, "C/PF"), spot(4, "C", "held2", 12, "C/PF")], players: [holder, h2, good] });
    expect(starts.filter((x) => x.playerId === "good")).toHaveLength(1);
    const rows = [...held.values()].filter((r) => !r.lock);
    expect(rows).toHaveLength(2);
    expect(rows.filter((r) => r.takers.some((t) => t.playerId === "good"))).toHaveLength(1);
    expect(rows.filter((r) => reasonOf(r, "good") === "needed")).toHaveLength(1);
  });
  it("a locked spot claims nobody", () => {
    // 40 is locked for good; its only taker is still the one started for the 12
    const h2 = player("held2", "C/PF", [[44, 0.9]], flat(16), { starter: true });
    const { held } = planReuse({ spots: [spot(3, "PF", "held", 40, "C/PF"), spot(4, "C", "held2", 12, "C/PF")], players: [holder, h2, good] });
    expect(held.get("held").lock).toBe(true);
    expect(held.get("held2")).toMatchObject({ lock: false, by: { playerId: "good" } });
  });
  it("a score locked for good frees the bench player for the other spot", () => {
    const h2 = player("held2", "C/PF", [[44, 0.9]], flat(16), { starter: true });
    const both = planReuse({ spots: [spot(3, "PF", "held", 14, "C/PF"), spot(4, "C", "held2", 12, "C/PF")], players: [holder, h2, good] });
    const other = [...both.held].find(([, r]) => r.by?.playerId !== "good")[0];
    const left = [spot(3, "PF", "held", 14, "C/PF"), spot(4, "C", "held2", 12, "C/PF")].filter((s) => s.playerId === other);
    expect(planReuse({ spots: left, players: [holder, h2, good].filter((p) => p.id === other || p.id === "good") }).held.get(other).by?.playerId).toBe("good");
  });
  it("moves go through players with nothing banked, never a live one or a held score", () => {
    const lineup = (over) => [
      { index: 0, label: "PG", playerId: "held", positions: ["PG"], movable: false },
      { index: 2, label: "SF", playerId: "sf", positions: ["PG", "SF"], movable: true, ...over },
    ];
    expect(movesInto(["SF"], 0, lineup())).toEqual([{ playerId: "sf", from: "SF", to: "PG" }]);
    expect(movesInto(["SF"], 0, lineup({ movable: false }))).toBeNull();
    expect(movesInto(["PG"], 0, lineup())).toEqual([]);
  });
  it("nobody is started over the player whose spot it is", () => {
    const starter = player("own", "PF", [[1, 0.9]], flat(20), { starter: true });
    const pool = preparePool([starter, good], [spot(3, "PF", "own", null)]);
    const own = pool.find((p) => p.id === "own").uses[0];
    const uses = planSpots([{ index: 3, label: "PF", next: own }], pool).chains.get(3).uses;
    expect(uses.some((u) => u.pid === "good" && u.t === T0)).toBe(false);
    expect(uses.some((u) => u.pid === "good" && u.t > T0)).toBe(true);
  });
  it("many held scores settle without pricing every combination", () => {
    const n = REUSE.maxExact + 2;
    const spots = Array.from({ length: n }, (_, i) => spot(i, "UTIL", `h${i}`, 10 + 5 * i, "PF"));
    const players = spots.map((s) => player(s.playerId, "PF", [[44, 0.9]], flat(20), { starter: true }));
    const { keep } = planReuse({ spots, players });
    expect([keep.has("h0"), keep.has(`h${n - 1}`)]).toEqual([false, true]);
  });
});

// Dec 29 2026: PG 25 and PF 26.5 unlocked, four bench players at tonight's first tip. [id, positions, in
// the lineup, [hours after that tip, chance], scores at 21 even steps of each player's own forecast]
const DEC29 = [
  ["1713","PG/SG",1,[[26,0.842],[50,0.819],[98,0.842]],[-4.8,3.1,3.1,4.2,4.2,4.2,8.7,9.2,13.1,14.3,14.8,15.4,15.9,18.7,18.7,19.9,20.4,22.7,23.8,24.9,28.3]],
  ["1957","PG/SG",1,[[1,0.8],[49,0.573],[97,0.573],[121,0.532]],[16.3,19.7,20.3,21.4,22.5,22.5,23.1,24.2,25.3,25.9,28.1,28.1,29.8,32,33.1,34.3,35.4,37.1,39.3,39.9,43.8]],
  ["2036","C/PF",1,[[0,0.814],[42,0.597],[90,0.597],[118.5,0.557]],[9.5,12.9,12.9,14,15.7,17.4,18.5,18.5,20.7,22.4,24.1,24.1,25.2,26.9,28.6,32.5,33,33.6,34.2,35.8,41.4]],
  ["2136","C/PF",0,[[0,0.969],[44,0.931],[96.5,0.931]],[10.7,13,13,15.2,15.2,15.8,17.5,19.7,21.9,22.5,23.1,23.1,23.1,25.3,25.9,27.5,29.8,33.1,33.1,34.3,38.7]],
  ["2259","C/PF",1,[[44,0.876],[90,0.876],[120,0.857]],[6.2,8.5,9.6,11.8,14.1,16.9,16.9,17.4,19.1,23.6,24.2,24.7,24.7,27,27,27.5,28.6,30.9,31.4,36.5,46.6]],
  ["2305","PG/SG",1,[[0,0.955],[44,0.895],[72.5,0.878],[119,0.895]],[6,9.4,11,11.6,11.6,13.8,13.8,16.1,18.9,19.4,20,21.1,21.7,22.2,24.5,26.7,27.3,28.4,29.5,36.2,44.1]],
  ["2445","C/PF",0,[[3.5,0.969],[27,0.918],[73.5,0.93],[120,0.93]],[4.8,9.9,11.6,12.1,12.7,12.7,13.2,13.8,14.4,14.4,15.5,15.5,16,16.6,17.2,19.4,20.5,25,25,25,30.6]],
  ["2457","SF/SG",0,[[45,0.922],[94,0.922],[118,0.909]],[3,5.8,6.4,7.5,8.6,9.7,11.4,12,12,12.5,14.2,14.8,15.3,16.4,16.4,18.7,19.2,22,23.2,26.5,28.8]],
  ["2722","PG/SF/SG",1,[[1,0.967],[42,0.924],[70,0.912],[120,0.924]],[5.7,10.2,11.8,15.8,16.3,16.9,18.6,19.1,20.8,21.9,22.5,22.5,22.5,24.2,24.7,26.4,28.1,30.9,30.9,33.7,39.3]],
  ["4760","PG/SF/SG",1,[[1,0.972],[73.5,0.937],[96.5,0.927]],[15.1,21.3,22.4,28.6,28.6,29.1,31.9,32.5,35.9,36.4,38.7,38.7,39.8,40.9,40.9,49.3,50.4,51.5,52.1,53.2,56]],
  ["4762","C/PF",0,[[1,0],[49,0.124],[97,0.124],[121,0.107]],[4,4,8,8,10.5,10.5,12.4,12.4,14.1,14.1,15.9,15.9,15.9,17.6,17.6,19.5,19.5,22,22,26,26]],
  ["4862","PF/SF",0,[[0,0.826],[25,0.578],[97,0.618]],[3.8,3.8,8.8,8.8,11,11,11.6,11.6,13.8,13.8,16.1,20,20,25.6,25.6,27.8,27.8,30.6,30.6,40.2,40.2]],
  ["4871","PG/SG",0,[[3,0.959],[47,0.905],[97.5,0.905]],[8.1,8.1,9.8,10.4,11.5,11.5,12,13.7,13.7,16,16,16.5,18.8,19.3,19.3,21,21,21.6,24.9,27.7,30]],
  ["4881","PG/SG",0,[[0,0.97],[44,0.933],[72.5,0.922],[120,0.933]],[4.1,4.6,5.2,8,9.1,9.1,9.7,9.7,10.2,10.8,12.5,13.6,13.6,14.7,15.3,15.8,15.8,19.2,20.3,22,23.7]],
  ["4882","PG/SG",0,[[26,0],[74.5,0.274],[97,0.243]],[2.3,4,6.2,7.9,7.9,11.3,12.4,12.9,14.1,16.9,16.9,18,19.7,20.2,22.5,23,24.7,26.4,26.4,28.6,34.2]],
  ["4922","PF/SF",0,[[45,0],[94,0.269],[118,0.238]],[-0.6,1.6,3.3,3.8,4.4,5,7.2,7.2,7.2,7.2,8.3,9.4,10.6,12.2,12.8,13.9,13.9,18.4,20.6,22.9,25.1]],
];
describe("Dec 29: two scores, one bench", () => {
  const LINEUP = [["PG", "1713", 25], ["SG", "2722", null], ["SF", "4760", null], ["PF", "2259", 26.5], ["C", "2036", null], ["UTIL", "2305", null], ["UTIL", "1957", null]];
  const players = DEC29.map(([id, pos, starter, games, sample]) => player(id, pos, games, sample, { starter: !!starter }));
  const spots = LINEUP.map(([label, id, x], i) => spot(i, label, id, x, players.find((p) => p.id === id).positions.join("/")));
  const { held, keep, starts } = planReuse({ spots, players });
  it("lock the 25, give up the 26.5, and start the bench center in that spot tonight", () => {
    expect([...keep]).toEqual(["1713"]);
    expect(held.get("1713").lock).toBe(true);
    expect(held.get("2259")).toMatchObject({ lock: false, by: { playerId: "2136", at: T0 }, returns: true });
    expect(starts).toEqual([{ playerId: "2136", index: 3, at: T0, date: "2026-12-29" }]);
  });
  it("the locked 25 never takes the bench center from the other spot", () => {
    expect(held.get("1713").by?.playerId).not.toBe("2136");
    expect(held.get("2259").takers.map((t) => t.playerId)).toEqual(["2136", "4862"]);
  });
  it("the injured and the low scorer set no deadline", () => {
    expect(reasonOf(held.get("2259"), "4762")).toBe("out");
    expect(held.get("2259").takers.some((t) => t.playerId === "4922")).toBe(false);
  });
  it("prices the evening in a few milliseconds", () => {
    const t = performance.now();
    for (let i = 0; i < 20; i++) planReuse({ spots, players });
    expect((performance.now() - t) / 20).toBeLessThan(40);
  });
});

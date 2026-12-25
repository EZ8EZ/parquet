import { describe, expect, it } from "vitest";
import { resolveSeasonSlots, slotBefore, weekGames } from "./banked.js";
import { easternDay, exitOf, lead, startWeekOf, stintBanked, trackTrade, trackTrades, tradeSides, weekAtTime } from "./track.js";
import { assetStatus, coverageText, leadText, lineView, runningTotals, seasonsOf, signedPts, weekRows, weekSpans } from "./view.js";
import { SORTS, gotShort, heightOf, sortTrades } from "./board.js";
import { aboutOne, listOn, tradeLine } from "./line.js";
import { baseAtRank, pickValue } from "../valuation/index.js";
import { loadTradeTracker } from "./source.js";
import { fixtureTruth } from "./fixture.js";
import { getLeagueHistory } from "../history.js";

const S = "2026";
// one game row in the normalized log shape
const g = (week, date, fp, { sp = 1800, complete = true } = {}) => ({ season: S, week, date, sp, fp, complete });
const ms = (iso) => Date.parse(iso);

describe("what one slot banked (banked.js)", () => {
  const log = [g(5, "2026-11-17", 20), g(5, "2026-11-19", 31), g(5, "2026-11-22", 12)];
  const live = (takenAt, points = [31], certified = false) => ({ takenAt, certified, byRoster: new Map([[3, { starters: ["p"], points }]]) });

  it("takes the copy when all his games were over before it was taken (D157)", () => {
    // the last game, Nov 22, counts as over at 09:00 UTC Nov 23
    expect(slotBefore({ season: S, week: 5, rosterId: 3, pid: "p", live: live(ms("2026-11-23T10:00Z")), log })).toEqual({ state: "known", banked: 31, how: "copy" });
    const early = slotBefore({ season: S, week: 5, rosterId: 3, pid: "p", live: live(ms("2026-11-23T02:00Z")), log });
    expect(early.state).toBe("unknown");
    expect(early.reason).toBe("slot not final in the copy");
  });

  it("counts every slot of a certified copy", () => {
    expect(slotBefore({ season: S, week: 5, rosterId: 3, pid: "p", live: live(ms("2026-11-20T00:00Z"), [12], true), log }).banked).toBe(12);
  });

  it("banks 0 with no games, the one score with one game, and says unknown otherwise", () => {
    expect(slotBefore({ season: S, week: 5, rosterId: 3, pid: "p", live: null, log: [g(5, "2026-11-17", 0, { sp: 0 })] })).toEqual({ state: "known", banked: 0, how: "no games" });
    expect(slotBefore({ season: S, week: 5, rosterId: 3, pid: "p", live: null, log: [g(5, "2026-11-17", 14.5)] })).toEqual({ state: "known", banked: 14.5, how: "one game" });
    expect(slotBefore({ season: S, week: 5, rosterId: 3, pid: "p", live: null, log: [g(5, "2026-11-17", 10), g(5, "2026-11-19", 10)] }).banked).toBe(10);
    expect(slotBefore({ season: S, week: 5, rosterId: 3, pid: "p", live: null, log }).reason).toBe("no copy of the week");
    expect(slotBefore({ season: S, week: 5, rosterId: 3, pid: "p", live: null, log: null }).reason).toBe("log unread");
    expect(slotBefore({ season: S, week: 5, rosterId: 3, pid: "p", live: null, log: [g(5, "2026-11-17", 9, { complete: false })] }).reason).toBe("game not final");
    expect(weekGames([g(5, "2026-11-17", 9, { complete: false })], S, 5)).toBeNull();
  });

  it("fills the one unknown slot of a span from the official total, only when it equals one of his games", () => {
    const logs = new Map([
      ["a", [g(1, "2026-10-21", 10)]],
      ["b", [g(1, "2026-10-21", 7), g(1, "2026-10-23", 15)]],
    ]);
    const weeks = new Map([[1, { starters: new Map([[3, ["a", "b"]]]), live: null }]]);
    const ok = resolveSeasonSlots({ season: S, weeks, logs, runs: [{ from: 1, to: 1 }], officialOf: () => 25 });
    expect(ok.slot(1, 3, "b")).toMatchObject({ state: "known", banked: 15, how: "official" });
    expect(ok.checks[0]).toMatchObject({ ok: true, filled: 15 });
    // 10 + 11 is no game of his: both drop to unknown rather than guess
    const off = resolveSeasonSlots({ season: S, weeks, logs, runs: [{ from: 1, to: 1 }], officialOf: () => 21 });
    expect(off.slot(1, 3, "b").state).toBe("unknown");
    expect(off.slot(1, 3, "a")).toMatchObject({ state: "unknown", reason: "does not add up to the official total" });
  });

  it("drops a span's derived slots when everything is known but does not add up", () => {
    const logs = new Map([
      ["a", [g(1, "2026-10-21", 10)]],
      ["b", [g(1, "2026-10-21", 15)]],
      ["z", [g(1, "2026-10-21", 0, { sp: 0 })]],
    ]);
    const weeks = new Map([[1, { starters: new Map([[3, ["a", "b", "z"]]]), live: null }]]);
    const r = resolveSeasonSlots({ season: S, weeks, logs, runs: [{ from: 1, to: 1 }], officialOf: () => 30 });
    expect(r.checks[0]).toMatchObject({ ok: false, sum: 25 });
    expect(r.slot(1, 3, "a").state).toBe("unknown");
    expect(r.slot(1, 3, "z")).toMatchObject({ state: "known", banked: 0 }); // no games stays known
    const fine = resolveSeasonSlots({ season: S, weeks, logs, runs: [{ from: 1, to: 1 }], officialOf: () => 25 });
    expect(fine.slot(1, 3, "a").banked).toBe(10);
  });

  it("returns null for a bench player and unknown for an unread week", () => {
    const weeks = new Map([[1, { starters: new Map([[3, ["a"]]]), live: null }]]);
    const r = resolveSeasonSlots({ season: S, weeks, logs: new Map(), runs: [] });
    expect(r.slot(1, 3, "q")).toBeNull();
    expect(r.slot(2, 3, "a")).toMatchObject({ state: "unknown", reason: "week unread" });
  });
});

describe("counting a trade (track.js)", () => {
  const weekStart = new Map([
    [1, "2026-10-20"],
    [2, "2026-10-26"],
    [3, "2026-11-02"],
    [4, "2026-11-09"],
  ]);

  it("starts the week of an offseason trade, the next week otherwise", () => {
    expect(startWeekOf(ms("2026-07-01T16:00Z"), 1, weekStart)).toBe(1);
    // Oct 20 8:15 PM Eastern is on week 1's first game day: counts from week 2
    expect(easternDay(ms("2026-10-21T00:15Z"))).toBe("2026-10-20");
    expect(startWeekOf(ms("2026-10-21T00:15Z"), 1, weekStart)).toBe(2);
    expect(startWeekOf(ms("2026-10-28T00:00Z"), 2, weekStart)).toBe(3);
    expect(weekAtTime(ms("2026-09-21T00:00Z"), weekStart)).toBe(1);
    expect(weekAtTime(ms("2026-10-27T15:00Z"), weekStart)).toBe(3);
  });

  it("stops at the first later move that drops him from the receiving roster", () => {
    const txs = [
      { transactionId: "x1", type: "waiver", status: "complete", week: 3, statusUpdated: 300, drops: { p: 4 } },
      { transactionId: "x2", type: "trade", status: "complete", week: 2, statusUpdated: 200, drops: { p: 3 } },
      { transactionId: "x3", type: "trade", status: "failed", week: 1, statusUpdated: 150, drops: { p: 3 } },
    ];
    expect(exitOf(txs, "p", 3, 100)).toMatchObject({ week: 2, type: "trade", transactionId: "x2" });
    expect(exitOf(txs, "p", 3, 250)).toBeNull();
  });

  it("counts bench as 0 and keeps unknown weeks out of the total", () => {
    const slot = (w) => (w === 1 ? null : w === 2 ? { state: "known", banked: 12.5, how: "copy" } : { state: "unknown", reason: "slot not final in the copy" });
    expect(stintBanked({ pid: "p", rosterId: 3, from: 1, to: 3, slot })).toEqual({
      total: 12.5,
      unknown: 1,
      weeks: [
        { week: 1, banked: 0, how: "bench" },
        { week: 2, banked: 12.5, how: "copy" },
        { week: 3, banked: null, how: null, reason: "slot not final in the copy" },
      ],
    });
  });

  it("lists each party and what it received, picks included", () => {
    const t = { rosterIds: [9, 3], adds: { p1: 9, p2: 3 }, draftPicks: [{ season: 2027, round: 1, rosterId: 5, ownerId: 3 }] };
    expect(tradeSides(t)).toEqual([
      { rosterId: 3, players: ["p2"], picks: [{ season: "2027", round: 1, originalRoster: 5 }] },
      { rosterId: 9, players: ["p1"], picks: [] },
    ]);
  });

  // a two-team trade: roster 3 gets player A and a pick it drafts with, roster 9 gets player B
  const banked = {
    "3|A": { 2: 10, 3: 20, 4: 5 },
    "9|B": { 2: 30, 3: null, 4: 1 },
    "3|D": { 3: 7, 4: 8 },
  };
  const slot = (w, rid, pid) => {
    const m = banked[`${rid}|${pid}`];
    if (!m || !(w in m)) return null;
    return m[w] == null ? { state: "unknown", reason: "slot not final in the copy" } : { state: "known", banked: m[w], how: "copy" };
  };
  const trade = { transactionId: "t1", type: "trade", status: "complete", season: S, week: 1, statusUpdated: ms("2026-10-21T00:15Z"), rosterIds: [3, 9], adds: { A: 3, B: 9 }, draftPicks: [{ season: 2026, round: 1, rosterId: 5, ownerId: 3 }] };
  const ctx = (over = {}) => ({
    season: S,
    finished: [1, 2, 3, 4],
    weekStart,
    slot,
    transactions: [trade],
    pickNow: () => ({ playerId: "D", label: "2026 1st" }),
    pickPlayer: () => ({ resolved: true, playerId: "D", usedBy: 3, at: ms("2026-10-27T15:00Z") }),
    nameOf: (rid) => `Team ${rid}`,
    playerName: (pid) => `Player ${pid}`,
    spent: () => true,
    ...over,
  });

  it("decides who is ahead on banked over the weeks every player is known", () => {
    const row = trackTrade(trade, ctx());
    expect(row.startWeek).toBe(2);
    expect(row.weeks).toEqual([2, 3, 4]);
    expect(row.coverage).toEqual({ covered: 2, total: 3, weeks: [2, 4] });
    const [s3, s9] = row.sides;
    // week 2: 10 vs 30; week 4: 5 + 8 vs 1 (the drafted player counts from week 3)
    expect(s3.bankedCovered).toBe(23);
    expect(s9.bankedCovered).toBe(31);
    expect(s3.bankedKnown).toBe(50);
    expect(row.leader).toEqual({ rosterId: 9, by: 8 });
    expect(s3.assets[1]).toMatchObject({ kind: "pick", pickState: "player", playerId: "D" });
    expect(s3.assets[1].banked.weeks.map((x) => x.week)).toEqual([3, 4]);
  });

  it("banks nothing for a pick still a pick or one that moved on", () => {
    const pending = trackTrade(trade, ctx({ pickPlayer: () => null, pickNow: () => ({ label: "2026 1st" }) }));
    expect(pending.sides[0].assets[1]).toMatchObject({ pickState: "pending", banked: { total: 0, weeks: [], unknown: 0 } });
    const moved = trackTrade(trade, ctx({ pickPlayer: () => ({ resolved: true, playerId: "D", usedBy: 7, at: 1 }) }));
    expect(moved.sides[0].assets[1].pickState).toBe("moved");
    expect(moved.sides[0].bankedCovered).toBe(15);
  });

  it("does not count a past season's trade, and sorts newest first", () => {
    const old = { ...trade, transactionId: "t0", season: "2025", statusUpdated: 5 };
    const rows = trackTrades([old, trade, { ...trade, transactionId: "w", type: "waiver" }], ctx());
    expect(rows.map((r) => r.id)).toEqual(["t1", "t0"]);
    expect(rows[1]).toMatchObject({ counted: false, leader: null, coverage: { covered: 0, total: 0 } });
    expect(rows[1].sides[0].bankedCovered).toBeNull();
  });

  it("calls a tie level, not a lead", () => {
    expect(lead([[3, 10], [9, 10]])).toEqual({ rosterId: null, by: 0 });
    expect(lead([[3, 4], [9, 10.25]])).toEqual({ rosterId: 9, by: 6.3 });
  });
});

describe("the words (view.js)", () => {
  const row = {
    counted: true,
    season: S,
    sides: [
      { rosterId: 3, name: "Team 3", assets: [{ kind: "player", name: "A", banked: { weeks: [{ week: 2, banked: 10 }, { week: 3, banked: null }] } }], bankedCovered: 10 },
      { rosterId: 9, name: "Team 9", assets: [{ kind: "player", name: "B", banked: { weeks: [{ week: 2, banked: 30 }, { week: 3, banked: 4 }] } }], bankedCovered: 30 },
    ],
    perWeek: [
      { week: 2, covered: true, bySide: new Map([[3, 10], [9, 30]]) },
      { week: 3, covered: false, bySide: new Map([[3, 0], [9, 4]]) },
    ],
    coverage: { covered: 1, total: 2, weeks: [2] },
    leader: { rosterId: 9, by: 20 },
  };

  it("prints the lead and coverage plainly", () => {
    expect(leadText(row)).toBe("Team 9 ahead by 20.0 banked");
    expect(coverageText(row, S)).toBe("Banked counted for 1 of 2 weeks since the trade");
    expect(coverageText({ ...row, coverage: { covered: 2, total: 2 } }, S)).toBe("Banked counted for all 2 weeks since the trade");
    expect(coverageText({ ...row, counted: false }, S)).toBe("Banked not counted for trades before 2026-27");
    expect(leadText({ ...row, leader: { rosterId: null, by: 0 } })).toBe("Level on banked");
    expect(leadText({ ...row, coverage: { covered: 0, total: 2, weeks: [] } })).toBeNull();
  });

  it("marks an unknown week with ? and keeps it out of the running total", () => {
    const w = weekRows(row);
    expect(w[1].cells.map((c) => c.text)).toEqual(["?", "4.0"]);
    expect(runningTotals(row).map((r) => [r.week, r.totals.get(9)])).toEqual([[2, 30]]);
  });

  it("names spans of weeks, short lists and pick states", () => {
    expect(weekSpans([1, 2, 3, 5])).toBe("weeks 1-3 and 5");
    expect(weekSpans([4])).toBe("week 4");
    expect(signedPts(-12)).toBe("−12.0");
    expect(signedPts(84)).toBe("+84.0");
    expect(weekSpans([1, 3, 5, 6])).toBe("weeks 1, 3 and 5-6");
    const got = ["a", "b", "c", "d", "e"].map((name) => ({ name, became: null }));
    expect(gotShort({ got })).toBe("a, b, c +2");
    expect(gotShort({ got: [{ name: "2024 1st", became: "D" }] })).toBe("D");
    expect(assetStatus({ kind: "pick", pickState: "pending", spent: false })).toBe("Pick, not yet a player");
    expect(assetStatus({ kind: "pick", pickState: "moved", playerId: "D", name: "D" })).toBe("Pick moved on before the draft; became D");
    expect(assetStatus({ kind: "player", exit: { type: "waiver", week: 4 }, banked: {} })).toBe("Dropped in W4");
  });

  it("offers the seasons newest first", () => {
    expect(seasonsOf([{ season: "2025" }, { season: "2026" }, { season: "2025" }])).toEqual(["2026", "2025"]);
  });
});

describe("who is ahead, then and since (line.js)", () => {
  const ids = (n, pre) => Array.from({ length: n }, (_, i) => `${pre}${i}`);
  // A is 10th in 2023, 40th in 2024, 100th in 2025, 1st today; B the reverse
  const listOf = (at) => {
    const l = ids(120, "x");
    for (const [pid, rank] of Object.entries(at)) l.splice(rank - 1, 0, pid);
    return l;
  };
  const past = { 2022: listOf({ A: 60, B: 5 }), 2023: listOf({ A: 10, B: 50 }), 2024: listOf({ A: 40, B: 41 }), 2025: listOf({ B: 3, A: 100 }) };
  const now = listOf({ A: 1, B: 90 });
  const ctx = (over = {}) => ({ season: S, teams: 14, past, now, weeks: [], pickPlayer: () => null, spent: () => false, playerName: (p) => `P${p}`, pickLabel: (p) => `${p.season} 1st`, ...over });
  const swap = { transactionId: "s", season: "2023", type: "trade", statusUpdated: ms("2023-11-01T00:00Z"), rosterIds: [1, 2], adds: { A: 1, B: 2 }, drops: { A: 2, B: 1 }, draftPicks: [] };

  it("prices each season off that season's list, and flips when the lead does", () => {
    const l = tradeLine(swap, ctx());
    expect(l.points.map((p) => p.key)).toEqual(["then", "2024", "2025", "now"]);
    const one = l.sides.find((s) => s.rosterId === 1).net;
    expect(one[0]).toBe(Math.round(baseAtRank(10)) - Math.round(baseAtRank(50)));
    expect(one[2]).toBeLessThan(0);
    expect(one[3]).toBeGreaterThan(0);
    expect(l.then.rosterId).toBe(1);
    expect(l.flipped).toBe(false); // back in front today, whatever happened between
    expect(tradeLine(swap, ctx({ now: listOf({ B: 1, A: 90 }) })).flipped).toBe(true);
    expect(l.swing).toEqual({ rosterId: 1, by: one[3] - one[0] });
    expect(l.size).toBe(Math.round(baseAtRank(10)) + Math.round(baseAtRank(50)));
  });

  it("nets add to zero with three teams, and each counts what it gave", () => {
    const three = { ...swap, rosterIds: [1, 2, 3], adds: { A: 1, B: 2, x3: 3 }, drops: { A: 2, B: 3, x3: 1 } };
    const l = tradeLine(three, ctx());
    expect(l.sides).toHaveLength(3);
    l.points.forEach((_, i) => expect(l.sides.reduce((s, x) => s + x.net[i], 0)).toBe(0));
    const v = lineView({ id: "s", at: 1, season: "2023", line: l, sides: l.sides.map((s) => ({ rosterId: s.rosterId, name: `T${s.rosterId}`, assets: [] })) }, { playerName: (p) => `P${p}` });
    expect(v.teams).toBe(3);
    expect(v.sides.map((s) => s.net.at(-1))).toEqual([...v.sides.map((s) => s.net.at(-1))].sort((a, b) => b - a));
    expect(v.points[0].by).toBe(Math.max(...v.sides.map((s) => s.net[0])));
  });

  it("prices a pick at its round until its draft, then as the player", () => {
    const pick = { ...swap, adds: { A: 1 }, drops: { A: 2 }, draftPicks: [{ season: "2024", round: 1, rosterId: 1, previousOwnerId: 1, ownerId: 2 }] };
    const l = tradeLine(pick, ctx({ pickPlayer: () => ({ playerId: "B", at: ms("2024-09-06T00:00Z") }) }));
    const a = l.assets.find((x) => x.kind === "pick");
    expect(a.values).toEqual([Math.round(pickValue(1, 1, { teams: 14, season: "2024" })), Math.round(baseAtRank(41)), Math.round(baseAtRank(3)), Math.round(baseAtRank(90))]);
    expect(a.became).toBe("PB");
  });

  it("prices a pick traded mid-draft as a pick, whoever it became later", () => {
    const mid = { ...swap, season: "2024", statusUpdated: ms("2024-09-10T00:00Z"), adds: {}, drops: {}, draftPicks: [{ season: "2024", round: 1, rosterId: 1, previousOwnerId: 1, ownerId: 2 }] };
    const l = tradeLine(mid, ctx({ pickPlayer: () => ({ playerId: "B", at: ms("2024-09-06T00:00Z") }) }));
    expect(l.assets[0].values.slice(0, 2)).toEqual([Math.round(pickValue(1, 0, { teams: 14, season: "2024" })), Math.round(baseAtRank(3))]);
  });

  it("leaves out a season a hurt player has no price in, but keeps a player who never had one at nothing", () => {
    const hurt = tradeLine(swap, ctx({ past: { ...past, 2025: listOf({ B: 3 }) } }));
    expect(hurt.points.map((p) => p.key)).toEqual(["then", "2024", "now"]);
    expect(hurt.skipped).toEqual([{ season: 2025, name: "PA" }]);
    const nobody = tradeLine({ ...swap, adds: { A: 1, new: 2 }, drops: { A: 2, new: 1 } }, ctx({ now: listOf({ A: 1, new: 9 }) }));
    expect(nobody.skipped).toEqual([]);
    expect(nobody.assets.find((a) => a.name === "Pnew").values[0]).toBe(0);
  });

  it("keeps a saved week's price once the season is over", () => {
    const t = { ...swap, statusUpdated: ms("2023-11-01T12:00Z") };
    const l = tradeLine(t, ctx({ weeks: [{ season: "2023", day: "2023-10-30", ids: past[2024] }] }));
    expect(l.points[0]).toMatchObject({ key: "then", dated: true });
    expect(l.assets.find((a) => a.name === "PA").values[0]).toBe(Math.round(baseAtRank(40)));
    expect(tradeLine(t, ctx()).points[0].dated).toBe(false);
  });

  it("has no trade-day price for this season until a week was saved before the trade", () => {
    const t = { ...swap, season: S, statusUpdated: ms("2026-12-20T12:00Z") };
    const none = tradeLine(t, ctx({ weeks: [{ day: "2026-12-25", ids: now }] }));
    expect(none).toMatchObject({ hasThen: false, then: null, swing: null, flipped: false });
    expect(none.points).toHaveLength(1);
    expect(tradeLine(t, ctx({ weeks: [{ day: "2026-12-14", ids: past[2025] }] })).hasThen).toBe(true);
    expect(listOn([{ day: "2026-12-01" }], ms("2026-12-20T12:00Z"))).toBeNull(); // too old
  });

  it("calls a gap of a few points even", () => {
    const small = tradeLine({ ...swap, adds: { x80: 1, x81: 2 }, drops: { x80: 2, x81: 1 } }, ctx());
    expect(small.now.rosterId).toBeNull();
    expect(small.flipped).toBe(false);
  });

  it("orders by each measure and leaves out what an order cannot place", () => {
    const row = (id, at, n, t, swing, size) => ({ id, at, line: { now: { by: n }, then: t == null ? null : { by: t }, swing: swing && { by: swing }, size } });
    const rows = [row("a", 1, 5, 9, 14, 20), row("b", 2, 7, 1, 6, 40), row("c", 3, 6, null, null, 30)];
    const order = (k) => sortTrades(rows, k).map((r) => r.id).join("");
    expect(SORTS.map((s) => [s.key, order(s.key)])).toEqual([["now", "bca"], ["then", "ab"], ["swing", "ab"], ["size", "bca"], ["new", "cba"]]);
  });

  it("names a player worth about the gap, never one in the trade, and draws even at the middle", () => {
    expect(aboutOne(baseAtRank(20), now, (p) => `P${p}`)).toBe(`P${now[19]}`);
    expect(aboutOne(baseAtRank(20), now, (p) => `P${p}`, new Set([now[19]]))).not.toBe(`P${now[19]}`);
    expect(aboutOne(5, now, (p) => p)).toBeNull();
    expect(aboutOne(baseAtRank(1) * 2, now, (p) => p)).toBeNull();
    expect([heightOf(0, 100), heightOf(100, 100), heightOf(-100, 100)]).toEqual([50, 96, 4]);
  });
});

describe("the sample league end to end", () => {
  const VERDICT = /\b(won|win|wins|winner|winners|lost|loses|loser|losers|fleeced|robbed|steal|should|grade|graded|mistake|great|poor|bad|good|best|worst|lopsided)\b/i;

  it("banks each known slot at the league's truth, never Sleeper's recomputed score", async () => {
    const h = await getLeagueHistory({ meRosterId: 1 });
    const d = await loadTradeTracker(h);
    expect(d.status).toBe("ok");
    expect(d.sample).toBe(true);
    expect(d.gaps).toEqual([]);
    const counted = d.rows.filter((r) => r.counted);
    expect(counted.length).toBeGreaterThan(3);
    let known = 0;
    let unknown = 0;
    for (const r of counted) {
      for (const s of r.sides) {
        for (const a of s.assets) {
          for (const x of a.banked?.weeks || []) {
            if (x.banked == null) {
              unknown++;
              continue;
            }
            known++;
            if (x.how === "bench") expect(x.banked).toBe(0);
            else expect(x.banked, `${r.id} ${a.playerId} week ${x.week} (${x.how})`).toBeCloseTo(fixtureTruth(h, a.playerId, x.week), 2);
          }
        }
      }
      // the lead rests on counted weeks only, and they hold no unknown
      for (const w of r.perWeek.filter((p) => p.covered)) {
        for (const s of r.sides) for (const a of s.assets) expect(a.banked?.weeks.find((x) => x.week === w.week)?.banked).not.toBeNull();
      }
    }
    expect(known).toBeGreaterThan(20);
    expect(unknown).toBeGreaterThan(0); // the sample keeps some slots open, as the real league does
    // the official totals were used: at least one span was checked
    expect(d.checks.length).toBeGreaterThan(0);
  }, 60_000);

  it("states figures, never verdicts", async () => {
    const h = await getLeagueHistory({ meRosterId: 1 });
    const d = await loadTradeTracker(h);
    // team and player names are the league's own ("Win Now"), so they are blanked before the check
    const names = new Set(d.rows.flatMap((r) => r.sides.flatMap((s) => [s.name, ...s.assets.map((a) => a.name)])).filter(Boolean));
    const blank = (text) => [...names].sort((a, b) => b.length - a.length).reduce((t, n) => t.split(n).join("NAME"), text);
    const words = d.rows.flatMap((r) => [leadText(r), coverageText(r, d.season), ...r.sides.flatMap((s) => s.assets.map(assetStatus))]).filter(Boolean);
    expect(words.length).toBeGreaterThan(20);
    for (const w of words) expect(blank(w)).not.toMatch(VERDICT);
  }, 60_000);
});

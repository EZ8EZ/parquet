import { describe, expect, it } from "vitest";
import { buildWeekDesk } from "./index.js";
import { FIXTURE_LEAGUE_ID, FIXTURE_NOW, fixtureFetchJson } from "./fixture.js";
import { SUB_MIN_GAIN, weekPlan } from "./weekPlan.js";

const desk = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson: fixtureFetchJson, now: FIXTURE_NOW });
const game = (date, day, opponent) => ({ date, day, opponent, away: false, status: "pre_game" });
const card = (id, over = {}) => ({ playerId: id, name: `Al ${id}`, role: "starter", banked: 20, lockState: { state: "unknown_until_next_tip" }, weekGames: [game("2026-12-25", "Fri", "NYK"), game("2026-12-27", "Sun", "ATL")], lockLines: [{ date: "2026-12-25", line: 21.4, after: 1 }, { date: "2026-12-27", line: null, after: 0 }], ...over });
const board = (cards, over = {}) => ({ status: "in_season", today: "2026-12-25", cards, slots: cards.filter((c) => c.role === "starter").map((c, index) => ({ index, label: "PG", playerId: c.playerId })), slotBench: {}, ...over });

describe("weekPlan (D264)", () => {
  it("keeps every slot in lineup order, and only the nights left", () => {
    const p = weekPlan(desk);
    expect(p.rows.map((r) => r.slot)).toEqual(desk.slots.map((s) => s.label));
    expect(p.rows.length + p.bench.length).toBeGreaterThanOrEqual(desk.cards.length);
    for (const n of p.nights) expect(n.date >= desk.today).toBe(true);
    for (const r of [...p.rows, ...p.bench]) expect(r.cells).toHaveLength(p.nights.length);
  });
  it("shows the score worth locking at, and marks his last game", () => {
    const [r] = weekPlan(board([card("A")])).rows;
    expect(r.cells[0].line).toMatch(/^21(\.4)?\+$/);
    expect(r.cells[1]).toMatchObject({ last: true, line: null });
  });
  it("an Out listing takes off his next game only, and nobody counts him that night", () => {
    const p = weekPlan(board([card("A", { injury: { status: "Out" } }), card("B")]));
    expect(p.rows[0].cells.map((c) => c.out)).toEqual([true, false]);
    expect(p.nights.map((n) => n.playing)).toEqual([1, 2]);
  });
  it("a questionable player still counts", () => {
    expect(weekPlan(board([card("A", { injury: { status: "Questionable" } })])).nights[0].playing).toBe(1);
  });
  it("a locked slot has no games that matter: no line, not counted", () => {
    const p = weekPlan(board([card("A", { lockState: { state: "locked" } })]));
    expect(p.rows[0].cells[0].line).toBeNull();
    expect(p.nights[0].playing).toBe(0);
  });
  it("names a bench player once, at the slot he helps most, never when he is out or barely better", () => {
    const opt = (playerId, vsOccupant, over = {}) => ({ playerId, name: `Al ${playerId}`, vsOccupant, status: null, elsewhere: null, ...over });
    const p = weekPlan(board([card("A"), card("B"), card("C", { role: "bench" })], { slotBench: { 0: { options: [opt("C", 5), opt("D", 9, { status: "Out" })] }, 1: { options: [opt("C", 8), opt("E", SUB_MIN_GAIN - 0.1)] } } }));
    expect(p.rows.map((r) => r.sub?.name ?? null)).toEqual([null, "C"]);
  });
  it("a slot with its own call names that call's player, or nobody, never a second answer", () => {
    const opt = (playerId, vsOccupant) => ({ playerId, name: `Al ${playerId}`, vsOccupant, status: null, elsewhere: null });
    const slotBench = { 0: { options: [opt("C", 9)] }, 1: { options: [opt("C", 8), opt("D", 4)] } };
    const by = { playerId: "C", name: "Al C", at: "2026-12-25T19:00:00-05:00" };
    const names = (reuse) => weekPlan(board([card("A", { reuse }), card("B"), card("C", { role: "bench" })], { slotBench })).rows.map((r) => r.sub?.name ?? null);
    expect(names({ verdict: "reuse", gain: 1.6, by, takers: [{ playerId: "D", name: "Al D" }, by] })).toEqual(["C", "D"]);
    expect(names({ verdict: "lock", gain: -2, by, takers: [by] })).toEqual([null, "C"]);
    expect(names({ verdict: "wait", gain: 0, takers: [] })).toEqual([null, "C"]);
    expect(names(null)).toEqual(["C", "D"]);
  });
  it("is null outside a week", () => {
    expect(weekPlan({ status: "offseason", cards: [] })).toBeNull();
  });
});

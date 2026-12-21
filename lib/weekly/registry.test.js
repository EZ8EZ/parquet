import { describe, expect, it } from "vitest";
import { WEEKLY, jobsToRun, lastFinishedWeek, weeklyStatus } from "./registry.js";

const state = { week: 9, season: "2026", season_type: "regular" };
const nowMs = Date.parse("2026-12-15T06:00:00Z");
const weekStartMs = Date.parse("2026-12-14T09:00:00Z");

describe("weekly registry (D239)", () => {
  it("lists each weekly artifact once, with the job that writes it and who reads it", () => {
    const ids = WEEKLY.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of WEEKLY) {
      expect(e.workflow, e.id).toMatch(/\.yml$/);
      expect(e.pages.length, e.id).toBeGreaterThan(0);
      expect(e.dueHours, e.id).toBeGreaterThanOrEqual(0);
      for (const n of e.needs) expect(ids, `${e.id} needs ${n}`).toContain(n);
    }
  });
  it("reads the last finished week from Sleeper's state, and none off season", () => {
    expect(lastFinishedWeek(state)).toBe(8);
    expect(lastFinishedWeek({ ...state, season_type: "off" })).toBeNull();
  });
  it("flags what is behind the last finished week (the 15 Dec state: odds and max PF still on week 7)", () => {
    const rows = weeklyStatus({
      state,
      nowMs,
      weekStartMs,
      inputs: {
        history: { doc: { weeks: { 7: {}, 8: {} } } },
        standings: { files: ["20261207T084614Z.json", "20261214T105753Z.json", "by-games.json"] },
        maxpf: { doc: { seasons: { 2026: { weeks: { 6: [], 7: [] } } } } },
        odds: { doc: { afterWeek: 7 } },
        numbers: { doc: { asOf: "2026-12-14" } },
        calls: { files: ["week-08", "week-09"] },
      },
    });
    const by = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(by.history).toMatchObject({ have: 8, want: 8, fresh: true });
    expect(by.standings.fresh).toBe(true);
    expect(by.maxpf).toMatchObject({ have: 7, want: 8, fresh: false });
    expect(by.odds).toMatchObject({ have: 7, want: 8, fresh: false });
    expect(by.numbers.fresh).toBe(true);
    expect(by.calls).toMatchObject({ have: "week-09", fresh: true });
    expect(jobsToRun(rows)).toEqual(["maxpf.yml", "reprice-odds.yml"]);
  });
  it("counts a standings copy that settled the week before 09:00 UTC (the 21 Dec state, D246)", () => {
    const st = { week: 10, season: "2026", season_type: "regular" };
    const at = { nowMs: Date.parse("2026-12-21T15:00:00Z"), weekStartMs: Date.parse("2026-12-21T09:00:00Z") };
    const files = ["20261214T105753Z.json", "20261221T084609Z.json", "by-games.json"];
    const settled = weeklyStatus({ state: st, ...at, inputs: { standings: { files, doc: { 6: [], 7: [], 8: [], 9: [] } } } });
    expect(settled.find((r) => r.id === "standings").fresh).toBe(true);
    // without a copy showing 9 games played, an 08:46 copy is last week's and the jobs that need it wait
    const stale = weeklyStatus({ state: st, ...at, inputs: { standings: { files, doc: { 6: [], 7: [], 8: [] } } } });
    expect(stale.find((r) => r.id === "standings").fresh).toBe(false);
    expect(stale.find((r) => r.id === "odds").blocked).toContain("standings");
  });
  it("marks a missing file as stale, and never re-runs a job that is running or just ran", () => {
    const rows = weeklyStatus({ state, nowMs, weekStartMs, inputs: {} });
    expect(rows.every((r) => r.id === "numbers" || !r.fresh)).toBe(true);
    expect(rows.find((r) => r.id === "odds").missing).toBe(true);
    const recent = [
      { workflow: "reprice-odds.yml", status: "in_progress", ageMin: 3 },
      { workflow: "maxpf.yml", status: "completed", ageMin: 30 },
      { workflow: "history.yml", status: "completed", ageMin: 600 },
    ];
    const jobs = jobsToRun(rows, recent);
    expect(jobs).not.toContain("reprice-odds.yml");
    expect(jobs).not.toContain("maxpf.yml");
    expect(jobs).toContain("history.yml");
    expect(new Set(jobs).size).toBe(jobs.length);
  });
  it("waits for each job's own schedule before calling a gap a miss, and holds a job whose input is behind", () => {
    const inputs = { history: { doc: { weeks: { 7: {} } } }, standings: { files: ["20261207T084614Z.json"] }, maxpf: { doc: { seasons: { 2026: { weeks: { 7: [] } } } } }, odds: { doc: { afterWeek: 7 } }, numbers: { doc: { asOf: "2026-12-14" } }, calls: { files: ["week-09"] } };
    // Monday 10:00 UTC: an hour after the rollover, nothing is due yet
    const early = weeklyStatus({ state, inputs, nowMs: weekStartMs + 3_600_000, weekStartMs });
    expect(early.filter((r) => !r.fresh).every((r) => !r.due)).toBe(true);
    expect(jobsToRun(early)).toEqual([]);
    // Tuesday: history is late and re-run; odds and max PF wait for the standings copy
    const late = weeklyStatus({ state, inputs, nowMs: weekStartMs + 24 * 3_600_000, weekStartMs });
    const by = Object.fromEntries(late.map((r) => [r.id, r]));
    expect(by.odds.blocked).toEqual(["standings"]);
    expect(by.maxpf.blocked).toEqual(["standings"]);
    expect(jobsToRun(late)).toEqual(["history.yml", "snapshot-lineups.yml"]);
  });
  it("calls everything fresh off season (nothing to roll over)", () => {
    expect(weeklyStatus({ state: { season_type: "off" }, nowMs }).every((r) => r.fresh && !r.missing)).toBe(true);
  });
});

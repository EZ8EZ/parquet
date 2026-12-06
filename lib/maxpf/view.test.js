import { describe, expect, it } from "vitest";
import { maxPfWeek, maxPfWeeks } from "./index.js";
import { dateLabel, maxPfView, seasonLabel } from "./view.js";
import { TRUE_MAX_PF } from "./trueMaxPf.data.js";

describe("the public max PF page's view (D182)", () => {
  it("defaults to the newest season and its latest week", () => {
    const v = maxPfView(TRUE_MAX_PF, {});
    const newest = Object.keys(TRUE_MAX_PF.seasons).sort().at(-1);
    expect(v.season).toBe(newest);
    expect(v.week.week).toBe(Math.max(...Object.keys(TRUE_MAX_PF.seasons[newest].weeks).map(Number)));
    expect(v.seasonPicks.map((p) => p.label).at(-1)).toBe("2022-23"); // newest first
    expect(v.seasonPicks.filter((p) => p.on)).toHaveLength(1);
    expect(v.genesisLabel).toBe("2022-23");
  });

  it("opens the season and week asked for, splits playoff weeks, and ignores a bad ask", () => {
    const v = maxPfView(TRUE_MAX_PF, { season: "2023", week: "5" });
    expect(v.season).toBe("2023");
    expect(v.week.week).toBe(5);
    expect(v.weekPicks.regular).toHaveLength(20);
    expect(v.weekPicks.after.map((p) => p.label)).toEqual(["21", "22", "23"]);
    expect(v.weekPicks.regular[4]).toMatchObject({ on: true, href: "/max-pf?season=2023&week=5" });
    expect(maxPfView(TRUE_MAX_PF, { season: "1999", week: "x" }).season).toBe(v.seasonPicks[0].label.slice(0, 4));
  });

  it("a week's rows carry team names, banked or null, and when the week was written", () => {
    const w = maxPfWeek("2026", 6, TRUE_MAX_PF);
    expect(w.rows).toHaveLength(14);
    expect(w.written).toBe("2026-11-30");
    for (const r of w.rows) {
      expect(typeof r.team).toBe("string");
      expect(r.trueMax).toBeGreaterThanOrEqual(r.starterMax);
    }
    expect(w.rows.find((r) => r.rosterId === 6).actual).toBe(165.5); // the official total (D159)
    expect(maxPfWeek("2026", 99, TRUE_MAX_PF)).toBeNull();
    expect(maxPfWeeks("2022", TRUE_MAX_PF).regular).toHaveLength(17);
  });

  it("fills this season's banked total only from official points covering every week in the record", () => {
    const cur = Object.keys(TRUE_MAX_PF.seasons).sort().at(-1);
    const live = new Map(Object.keys(TRUE_MAX_PF.seasons[cur].owners).map((rid) => [Number(rid), 1000]));
    const v = maxPfView(TRUE_MAX_PF, {}, { liveActual: live });
    expect(v.totals.rows.every((r) => r.actual === 1000)).toBe(true);
    expect(maxPfView(TRUE_MAX_PF, {}).totals.rows.every((r) => r.actual == null)).toBe(true);
  });

  it("leads with the season (D185): the week grid is closed unless a week is asked for", () => {
    expect(maxPfView(TRUE_MAX_PF, {}).weeksOpen).toBe(false);
    expect(maxPfView(TRUE_MAX_PF, { season: "2023" }).weeksOpen).toBe(false);
    expect(maxPfView(TRUE_MAX_PF, { season: "2023", week: "5" }).weeksOpen).toBe(true);
    expect(maxPfView(TRUE_MAX_PF, { season: "2023", week: "99" }).weeksOpen).toBe(false);
    expect(maxPfView(TRUE_MAX_PF, { season: "2024" }).totals.rows[0].rank).toBe(1);
  });

  it("marks the viewer by roster id and gives that roster's rank in every season", () => {
    const v = maxPfView(TRUE_MAX_PF, {}, { lensRosterId: 6 });
    expect(v.meRosterId).toBe(6);
    expect(v.trend.map((s) => s.season)).toEqual(Object.keys(TRUE_MAX_PF.seasons).sort());
    expect(v.trend.at(-1).partial).toBe(true);
    expect(v.trendLine).toMatch(/^#\d+( → #\d+){4}$/);
    expect(maxPfView(TRUE_MAX_PF, {}).trend).toBeNull();
    expect(maxPfView(TRUE_MAX_PF, {}, { lensRosterId: 99 }).meRosterId).toBeNull(); // not a roster
  });

  it("labels seasons and dates plainly", () => {
    expect(seasonLabel("2026")).toBe("2026-27");
    expect(seasonLabel("2099")).toBe("2099-00");
    expect(dateLabel("2026-11-30")).toBe("Nov 30, 2026");
    expect(dateLabel(null)).toBeNull();
  });
});

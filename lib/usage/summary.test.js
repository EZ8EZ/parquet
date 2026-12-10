import { describe, expect, it } from "vitest";
import { createThrottle, easternDay, isBot, pageKey, summarizeUsage } from "./summary.js";

describe("pageKey (D223)", () => {
  it("folds public aliases into their page and drops the query", () => {
    expect(pageKey("/")).toBe("/");
    expect(pageKey("/lockin?tab=players")).toBe("/");
    expect(pageKey("/awards")).toBe("/recap");
    expect(pageKey("/odds/")).toBe("/odds");
  });
  it("collapses ids so a player or manager page is one row", () => {
    expect(pageKey("/managers/123456789012")).toBe("/managers/:id");
    expect(pageKey("/trade/finder")).toBe("/trade/finder");
    expect(pageKey("/a/b/c/d/e")).toBe("/a/b/c");
  });
  it("refuses anything that is not a plain path", () => {
    for (const bad of [null, 42, "", "odds", "https://x.com/", "/<script>", "/a/../b", `/${"a.".repeat(40)}`]) expect(pageKey(bad), String(bad)).toBeNull();
  });
});

describe("isBot (D223)", () => {
  it("skips crawlers, previews, scripts and empty agents", () => {
    for (const ua of ["", undefined, "Googlebot/2.1", "facebookexternalhit/1.1", "curl/8.4", "Mozilla/5.0 HeadlessChrome/120"]) expect(isBot(ua), String(ua)).toBe(true);
  });
  it("counts a phone browser", () => {
    expect(isBot("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1")).toBe(false);
  });
});

describe("createThrottle (D223)", () => {
  it("allows the limit per window, then refuses until the window turns", () => {
    const t = createThrottle({ limit: 2, windowMs: 1000 });
    expect([t("a", 0), t("a", 1), t("a", 2), t("b", 2)]).toEqual([true, true, false, true]);
    expect(t("a", 1000)).toBe(true);
  });
});

describe("summarizeUsage (D223)", () => {
  // 2026-12-10 18:00 Eastern
  const now = Date.parse("2026-12-10T23:00:00Z");
  const at = (iso) => new Date(iso);
  const rows = [
    { path: "/", rosterId: 6, standalone: true, at: at("2026-12-10T22:00:00Z") },
    { path: "/", rosterId: 6, standalone: false, at: at("2026-12-10T22:05:00Z") },
    { path: "/odds", rosterId: 3, standalone: false, at: at("2026-12-10T01:00:00Z") }, // Dec 9, 8pm Eastern
    { path: "/", rosterId: 3, standalone: false, at: at("2026-12-01T15:00:00Z") },
    { path: "/teams", rosterId: null, standalone: false, at: at("2026-12-10T21:00:00Z") },
    { path: "/", rosterId: 9, standalone: false, at: at("2026-10-01T15:00:00Z") }, // outside 28 days
  ];
  const u = summarizeUsage(rows, { now, days: 28 });

  it("counts teams over 7 and 28 days, today, and visits before a team was picked", () => {
    expect(u.today).toBe("2026-12-10");
    expect(u.total).toBe(5);
    expect(u.anonymous).toBe(1);
    expect(u.teams).toBe(2);
    expect(u.teams7).toBe(2);
    expect(u.teamsToday).toBe(1);
    expect(u.homeScreen).toBe(1);
  });
  it("buckets by Eastern day, oldest first, one entry per day", () => {
    expect(u.perDay).toHaveLength(28);
    expect(u.perDay.at(-1)).toEqual({ day: "2026-12-10", views: 3, teams: 1 });
    expect(u.perDay.at(-2)).toEqual({ day: "2026-12-09", views: 1, teams: 1 });
    expect(easternDay(rows[2].at)).toBe("2026-12-09");
  });
  it("ranks pages by teams, and teams by days active", () => {
    expect(u.perPage[0]).toMatchObject({ path: "/", views: 3, teams: 2 });
    expect(u.perTeam.map((t) => [t.rosterId, t.days, t.lastDay])).toEqual([
      [3, 2, "2026-12-09"],
      [6, 1, "2026-12-10"],
    ]);
  });
  it("reads an empty table as zeros, not an error", () => {
    const e = summarizeUsage([], { now, days: 7 });
    expect([e.total, e.teams, e.avgTeamsPerActiveDay, e.perDay.length]).toEqual([0, 0, 0, 7]);
  });
});

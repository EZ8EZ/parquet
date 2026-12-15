import { describe, expect, it } from "vitest";
import { cleanEvent, partnerOf, platformOf, sideForLog, summarizeEvents, summarizePlatforms, summarizeRetention, summarizeTrades } from "./activity.js";

describe("usage activity (D242)", () => {
  it("accepts only known event kinds and short machine details", () => {
    expect(cleanEvent("whatif_preset", "opp-locked")).toEqual({ kind: "whatif_preset", detail: "opp-locked" });
    expect(cleanEvent("whatif_preset", "Robert'); DROP TABLE")).toEqual({ kind: "whatif_preset", detail: null });
    expect(cleanEvent("anything", "x")).toBeNull();
    expect(cleanEvent("__proto__")).toBeNull();
  });
  it("buckets a user agent coarsely and keeps nothing else", () => {
    expect(platformOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148")).toBe("iphone");
    expect(platformOf("Mozilla/5.0 (Linux; Android 15; Pixel 9)")).toBe("android");
    expect(platformOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1")).toBe("ipad");
    expect(platformOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("desktop");
    expect(platformOf("")).toBeNull();
  });
  it("finds the trade partner from who holds the players asked for, never the asker", () => {
    const rosters = [
      { rosterId: 6, players: ["a", "b"] },
      { rosterId: 3, players: ["c", "d", "e"] },
      { rosterId: 9, players: ["f"] },
    ];
    expect(partnerOf(["c", "e"], rosters, 6)).toBe(3);
    expect(partnerOf(["a"], rosters, 6)).toBeNull();
    expect(partnerOf([], rosters, 6)).toBeNull();
  });
  it("logs a side as labels and rounded values only", () => {
    expect(sideForLog({ assets: [{ kind: "player", label: "Victor Wembanyama", value: 9876.4, id: "x" }] })).toEqual([{ kind: "player", label: "Victor Wembanyama", value: 9876 }]);
  });
  it("counts events and distinct teams per kind, dropping unknown kinds", () => {
    const s = summarizeEvents([
      { kind: "whatif_apply", rosterId: 6 },
      { kind: "whatif_apply", rosterId: 6 },
      { kind: "whatif_apply", rosterId: 3 },
      { kind: "guide_open", rosterId: 9 },
      { kind: "nope", rosterId: 1 },
    ]);
    expect(s.map((e) => [e.kind, e.teams, e.count])).toEqual([
      ["whatif_apply", 2, 3],
      ["guide_open", 1, 1],
    ]);
  });
  it("counts teams per platform", () => {
    expect(summarizePlatforms([{ platform: "iphone", rosterId: 6 }, { platform: "iphone", rosterId: 3 }, { platform: "desktop", rosterId: 6 }, { platform: null, rosterId: 1 }]).map((p) => [p.label, p.teams])).toEqual([
      ["iPhone", 2],
      ["Desktop", 1],
    ]);
  });
  it("tells new teams from returning ones", () => {
    const now = Date.parse("2026-12-15T12:00:00Z");
    const r = summarizeRetention(
      [
        { rosterId: 6, at: "2026-11-20T12:00:00Z" },
        { rosterId: 6, at: "2026-12-14T12:00:00Z" },
        { rosterId: 3, at: "2026-12-13T12:00:00Z" },
      ],
      { now },
    );
    expect(r).toEqual({ newThisWeek: 1, returning: 1 });
  });
  it("lists attempts newest first and ranks the players people ask about, one count per distinct package", () => {
    const wemby = { kind: "player", label: "Victor Wembanyama", value: 9000 };
    const pick = { kind: "pick", label: "2027 1st", value: 1000 };
    const s = summarizeTrades([
      { rosterId: 6, partnerId: 3, give: [pick], get: [wemby], at: "2026-12-14T01:00:00Z" },
      { rosterId: 6, partnerId: 3, give: [pick], get: [wemby], at: "2026-12-14T02:00:00Z" },
      { rosterId: 9, partnerId: 3, give: [], get: [wemby], at: "2026-12-15T01:00:00Z" },
    ]);
    expect(s.attempts[0].rosterId).toBe(9);
    expect(s.distinct).toBe(2);
    expect(s.teams).toBe(2);
    expect(s.targets[0]).toMatchObject({ label: "Victor Wembanyama", times: 2, teams: 2 });
  });
});

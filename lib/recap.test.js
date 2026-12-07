import { describe, expect, it } from "vitest";
import { buildFixtureHistory } from "./testing/fixtureHistory.js";
import { loadSeasonRecap } from "./recap.js";
describe("loadSeasonRecap", () => {
  it("recaps the last COMPLETE season, not the in-progress current one", async () => {
    const h = buildFixtureHistory();
    const recap = await loadSeasonRecap(h);
    expect(recap).not.toBeNull();
    // The fixture's current season (2026) is "in_season", not "complete" - see
    // lib/providers/fixture/generate.js - so 2025 is the last one this can recap.
    expect(recap.season).toBe("2025");
    expect(recap.isNewestSeason).toBe(false);
    expect(recap.currentSeasonNote).toContain("2026");
    expect(recap.currentSeasonNote).toContain("still being played");
  });
  it("gives the whole league's final standings, ranked 1..n", async () => {
    const h = buildFixtureHistory();
    const recap = await loadSeasonRecap(h);
    expect(recap.standings.length).toBeGreaterThan(1);
    expect(recap.standings.map((r) => r.rank)).toEqual(recap.standings.map((_, i) => i + 1));
  });
  it("is the same page for every reader (D207): nothing depends on the lens", async () => {
    const h = buildFixtureHistory();
    const a = await loadSeasonRecap(h);
    const b = await loadSeasonRecap({ ...h, me: { ...h.me, rosterId: null, userId: "someone-else" } });
    expect(b).toEqual(a);
  });
  it("scopes trades and resolved picks to the recapped season only", async () => {
    const h = buildFixtureHistory();
    const recap = await loadSeasonRecap(h);
    const ids = new Set(h.transactions.filter((t) => t.type === "trade" && String(t.season) === "2025").map((t) => t.transactionId));
    for (const t of recap.trades) expect(ids.has(t.transactionId)).toBe(true);
    for (const p of recap.picksResolved) expect(p.season).toBe("2025");
  });
  it("honours a season asked for by name only when it is complete", async () => {
    const h = buildFixtureHistory();
    expect((await loadSeasonRecap(h, { season: "2024" })).season).toBe("2024");
    expect((await loadSeasonRecap(h, { season: "2026" })).season).toBe("2025");
  });
  it("returns null when no season in the chain is complete", async () => {
    const h = buildFixtureHistory();
    const recap = await loadSeasonRecap({
      ...h,
      chain: h.chain.map((l) => ({ ...l, status: "in_season" })),
    });
    expect(recap).toBeNull();
  });
});

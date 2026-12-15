import { describe, expect, it } from "vitest";
import { GUIDE_COOKIE, guideSeen, guideSteps, shouldAutoOpen } from "./guide.js";
import { PUBLIC_PAGES } from "./publicPages.js";

describe("guideSteps", () => {
  it("leads with how Lock or Hold works and how to lock, then the other pages; Beta only with full access", () => {
    expect(guideSteps().map((s) => s.id)).toEqual(["lockin", "call", "sleeper", "mark", "board", "whatif", "win", "more"]);
    expect(guideSteps({ full: true }).at(-1).id).toBe("beta");
  });
  it("says locking happens in Sleeper and how to tell Parquet", () => {
    const by = Object.fromEntries(guideSteps().map((s) => [s.id, s.line]));
    expect(by.sleeper).toMatch(/Sleeper app/);
    expect(by.mark).toMatch(/I already locked/);
  });
  it("names every other public page on the last card", () => {
    const more = guideSteps().find((s) => s.id === "more");
    for (const p of PUBLIC_PAGES.filter((x) => x.href !== "/")) expect(more.line).toContain(p.label);
  });
  it("keeps every card to a title and one short line", () => {
    for (const s of guideSteps({ full: true })) {
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.line.length).toBeLessThanOrEqual(110);
    }
  });
});

describe("shouldAutoOpen", () => {
  it("opens once a team is picked and the guide has not opened before", () => {
    expect(shouldAutoOpen({ hasTeam: true, seen: false, pathname: "/" })).toBe(true);
    expect(shouldAutoOpen({ hasTeam: true, seen: true, pathname: "/" })).toBe(false);
    expect(shouldAutoOpen({ hasTeam: false, seen: false, pathname: "/" })).toBe(false);
  });
  it("never opens by itself on the team picker or the claim link", () => {
    expect(shouldAutoOpen({ hasTeam: true, seen: false, pathname: "/teams" })).toBe(false);
    expect(shouldAutoOpen({ hasTeam: true, seen: false, pathname: "/teams?next=/odds" })).toBe(false);
    expect(shouldAutoOpen({ hasTeam: true, seen: false, pathname: "/claim/abc" })).toBe(false);
  });
});

describe("guideSeen", () => {
  it("reads the cookie by exact name", () => {
    expect(guideSeen(`a=1; ${GUIDE_COOKIE}=1`)).toBe(true);
    expect(guideSeen(`${GUIDE_COOKIE}x=1`)).toBe(false);
    expect(guideSeen("")).toBe(false);
  });
});

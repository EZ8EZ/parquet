import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isFocusOpen } from "./auth/focus.js";
import {
  ALL_SURFACES,
  BETA_ENTRY,
  BETA_SECTIONS,
  PUBLIC_PAGES,
  REDIRECTS,
  activeMenuHref,
  betaHub,
  chipPageName,
  inBeta,
  isOlderPage,
  managerLinks,
  menuRows,
  onwardFrom,
  primarySurfaces,
  surfacesIn,
  surfacesWithOnward,
  tabOf,
} from "./nav.js";

describe("the surface registry", () => {
  it("has no duplicate hrefs", () => {
    const hrefs = ALL_SURFACES.map((s) => s.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("files every surface in the menu or a Beta section (D188)", () => {
    const homes = new Set(["main", "menu", ...BETA_SECTIONS.map((s) => s.id)]);
    for (const s of ALL_SURFACES) expect(homes.has(s.tab), `${s.href} has no home`).toBe(true);
  });

  it("keeps the menu's own pages to the public ones, Beta and the team row", () => {
    const main = ALL_SURFACES.filter((s) => s.tab === "main").map((s) => s.href);
    const menuAddresses = [...PUBLIC_PAGES.flatMap((p) => [p.href, ...(p.also ?? [])]), BETA_ENTRY.href];
    expect(main.sort()).toEqual([...menuAddresses].sort());
    expect(ALL_SURFACES.filter((s) => s.tab === "menu").map((s) => s.href)).toEqual(["/teams"]);
  });

  it("names every public page as the registry does", () => {
    for (const p of PUBLIC_PAGES) expect(ALL_SURFACES.find((s) => s.href === p.href)?.label).toBe(p.label);
  });

  it("keeps the three section hubs: Team, Trade, League", () => {
    expect(primarySurfaces().map((s) => s.href)).toEqual(["/roster", "/trade", "/league"]);
  });

  it("lists League's pages: drafts (D204); the recap moved to the public menu (D218)", () => {
    expect(surfacesIn("league").map((s) => s.href)).toEqual(["/drafts"]);
  });

  it("puts the trade hub's three jobs and partners under Trade", () => {
    const hrefs = surfacesIn("trade").map((s) => s.href);
    for (const h of ["/trade/finder", "/values", "/managers"]) expect(hrefs).toContain(h);
  });

  it("re-homes every Lab experiment and redirects /more, /lab and /unlock", () => {
    const hrefs = ALL_SURFACES.map((s) => s.href);
    for (const h of ["/lab/regret", "/lab/leverage"]) expect(hrefs).toContain(h);
    expect(hrefs).not.toContain("/more");
    expect(hrefs).not.toContain("/lab");
    expect(hrefs).not.toContain("/unlock");
    expect(REDIRECTS.map((r) => r.source)).toEqual(["/more", "/lab", "/unlock", "/ledger", "/lab/counterfactual", "/lab/pulse"]);
    // D204: the three cut pages are not routes any more
    for (const h of ["/ledger", "/lab/counterfactual", "/lab/pulse"]) expect(hrefs).not.toContain(h);
    for (const r of REDIRECTS) expect(hrefs).toContain(r.destination);
    // D188: the password page's old links land on the picker, which now holds the password
    expect(REDIRECTS.find((r) => r.source === "/unlock").destination).toBe("/teams");
  });
});

describe("the public set (D188, D218, D231, D237): one list, two pages", () => {
  it("is Lock or Hold, the Film Room and the Season recap, in that order (D231: Lock Lab, D237: EZ Bets back in Beta, D240: Report card public, D261: Film Room)", () => {
    expect(PUBLIC_PAGES.map((p) => p.href)).toEqual(["/", "/report-card", "/recap"]);
    expect(PUBLIC_PAGES[0].also).toEqual(["/lockin"]);
    expect(PUBLIC_PAGES[2].also).toEqual(["/awards"]);
  });
  it("is exactly what focus mode leaves open, plus the picker and the claim link", () => {
    for (const p of PUBLIC_PAGES) for (const h of [p.href, ...(p.also ?? [])]) expect(isFocusOpen(h), h).toBe(true);
    for (const h of ["/teams", "/claim", "/claim/abc", "/lockin?tab=players", "/recap/x"]) expect(isFocusOpen(h.split("?")[0]), h).toBe(true);
  });
  it("puts Max PF and Trades behind the password (owner's choice, reversing D181-D185)", () => {
    for (const h of ["/odds", "/numbers", "/max-pf", "/trades", "/trades/1408259317710295040", "/beta", "/league", "/deals", "/roster", "/about"]) {
      expect(isFocusOpen(h), h).toBe(false);
    }
  });
  it("gives the public pages ways out that stay public", () => {
    for (const p of PUBLIC_PAGES.filter((x) => x.href !== "/")) {
      for (const step of onwardFrom(p.href)) expect(isFocusOpen(step.href), `${p.href} -> ${step.href}`).toBe(true);
    }
  });
});

describe("the menu (D188)", () => {
  it("shows the public pages only to a public visitor, and Beta after them with the password", () => {
    expect(menuRows(false).map((r) => r.href)).toEqual(["/", "/report-card", "/recap"]);
    expect(menuRows(true).map((r) => r.href)).toEqual(["/", "/report-card", "/recap", "/beta"]);
  });
  it("uses short labels (D186): one or two words", () => {
    for (const r of menuRows(true)) expect(r.label.split(" ").length, r.label).toBeLessThanOrEqual(3);
  });
  it("lights the right row", () => {
    expect(activeMenuHref("/")).toBe("/");
    expect(activeMenuHref("/lockin")).toBe("/");
    expect(activeMenuHref("/odds")).toBe("/beta");
    expect(activeMenuHref("/numbers?all=1")).toBe("/beta");
    expect(activeMenuHref("/beta")).toBe("/beta");
    expect(activeMenuHref("/max-pf")).toBe("/beta");
    expect(activeMenuHref("/deals/abc")).toBe("/beta");
    expect(activeMenuHref("/lineage/p:1")).toBe("/beta");
    expect(activeMenuHref("/teams")).toBeNull();
    expect(activeMenuHref("/nope")).toBeNull();
  });
});

describe("the Beta hub (D188)", () => {
  it("opens with New (Max PF, Trades, EZ Bets, Lock Lab, Usage), then Team, Trade, League, More", () => {
    const hub = betaHub();
    expect(hub.map((s) => s.label)).toEqual(["New", "Team", "Trade", "League", "More"]);
    expect(hub[0].items.map((s) => s.href)).toEqual(["/max-pf", "/trades", "/odds", "/numbers", "/usage", "/consensus"]);
    expect(hub[0].older).toBe(false);
    expect(hub.slice(1).every((s) => s.older)).toBe(true);
  });
  it("lists each section's hub page first", () => {
    const hub = betaHub();
    expect(hub.find((s) => s.id === "team").items[0].href).toBe("/roster");
    expect(hub.find((s) => s.id === "trade").items[0].href).toBe("/trade");
    expect(hub.find((s) => s.id === "league").items[0].href).toBe("/league");
  });
  it("reaches every page not in the menu: its own row, or one tap from a parent that has one (D204)", () => {
    const inHub = new Set(betaHub().flatMap((s) => s.items.map((i) => i.href)));
    for (const s of ALL_SURFACES) {
      if (s.tab === "main" || s.tab === "menu") continue;
      if (s.via === undefined) {
        expect(inHub.has(s.href), s.href).toBe(true);
        continue;
      }
      expect(inHub.has(s.href), `${s.href} has a parent, so no row`).toBe(false);
      if (s.via === null) continue; // a reviewers' page, reached by address
      expect(inHub.has(s.via), `${s.href}'s parent ${s.via} has a row`).toBe(true);
      // the parent's route really links it
      const dir = join(process.cwd(), "app/(app)", s.via);
      const files = readdirSync(dir, { recursive: true }).filter((f) => /\.jsx?$/.test(f));
      const linked = files.some((f) => readFileSync(join(dir, f), "utf8").includes(`"${s.href}`) || readFileSync(join(dir, f), "utf8").includes(`\`${s.href}`));
      expect(linked, `${s.via} links ${s.href}`).toBe(true);
    }
  });
});

describe("tabOf - where a path lives", () => {
  it("maps the menu's pages to main", () => {
    for (const h of ["/", "/lockin", "/beta"]) expect(tabOf(h), h).toBe("main");
    expect(tabOf("/numbers")).toBe("new");
    expect(tabOf("/odds")).toBe("new");
    expect(tabOf("/consensus")).toBe("new");
  });
  it("maps sub-pages and dynamic routes to their section by the longest prefix", () => {
    expect(tabOf("/roster")).toBe("team");
    expect(tabOf("/plan")).toBe("team");
    expect(tabOf("/trade/finder")).toBe("trade");
    expect(tabOf("/managers/7")).toBe("trade");
    expect(tabOf("/managers/compare")).toBe("trade");
    expect(tabOf("/deals/abc")).toBe("league");
    expect(tabOf("/drafts/2026")).toBe("league");
    expect(tabOf("/lineage/p:123")).toBe("league");
    expect(tabOf("/depth/3")).toBe("team");
    expect(tabOf("/lab/regret?season=2025")).toBe("team");
    expect(tabOf("/trades/123")).toBe("new");
    expect(tabOf("/settings")).toBe("more");
  });
  it("maps the picker to the menu and unknown paths to nothing", () => {
    expect(tabOf("/teams")).toBe("menu");
    expect(tabOf("/nope")).toBe(null);
  });
  it("marks older pages, not the New ones or the menu's", () => {
    for (const h of ["/roster", "/deals/abc", "/settings", "/lab/regret", "/design"]) expect(isOlderPage(h), h).toBe(true);
    for (const h of ["/", "/lockin", "/odds", "/numbers", "/beta", "/report-card", "/max-pf", "/trades/1", "/teams"]) expect(isOlderPage(h), h).toBe(false);
    expect(inBeta("/report-card")).toBe(false);
    expect(inBeta("/max-pf")).toBe(true);
    expect(inBeta("/odds")).toBe(true);
    expect(inBeta("/recap")).toBe(false);
  });
});

describe("onwardFrom - the no-dead-ends rule", () => {
  it("gives every registered surface at least two ways out", () => {
    for (const s of ALL_SURFACES) {
      expect(
        onwardFrom(s.href).length,
        `${s.href} is a dead end - add it to ONWARD in lib/nav.js`,
      ).toBeGreaterThanOrEqual(2);
    }
  });

  it("defines onward steps for registered surfaces only", () => {
    const hrefs = new Set(ALL_SURFACES.map((s) => s.href));
    for (const from of surfacesWithOnward()) {
      expect(hrefs.has(from), `ONWARD has unregistered ${from}`).toBe(true);
    }
  });

  it("never points a page at itself, never repeats, never at a redirect", () => {
    const redirected = new Set(REDIRECTS.map((r) => r.source));
    for (const s of ALL_SURFACES) {
      const hrefs = onwardFrom(s.href).map((x) => x.href);
      expect(hrefs).not.toContain(s.href);
      expect(new Set(hrefs).size).toBe(hrefs.length);
      for (const h of hrefs) expect(redirected.has(h), h).toBe(false);
    }
  });

  it("takes every destination's name from the registry", () => {
    const byHref = new Map(ALL_SURFACES.map((s) => [s.href, s.label]));
    for (const s of ALL_SURFACES) {
      for (const step of onwardFrom(s.href)) {
        expect(byHref.get(step.href), `${s.href} -> ${step.href}`).toBe(
          step.label,
        );
      }
    }
  });

  it("says why, and never with an em dash", () => {
    for (const s of ALL_SURFACES) {
      for (const step of onwardFrom(s.href)) {
        expect(step.why.length).toBeGreaterThan(8);
        expect(step.why).not.toMatch(/[—–]/);
      }
    }
  });

  it("returns nothing for a path with no entry rather than throwing", () => {
    expect(onwardFrom("/managers/42")).toEqual([]);
    expect(onwardFrom("")).toEqual([]);
  });
});

describe("managerLinks - wherever a manager is named", () => {
  it("offers a trade with a current leaguemate", () => {
    const links = managerLinks({
      rosterId: 7,
      ownerId: "u7",
      isFormer: false,
      isMe: false,
    });
    expect(links.map((l) => l.href)).toEqual([
      "/managers/7",
      "/trade/finder?with=7",
      "/deals?manager=u7",
    ]);
  });

  it("never offers a trade with yourself", () => {
    const hrefs = managerLinks({
      rosterId: 3,
      ownerId: "me",
      isFormer: false,
      isMe: true,
    }).map((l) => l.href);
    expect(hrefs).not.toContain("/trade/finder?with=3");
    expect(hrefs).not.toContain("/ledger");
  });

  it("never offers a trade with, or a roster page for, a departed manager (D22)", () => {
    const hrefs = managerLinks({
      rosterId: 11,
      ownerId: "gone",
      isFormer: true,
      isMe: false,
    }).map((l) => l.href);
    expect(hrefs).toContain("/managers/former/gone");
    expect(hrefs).not.toContain("/managers/11");
    expect(hrefs.some((x) => x.startsWith("/trade/finder"))).toBe(false);
  });
});


describe("the menu chip names the page (D163, D188)", () => {
  it("shows the public page's name on it, and on the lock board's both addresses", () => {
    expect(chipPageName("/")).toBe("Lock or Hold");
    expect(chipPageName("/lockin")).toBe("Lock or Hold");
    expect(chipPageName("/odds")).toBe("EZ Bets");
    expect(chipPageName("/numbers")).toBe("Lock Lab");
    expect(chipPageName("/oddsx")).toBeNull();
  });
  it("names the Beta hub and the New pages", () => {
    expect(chipPageName("/beta")).toBe("Beta");
    expect(chipPageName("/report-card")).toBe("Film Room");
    expect(chipPageName("/max-pf")).toBe("Max PF");
    expect(chipPageName("/trades")).toBe("Trades");
    expect(chipPageName("/trades/1408259317710295040")).toBe("Trades");
  });
  it("says Beta on every older page (the marker), and nothing on the picker", () => {
    for (const h of ["/league", "/roster", "/deals/abc", "/managers/3", "/settings"]) expect(chipPageName(h), h).toBe("Beta");
    expect(chipPageName("/teams")).toBeNull();
  });
});

/**
 * THE SURFACE REGISTRY. The Desk's menu, the Beta hub, the tab hubs and the e2e suites all
 * read this file.
 *
 * D188: the menu is the public pages (lib/publicPages.js: Lock or Hold, EZ Bets, Season recap) and,
 * with the password, one more row: Beta. Every other page lives in the Beta hub (/beta), in
 * sections: New (rebuilt pages behind the password), then the older Team, Trade, League and
 * More pages. `tab` on each surface below says where it lives.
 */
import { PUBLIC_PAGES } from "./publicPages.js";

export { PUBLIC_PAGES };

/** The Beta row: shown in the menu to full-access visitors only. */
export const BETA_ENTRY = Object.freeze({ href: "/beta", label: "Beta" });

/** The Beta hub's sections, top to bottom. "new" pages are rebuilt; the rest are older (marked Beta). */
export const BETA_SECTIONS = Object.freeze([
  { id: "new", label: "New" },
  { id: "team", label: "Team" },
  { id: "trade", label: "Trade" },
  { id: "league", label: "League" },
  { id: "more", label: "More" },
]);

/** The older sections: their pages carry the Beta marker. */
const OLDER = new Set(["team", "trade", "league", "more"]);

export const ALL_SURFACES = [
  // ------------------------------------------------------------ the menu (public pages)
  {
    href: "/",
    label: "Lock or Hold",
    sub: "Your seven slots, every call and the week ahead",
    tab: "main",
  },
  {
    href: "/lockin",
    label: "Lock or Hold",
    sub: "The same board at its own address, every tab and player",
    tab: "main",
  },
  {
    href: "/beta",
    label: "Beta",
    sub: "Every page behind the password",
    tab: "main",
  },
  {
    // the menu's team row ("Viewing as ... Switch")
    href: "/teams",
    label: "Switch team",
    sub: "Run the app as any manager in the league",
    tab: "menu",
  },
  {
    // D181; public until D188, public again in D240
    href: "/report-card",
    label: "Report card",
    sub: "Each finished week, graded against the league",
    tab: "main",
  },
  // ------------------------------------------------------------ Beta: New (rebuilt, password)
  {
    // D182, D185; public until D188
    href: "/max-pf",
    label: "Max PF",
    sub: "True max PF, every team, every week since 2022-23",
    tab: "new",
  },
  {
    // D183; public until D188
    href: "/trades",
    label: "Trade tracker",
    short: "Trades",
    sub: "Every trade: points banked since, and value now",
    tab: "new",
  },
  {
    // public until D237
    href: "/odds",
    label: "EZ Bets",
    sub: "This week's games, title, No. 1 seed, playoffs, last to win, first to two",
    tab: "new",
  },
  {
    // D220; public until D231
    href: "/numbers",
    label: "Lock Lab",
    sub: "The stats Sleeper can't show: lock value, rank gap, lock premium",
    tab: "new",
  },
  {
    // D223
    href: "/usage",
    label: "Usage",
    sub: "Which teams open the app, when, and on which pages",
    tab: "new",
  },
  {
    // D241
    href: "/consensus",
    label: "Consensus board",
    sub: "Public dynasty rankings pooled with our value score, and where they disagree",
    tab: "new",
  },
  // ------------------------------------------------------------ Beta: Team
  {
    href: "/roster",
    label: "Team",
    sub: "Direction, roster and picks",
    tab: "team",
    primary: true,
  },
  {
    href: "/plan",
    label: "Game plan",
    sub: "The full plan: direction, moves and caveats",
    tab: "team",
  },
  {
    href: "/lab/regret",
    label: "Week by week",
    sub: "What each lock-in week banked against what was there",
    tab: "team",
  },
  // ------------------------------------------------------------ Beta: Trade
  {
    href: "/trade",
    label: "Trade",
    sub: "Find a deal, check a deal, look up a value",
    tab: "trade",
    primary: true,
  },
  {
    href: "/trade/finder",
    label: "Trade finder",
    sub: "Named packages, priced both ways",
    tab: "trade",
  },
  {
    href: "/values",
    label: "Asset values",
    sub: "Players and picks, one model",
    tab: "trade",
  },
  {
    href: "/managers",
    label: "Partners",
    sub: "Every manager's dossier",
    tab: "trade",
  },
  {
    href: "/managers/compare",
    label: "Manager compare",
    sub: "Any two managers, side by side",
    tab: "trade",
    // In the registry (routes, smoke, Beta marker) but not its own hub row: the Partners page opens it (D204)
    via: "/managers",
  },
  {
    href: "/lab/leverage",
    label: "Where you can deal from",
    sub: "Your value by position against the league's mix",
    tab: "trade",
    // In the registry (routes, smoke, Beta marker) but not its own hub row: the trade finder links it (D204)
    via: "/trade/finder",
  },
  {
    href: "/rank",
    label: "Your own ranking",
    sub: "Blend your own board against the field's",
    tab: "trade",
    // In the registry (routes, smoke, Beta marker) but not its own hub row: asset values links it (D204)
    via: "/values",
  },
  // ------------------------------------------------------------ Beta: League
  {
    href: "/league",
    label: "League",
    sub: "Standings, the record and the history",
    tab: "league",
    primary: true,
  },
  {
    href: "/deals",
    label: "Every deal",
    sub: "One page per trade, valued today",
    tab: "league",
    // In the registry (routes, smoke, Beta marker) but not its own hub row: the trade tracker is the trade list; deals stay one tap from every manager's page and each receipt (D204)
    via: "/managers",
  },
  {
    href: "/recap",
    label: "Season recap",
    sub: "Every season told as a story, and the league's history",
    tab: "main", // D218: public, so it sits in the menu with the other public pages
  },
  {
    href: "/awards",
    label: "League history",
    sub: "Titles, the record book and career awards",
    tab: "main",
    // In the registry but not its own hub row: the recap's first tab, one tap from every season (D214)
    via: "/recap",
  },
  {
    href: "/drafts",
    label: "Drafts and pick lineage",
    sub: "Every draft, and what each pick became",
    tab: "league",
  },
  {
    href: "/drafts/grades",
    label: "Draft report cards",
    sub: "Value over slot, class by class",
    tab: "league",
    // In the registry (routes, smoke, Beta marker) but not its own hub row: the drafts page links it (D204)
    via: "/drafts",
  },
  // ------------------------------------------------------------ Beta: More
  {
    href: "/settings",
    label: "Search",
    sub: "Players, managers, trades and picks",
    tab: "more",
  },
  {
    href: "/about",
    label: "How it works",
    sub: "The lock-in rules, and what Parquet is",
    tab: "more",
    // In the registry (routes, smoke, Beta marker) but not its own hub row: methodology links it, and the guide covers the basics (D204)
    via: "/methodology",
  },
  {
    href: "/methodology",
    label: "Methodology",
    sub: "How the values and indexes are built",
    tab: "more",
  },
  {
    href: "/commissioner",
    label: "Commissioner tools",
    sub: "League health checks and an audit log",
    tab: "more",
  },
  {
    href: "/design",
    label: "Design system",
    sub: "Every component and its variants, for reviewers",
    tab: "more",
    // In the registry (routes, smoke, Beta marker) but not its own hub row: a reviewers' page, not a manager's (D204)
    via: null,
  },
];

/** Old paths that now redirect, and where to (lib/redirects.mjs; see why there). */
export { REDIRECTS } from "./redirects.mjs";

// Dynamic routes have no registry entry; their tab comes from their prefix.
const PREFIX_TABS = {
  "/lineage": "league",
  "/depth": "team",
};

/** Where a pathname lives: "main", "menu", a Beta section id, or null. */
export function tabOf(pathname) {
  const path = String(pathname ?? "").split(/[?#]/)[0] || "/";
  if (path === "/") return "main";
  let best = null;
  for (const s of ALL_SURFACES) {
    if (s.href === "/") continue;
    if (path === s.href || path.startsWith(s.href + "/")) {
      if (!best || s.href.length > best.href.length) best = s;
    }
  }
  if (best) return best.tab;
  for (const [prefix, tab] of Object.entries(PREFIX_TABS)) {
    if (path === prefix || path.startsWith(prefix + "/")) return tab;
  }
  return null;
}

/** True on an older page (Team, Trade, League, More): it carries the Beta marker. */
export function isOlderPage(pathname) {
  return OLDER.has(tabOf(pathname));
}

/** True on any page the Beta hub holds, or the hub itself: the menu's Beta row is lit. */
export function inBeta(pathname) {
  const path = String(pathname ?? "").split(/[?#]/)[0] || "/";
  const t = tabOf(path);
  return t === "new" || OLDER.has(t) || path === BETA_ENTRY.href || path.startsWith(`${BETA_ENTRY.href}/`);
}

/** The menu's rows: the public pages, then Beta for a full-access visitor. */
export function menuRows(full) {
  return full ? [...PUBLIC_PAGES, BETA_ENTRY] : [...PUBLIC_PAGES];
}

/** The href of the menu row a pathname lights, or null. */
export function activeMenuHref(pathname) {
  const path = String(pathname ?? "").split(/[?#]/)[0] || "/";
  const hit = PUBLIC_PAGES.find((p) => [p.href, ...(p.also ?? [])].some((h) => (h === "/" ? path === "/" : path === h || path.startsWith(`${h}/`))));
  if (hit) return hit.href;
  return inBeta(path) ? BETA_ENTRY.href : null;
}

/**
 * The name the menu chip shows once a team is picked (D163): the page's own name on the public
 * pages, the Beta hub and the New pages; "Beta" on every older page (D188's marker); else null.
 */
export function chipPageName(pathname) {
  const path = String(pathname ?? "").split(/[?#]/)[0] || "/";
  const pub = PUBLIC_PAGES.find((p) => p.href === activeMenuHref(path));
  if (pub) return pub.label;
  if (path === BETA_ENTRY.href || path.startsWith(`${BETA_ENTRY.href}/`)) return BETA_ENTRY.label;
  const t = tabOf(path);
  if (t === "new") {
    const s = ALL_SURFACES.filter((x) => x.tab === "new").find((x) => path === x.href || path.startsWith(`${x.href}/`));
    return s ? (s.short ?? s.label) : null;
  }
  return OLDER.has(t) ? BETA_ENTRY.label : null;
}

/** True for a page with its own row in the hub (D204: a sub-page reached from its parent has none). */
export const hasRow = (s) => s.via === undefined;

/** The pages filed under one section, hub excluded, in registry order. */
export function surfacesIn(tab) {
  return ALL_SURFACES.filter((s) => s.tab === tab && !s.primary && hasRow(s));
}

/** The older sections' hub pages (Team, Trade, League), in order. */
export function primarySurfaces() {
  return ALL_SURFACES.filter((s) => s.primary);
}

/** The Beta hub: each section with every page filed under it, its hub page first. */
export function betaHub() {
  return BETA_SECTIONS.map((sec) => ({
    ...sec,
    older: OLDER.has(sec.id),
    items: ALL_SURFACES.filter((s) => s.tab === sec.id && hasRow(s)).sort((a, b) => Number(!!b.primary) - Number(!!a.primary)),
  }));
}

const ONWARD = {
  "/consensus": [
    { href: "/trade", why: "Price a package against it" },
    { href: "/values", why: "See our value score on its own" },
    { href: "/trade/finder", why: "Who holds the players in the gaps?" },
  ],
  "/usage": [
    { href: "/", why: "Back to this week's calls" },
    { href: "/beta", why: "Every page behind the password" },
  ],
  "/beta": [
    { href: "/", why: "Back to this week's calls" },
    { href: "/odds", why: "What these rosters mean for the title" },
  ],
  "/": [
    { href: "/roster", why: "Where does my team stand?" },
    { href: "/trade", why: "Is there a deal to make?" },
    { href: "/league", why: "Where does that put me?" },
  ],
  "/lockin": [
    { href: "/", why: "Back to this week" },
    { href: "/lab/regret", why: "How did my past weeks go?" },
  ],
  "/roster": [
    { href: "/plan", why: "Read the full plan" },
    { href: "/trade/finder", why: "Who has what I am missing?" },
    { href: "/lab/regret", why: "How did my weeks go?" },
  ],
  "/plan": [
    { href: "/trade/finder", why: "Find the partner for that move" },
    { href: "/trade", why: "Price a specific package" },
    { href: "/roster", why: "Back to the team" },
  ],
  "/lab/regret": [
    { href: "/", why: "Back to this week" },
    { href: "/report-card", why: "How did my week grade against the league?" },
    { href: "/roster", why: "Back to the team" },
  ],
  "/trade": [
    { href: "/trade/finder", why: "Let the app propose one" },
    { href: "/values", why: "Check what a piece is worth" },
    { href: "/managers", why: "Read who you are dealing with" },
  ],
  "/trade/finder": [
    { href: "/trade", why: "Start a package from scratch" },
    { href: "/rank", why: "Price it against your own board" },
    { href: "/managers", why: "Read who you are dealing with" },
  ],
  "/values": [
    { href: "/rank", why: "Disagree with the model" },
    { href: "/trade", why: "Put these into a package" },
    { href: "/methodology", why: "Where does this number come from?" },
  ],
  "/managers": [
    { href: "/managers/compare", why: "Put two of them side by side" },
    { href: "/trade/finder", why: "Which of them should I call?" },
    { href: "/deals", why: "What have they actually done?" },
  ],
  "/managers/compare": [
    { href: "/trade/finder", why: "Is there a deal between these two?" },
    { href: "/deals", why: "Every trade, in full" },
    { href: "/awards", why: "Who wins what, league-wide" },
  ],
  "/lab/leverage": [
    { href: "/trade/finder", why: "Find a deal from that surplus" },
    { href: "/trade", why: "Back to the trade desk" },
  ],
  "/rank": [
    { href: "/trade/finder", why: "Find deals priced on your board" },
    { href: "/values", why: "Compare it against the model" },
    { href: "/drafts", why: "How your last board turned out" },
  ],
  "/league": [
    { href: "/managers", why: "Who are these people?" },
    { href: "/deals", why: "Every trade on record" },
    { href: "/recap", why: "How did last season go?" },
  ],
  "/deals": [
    { href: "/managers/compare", why: "Two managers, head to head" },
    { href: "/drafts", why: "What the picks in them became" },
  ],
  // D218: public since the recap opened, so its ways out stay public too
  "/recap": [
    { href: "/awards", why: "Every title and record, all seasons" },
    { href: "/lockin", why: "This week's lock calls, player by player" },
    { href: "/report-card", why: "How every team's week graded" },
  ],
  // D181 (behind the password since D188): its ways out are the public pages
  "/report-card": [
    { href: "/lockin", why: "This week's lock calls, player by player" },
    { href: "/recap", why: "The season so far, told as a story" },
  ],
  "/awards": [
    { href: "/managers", why: "Read the winner's full dossier" },
    { href: "/drafts/grades", why: "How did the drafting turn out?" },
    { href: "/methodology", why: "What is each award measuring?" },
  ],
  "/drafts": [
    { href: "/drafts/grades", why: "Value over slot, class by class" },
    { href: "/rank", why: "Build your own board for the next one" },
    { href: "/values", why: "What are those picks worth now?" },
  ],
  "/drafts/grades": [
    { href: "/drafts", why: "Follow one pick's whole story" },
    { href: "/awards", why: "Who drafts well, across all seasons" },
    { href: "/methodology", why: "How a pick is measured" },
  ],
  "/design": [
    { href: "/roster", why: "See it applied to your team" },
    { href: "/league", why: "And to the standings" },
  ],
  "/settings": [
    { href: "/teams", why: "Look at someone else's team" },
    { href: "/about", why: "What this app is for" },
  ],
  "/teams": [
    { href: "/league", why: "The standings first" },
    { href: "/managers", why: "Or read them before you pick" },
  ],
  // behind the password since D237
  "/odds": [
    { href: "/lockin", why: "This week's lock calls, player by player" },
    { href: "/recap", why: "How every past season played out" },
  ],
  "/numbers": [
    { href: "/lockin", why: "This week's lock calls, player by player" },
    { href: "/odds", why: "What these rosters mean for the title" },
  ],
  "/max-pf": [
    { href: "/lockin", why: "This week's lock calls, player by player" },
    { href: "/odds", why: "What these rosters mean for the title" },
  ],
  // D183 (behind the password since D188): its ways out are the public pages
  "/trades": [
    { href: "/report-card", why: "How did each week grade against the league?" },
    { href: "/odds", why: "What these rosters mean for the title" },
  ],
  "/about": [
    { href: "/methodology", why: "How the numbers are actually built" },
    { href: "/teams", why: "Run it as any manager in the league" },
  ],
  "/methodology": [
    { href: "/values", why: "See the model on real players" },
    { href: "/league", why: "See both indexes on real rosters" },
  ],
  "/commissioner": [
    { href: "/deals", why: "Open any of those transactions" },
    { href: "/league", why: "Back to the standings" },
    { href: "/drafts", why: "Where the stuck picks came from" },
  ],
};

/** The next steps off a surface; `[]` for an unregistered path. */
export function onwardFrom(href) {
  return resolveSteps(ONWARD[href] ?? []);
}

function resolveSteps(steps) {
  return steps.map((s) => ({
    href: s.href,
    label:
      s.label ?? ALL_SURFACES.find((x) => x.href === s.href)?.label ?? s.href,
    why: s.why,
  }));
}

/** Every surface that has onward steps defined. Test-facing. */
export function surfacesWithOnward() {
  return Object.keys(ONWARD);
}

/**
 * Everything the app knows about one manager, as links. A former manager (D22)
 * holds no roster, so they keep only their record and their deals.
 */
export function managerLinks(m) {
  const out = [];
  if (m.isFormer && m.ownerId) {
    out.push({ href: `/managers/former/${m.ownerId}`, label: "Their record" });
  } else if (m.rosterId != null) {
    out.push({
      href: `/managers/${m.rosterId}`,
      label: m.isMe ? "Your dossier" : "Dossier",
    });
  }
  if (!m.isFormer && m.rosterId != null && !m.isMe) {
    out.push({
      href: `/trade/finder?with=${m.rosterId}`,
      label: "Find a trade",
    });
  }
  if (m.ownerId) {
    out.push({
      href: `/deals?manager=${encodeURIComponent(m.ownerId)}`,
      label: "Their deals",
    });
  }
  return out;
}

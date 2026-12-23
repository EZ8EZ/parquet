/**
 * THE PUBLIC PAGES (D188; Lock Lab back behind the password in D231, EZ Bets in D237; the report card public again in D240): the one list of what a visitor without the password may open.
 *
 * Both halves of focus mode read it: the proxy's open list (`FOCUS_OPEN` in lib/auth/focus.js
 * is built from it) and the menu (lib/nav.js re-exports it; components/Desk.jsx draws one row
 * each). Moving a page between public and Beta is one line here.
 *
 * Dependency-free on purpose: proxy.js runs it on every page request.
 * `also` lists other addresses of the same page (the lock board lives at "/" and "/lockin").
 */
export const PUBLIC_PAGES = Object.freeze([
  { href: "/", label: "Lock or Hold", also: ["/lockin"], week: true },
  // D240: the other half of the lock-or-hold loop, last week's locks against the rule, for every team
  { href: "/report-card", label: "Film Room" },
  // D218: the recap and its History tab (/awards) read as one page, so both open together
  { href: "/recap", label: "Season recap", also: ["/awards"] },
]);

/** Pages every visitor needs whatever the password: the team picker and the claim link. */
const ALWAYS_OPEN = Object.freeze(["/teams", "/claim"]);

/** Every address of the public pages, then the always-open ones. */
export const OPEN_PATHS = Object.freeze([...PUBLIC_PAGES.flatMap((p) => [p.href, ...(p.also ?? [])]), ...ALWAYS_OPEN]);

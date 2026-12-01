"use client";
/**
 * THE MENU (D155): the team chip in the top-right corner of the header opens it. There is no
 * bottom chrome any more (no tab bar, no scorebug): the whole screen is the page.
 *
 * The chip is fixed over the header's right end, outside #app-content, so the page behind can
 * be made `inert` while the menu is open. The menu is a modal dialog dropping from the chip:
 * focus is trapped, Escape and the scrim close it, and focus returns to the chip.
 * Contents: the team you are viewing as (switch team), then in focus mode the two public
 * pages; otherwise search, the four tab hubs and the utility pages (lib/nav.js).
 */
import { Suspense, useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight, ExternalLink, Menu, RefreshCw, UserRound, X } from "lucide-react";
import { REFRESH_EVENT, REFRESH_STATE_EVENT } from "./lockin/RefreshControl";
import { startOverAction } from "@/lib/auth/startOver";
import { PUBLIC_PAGES, chipPageName, primarySurfaces, tabOf, utilitySurfaces } from "@/lib/nav";
import { cn } from "@/lib/ui";
import { iconForSurface } from "./nav-icons";
import { TeamAvatar } from "./TeamAvatar";
import { SearchPanel } from "./SearchPanel";

export const APP_CONTENT_ID = "app-content";

const DESK_SEARCH_PARAM = "find";

const subscribeRefresh = (cb) => {
  window.addEventListener(REFRESH_STATE_EVENT, cb);
  return () => window.removeEventListener(REFRESH_STATE_EVENT, cb);
};
const readRefresh = () => window.__parquetRefresh ?? null;

/** One row of the menu: icon, label, optional sub-line and open-calls badge. */
function MenuRow({ href, label, sub = null, Icon, active, badge = null }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn("flex min-h-12 items-center gap-3 px-3.5 py-2 transition-colors hover:bg-surface-2", active && "bg-accent-wash")}
    >
      <Icon size={18} aria-hidden="true" className={cn("shrink-0", active ? "text-accent-text" : "text-secondary")} />
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-ink">
          {label}
          {badge ? <span className="sr-only">, {badge} {badge === 1 ? "call" : "calls"} open</span> : null}
        </span>
        {sub && <span className="block text-meta text-secondary">{sub}</span>}
      </span>
      {badge ? <span aria-hidden="true" className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 figure text-micro font-bold text-accent-ink">{badge}</span> : <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-faint" />}
    </Link>
  );
}

/** This Week's row keeps a what-if (?assume=) set on This Week's own pages. Inside Suspense. */
function WeekRow({ pathname, ...props }) {
  const search = useSearchParams();
  const assume = search?.get("assume");
  const onWeek = pathname === "/" || pathname === "/lockin";
  if (!assume || !onWeek) return <MenuRow {...props} />;
  return <MenuRow {...props} href={`/?assume=${assume}`} badge={null} />;
}

export function Desk({ data }) {
  const focus = !!data?.focus;
  const pathname = usePathname() ?? "/";
  const [openOn, setOpenOn] = useState(null);
  const expanded = openOn === pathname;
  const panelRef = useRef(null);
  const buttonRef = useRef(null);
  const panelId = useId();
  const seat = data?.seat ?? null;
  const toDecide = data?.bug?.toDecide > 0 ? data.bug.toDecide : null;

  const close = useCallback(() => {
    setOpenOn(null);
    buttonRef.current?.focus();
  }, []);

  // D156: the page's refresh (the lock page announces one), shown as the menu's first row
  const refresh = useSyncExternalStore(subscribeRefresh, readRefresh, () => null);

  useEffect(() => {
    const content = document.getElementById(APP_CONTENT_ID);
    if (!content) return;
    content.inert = expanded;
    return () => {
      content.inert = false;
    };
  }, [expanded]);

  useEffect(() => {
    if (!expanded) return;
    panelRef.current?.focus();
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab") return;
      const root = panelRef.current?.parentElement;
      if (!root) return;
      const items = Array.from(root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !root.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [expanded, close]);

  const activeTab = tabOf(pathname);
  const pages = focus ? PUBLIC_PAGES.map(({ week, ...p }) => ({ ...p, badge: week ? toDecide : null })) : null;
  const pageName = seat ? chipPageName(pathname) : null;

  return (
    <>
      {expanded && <div aria-hidden="true" onClick={close} className="desk-scrim fixed inset-0 z-40 bg-black/60" />}
      <nav aria-label="Primary" className="pointer-events-none fixed inset-x-0 top-0 z-50 pt-[env(safe-area-inset-top)]">
        <div className="relative mx-auto flex h-[var(--header-h)] w-full max-w-2xl items-center justify-end px-4 sm:px-6">
          <button
            ref={buttonRef}
            type="button"
            aria-expanded={expanded}
            aria-controls={panelId}
            onClick={() => (expanded ? close() : setOpenOn(pathname))}
            className="pointer-events-auto relative -mr-1.5 flex min-h-11 max-w-[60%] items-center gap-2 rounded-full bg-surface py-1 pl-1 pr-2.5 transition-colors hover:bg-surface-2"
          >
            {seat ? (
              <TeamAvatar name={seat.label} avatarId={seat.avatarId} teamLogoUrl={seat.teamLogoUrl} size="sm" className="shrink-0 rounded-full" />
            ) : (
              <span className="flex size-8 items-center justify-center">
                <Menu size={18} aria-hidden="true" className="text-secondary" />
              </span>
            )}
            {/* the name wraps to a second line rather than truncating (D111) */}
            {/* D160 (WCAG 2.5.3): the name is what it shows, after an sr-only "Menu, viewing as" */}
            {/* D163: on Lock or Hold and EZ Bets the chip names the page; the team stays in the avatar and the sr-only lead */}
            <span className="min-w-0 text-left text-meta font-semibold leading-[14px] text-ink">
              {pageName ? (
                <>
                  {/* the page name last, so the name reads cleanly: "Menu, viewing as <team>, on Lock or Hold" */}
                  <span className="sr-only">Menu, viewing as {seat.label}, on </span>
                  {pageName}
                </>
              ) : seat ? (
                <>
                  <span className="sr-only">Menu, viewing as </span>
                  {seat.label}
                </>
              ) : (
                "Menu"
              )}
            </span>
            <ChevronDown size={16} aria-hidden="true" className={cn("shrink-0 text-secondary transition-transform", expanded && "rotate-180")} />
            {toDecide && !expanded ? <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-accent ring-2 ring-bg" /> : null}
          </button>
          {expanded && (
            <div
              id={panelId}
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              tabIndex={-1}
              className="desk-drawer pointer-events-auto absolute right-2 top-[calc(var(--header-h)-2px)] flex w-[min(24rem,calc(100vw-1rem))] flex-col rounded-sheet bg-surface-2 shadow-[var(--shadow-pop)] outline-none sm:right-4"
            >
              <div className="flex items-center justify-between px-4 pt-3">
                <h2 className="text-lede font-semibold text-ink">Menu</h2>
                <button type="button" onClick={close} aria-label="Close the menu" className="-mr-2 flex size-11 items-center justify-center rounded-full text-muted transition-colors hover:text-ink">
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
              <div className="max-h-[calc(100dvh-var(--header-h)-4rem-env(safe-area-inset-bottom)-env(safe-area-inset-top))] space-y-3 overflow-y-auto overscroll-contain px-3 pb-3">
                {refresh && (
                  <button
                    type="button"
                    disabled={refresh.disabled || refresh.pending}
                    onClick={() => {
                      window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
                      close();
                    }}
                    className="flex min-h-12 w-full items-center gap-3 rounded-card bg-surface px-3.5 py-2 text-left transition-colors hover:bg-elevated disabled:opacity-60"
                  >
                    <RefreshCw size={18} aria-hidden="true" className={cn("shrink-0 text-ink", refresh.pending && "animate-spin motion-reduce:animate-none")} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-body font-semibold text-ink">{refresh.pending ? "Updating" : "Refresh"}</span>
                      <span className="block figure text-meta text-secondary">
                        {refresh.live ? "Live · " : ""}as of {refresh.asOfText}
                        {refresh.disabled ? " · sample week" : ""}
                      </span>
                    </span>
                  </button>
                )}
                <Link href="/teams" className="flex min-h-12 items-center gap-3 rounded-card bg-surface px-3.5 py-2 transition-colors hover:bg-elevated">
                  {seat ? <TeamAvatar name={seat.label} avatarId={seat.avatarId} teamLogoUrl={seat.teamLogoUrl} size="xs" className="size-6 shrink-0 rounded-full" /> : <UserRound size={18} aria-hidden="true" className="shrink-0 text-secondary" />}
                  <span className="min-w-0 flex-1">
                    <span className="block text-meta text-secondary">{seat ? "Viewing as" : "No team picked yet"}</span>
                    <span className="block text-body font-semibold text-ink">{seat ? seat.label : "Pick your team"}</span>
                  </span>
                  <span className="shrink-0 text-meta font-semibold text-accent-text">{seat ? "Switch" : "Pick"}</span>
                </Link>
                {pages ? (
                  <ul className="divide-y divide-border overflow-hidden rounded-card bg-surface">
                    {pages.map((s) => (
                      <li key={s.href}>
                        <MenuRow {...s} Icon={iconForSurface(s.href)} active={chipPageName(pathname) === s.label} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <>
                    <Suspense fallback={null}>
                      <SearchPanel basePath={pathname} param={DESK_SEARCH_PARAM} />
                    </Suspense>
                    <ul className="divide-y divide-border overflow-hidden rounded-card bg-surface">
                      {primarySurfaces().map((s) => {
                        const row = { href: s.href, label: s.short, sub: s.sub, Icon: iconForSurface(s.href), active: activeTab === s.tab, badge: s.tab === "week" ? toDecide : null };
                        return <li key={s.href}>{s.tab === "week" ? <Suspense fallback={<MenuRow {...row} />}><WeekRow pathname={pathname} {...row} /></Suspense> : <MenuRow {...row} />}</li>;
                      })}
                    </ul>
                    <ul className="divide-y divide-border overflow-hidden rounded-card bg-surface">
                      {/* the menu's own search box and team row already cover these two (D155) */}
                      {utilitySurfaces().filter((s) => s.href !== "/settings" && s.href !== "/teams").map((s) => (
                        <li key={s.href}>
                          <MenuRow href={s.href} label={s.label} sub={s.sub} Icon={iconForSurface(s.href)} active={pathname === s.href} />
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {(data?.focusOn && !focus) || seat?.sleeperHref ? (
                  <ul className="divide-y divide-border overflow-hidden rounded-card bg-surface">
                    {data?.focusOn && !focus && (
                      <li>
                        <form action={startOverAction}>
                          <button type="submit" className="flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-left transition-colors hover:bg-surface-2">
                            <UserRound size={18} aria-hidden="true" className="shrink-0 text-secondary" />
                            <span className="min-w-0 flex-1">
                              <span className="block text-body font-semibold text-ink">See it as a new visitor</span>
                              <span className="block text-meta text-secondary">Signs this browser out: team picker first, password needed again</span>
                            </span>
                          </button>
                        </form>
                      </li>
                    )}
                    {seat?.sleeperHref && (
                      <li>
                        <a href={seat.sleeperHref} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center gap-3 px-3.5 py-2 text-body font-semibold text-ink transition-colors hover:bg-surface-2">
                          <ExternalLink size={18} aria-hidden="true" className="shrink-0 text-secondary" />
                          Open my team in Sleeper
                        </a>
                      </li>
                    )}
                  </ul>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </nav>
    </>
  );
}

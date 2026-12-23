"use client";
/**
 * THE MENU (D155): the team chip in the top-right corner of the header opens it. There is no
 * bottom chrome any more (no tab bar, no scorebug): the whole screen is the page.
 *
 * The chip is fixed over the header's right end, outside #app-content, so the page behind can
 * be made `inert` while the menu is open. The menu is a modal dialog dropping from the chip:
 * focus is trapped, Escape and the scrim close it, and focus returns to the chip.
 * Contents (D188): the team you are viewing as (switch team), then one row per public page
 * (lib/publicPages.js) and, with the password, a Beta row; every other page is in the Beta hub.
 * Rows are an icon and a short label (D186). A full-access visitor can "View as public" (a
 * preview cookie, the password kept); while previewing, a pill at the bottom offers Exit.
 */
import { Suspense, useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Link from "@/components/ui/Link";
import { usePathname, useSearchParams } from "next/navigation";
import { Beaker, ChevronDown, ChevronRight, CircleHelp, ExternalLink, Eye, EyeOff, Menu, RefreshCw, UserRound, X } from "lucide-react";
import { REFRESH_EVENT, REFRESH_STATE_EVENT } from "./lockin/RefreshControl";
import { startOverAction } from "@/lib/auth/startOver";
import { setPublicPreview } from "@/lib/auth/preview";
import { activeMenuHref, chipPageName, isOlderPage, menuRows } from "@/lib/nav";
import { cn } from "@/lib/ui";
import { iconForSurface } from "./nav-icons";
import { TeamAvatar } from "./TeamAvatar";
import { HowToGuide } from "./HowToGuide";
import { GUIDE_EVENT } from "@/lib/guide";

export const APP_CONTENT_ID = "app-content";

/** Where "exit public view" returns: the page asked for (?next= on the picker), else this page. */
function previewBack() {
  const { pathname, search } = window.location;
  if (pathname === "/teams") return new URLSearchParams(search).get("next") || "/";
  return `${pathname}${search}`;
}

/** The preview switch as a form: on (from the menu) or off (the pill and the menu). */
function PreviewForm({ on, className, children, label }) {
  return (
    <form
      action={setPublicPreview}
      onSubmit={(e) => {
        const back = e.currentTarget.elements.namedItem("back");
        if (back) back.value = previewBack();
      }}
    >
      <input type="hidden" name="preview" value={on ? "on" : "off"} />
      <input type="hidden" name="back" defaultValue="/" />
      <button type="submit" aria-label={label} className={className}>
        {children}
      </button>
    </form>
  );
}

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

  const lit = activeMenuHref(pathname);
  const rows = menuRows(!focus);
  const pageName = seat ? chipPageName(pathname) : null;
  // D188: an older page says so in the chip: a beaker and "Beta"
  const older = isOlderPage(pathname);
  const preview = !!data?.preview;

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
                  {older && <Beaker size={13} aria-hidden="true" className="mr-1 inline-block align-[-2px] text-warn" />}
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
                <ul className="divide-y divide-border overflow-hidden rounded-card bg-surface">
                  {rows.map((s) => {
                    const row = { href: s.href, label: s.label, Icon: iconForSurface(s.href), active: lit === s.href, badge: s.week ? toDecide : null };
                    return <li key={s.href}>{s.week ? <Suspense fallback={<MenuRow {...row} />}><WeekRow pathname={pathname} {...row} /></Suspense> : <MenuRow {...row} />}</li>;
                  })}
                </ul>
                <ul className="divide-y divide-border overflow-hidden rounded-card bg-surface">
                  <li>
                    {/* D191: the how-to guide, reopened from here (it opens by itself once after a team is picked) */}
                    <button
                      type="button"
                      onClick={() => {
                        setOpenOn(null);
                        window.dispatchEvent(new CustomEvent(GUIDE_EVENT));
                      }}
                      className="flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-left transition-colors hover:bg-surface-2"
                    >
                      <CircleHelp size={18} aria-hidden="true" className="shrink-0 text-secondary" />
                      <span className="min-w-0 flex-1 text-body font-semibold text-ink">How to</span>
                    </button>
                  </li>
                </ul>
                {data?.canPreview || (data?.focusOn && !focus) || seat?.sleeperHref ? (
                  <ul className="divide-y divide-border overflow-hidden rounded-card bg-surface">
                    {data?.canPreview && (
                      <li>
                        <PreviewForm on={!preview} className="flex min-h-12 w-full items-center gap-3 px-3.5 py-2 text-left transition-colors hover:bg-surface-2">
                          {preview ? <EyeOff size={18} aria-hidden="true" className="shrink-0 text-secondary" /> : <Eye size={18} aria-hidden="true" className="shrink-0 text-secondary" />}
                          <span className="min-w-0 flex-1 text-body font-semibold text-ink">{preview ? "Exit public view" : "View as public"}</span>
                        </PreviewForm>
                      </li>
                    )}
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
      <HowToGuide hasTeam={!!seat} full={!focus} pathname={pathname} sleeperHref={seat?.sleeperHref ?? null} />
      {/* D188: while a full-access visitor previews the public view, this stays on screen, one tap from full view */}
      {preview && (
        <div role="status" aria-label="Public view preview" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center pb-[calc(env(safe-area-inset-bottom)+0.75rem)]" data-preview-pill>
          <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-elevated py-1 pl-3 pr-1 shadow-[var(--shadow-pop)]">
            <Eye size={15} aria-hidden="true" className="shrink-0 text-accent-text" />
            <span className="text-meta font-semibold text-ink">Public view</span>
            <PreviewForm on={false} label="Exit public view" className="ml-1 inline-flex min-h-9 items-center gap-1 rounded-full bg-accent px-3 text-meta font-semibold text-accent-ink transition-colors hover:bg-accent-strong">
              <X size={14} aria-hidden="true" />
              Exit
            </PreviewForm>
          </div>
        </div>
      )}
    </>
  );
}

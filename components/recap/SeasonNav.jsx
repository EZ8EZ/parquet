import Link from "@/components/ui/Link";
import { Landmark } from "lucide-react";
import { cn } from "@/lib/ui";
import { SeasonNavScroll } from "./SeasonNavScroll";

/*
 * THE RECAP'S ONE ROW OF TABS (D214): League history first, then every season, newest first.
 * /recap?season=… and /awards (the history) read as one page: the same row, sticky under the
 * header while the chapter scrolls, one line that scrolls sideways at 390px. Links, not
 * client tabs: each season is its own address, so a shared link opens the season it names.
 */

/** Every season of the chain, newest first: { season, label, finished }. */
export function seasonChips(chain, label) {
  return [...chain].reverse().map((l) => ({ season: l.season, label: label(l.season), finished: l.status === "complete" }));
}

function Chip({ href, on, children }) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={cn(
        "press inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control px-3 text-note font-semibold transition-colors",
        on ? "bg-accent-wash text-accent-text ring-1 ring-inset ring-accent-edge" : "bg-surface text-secondary hover:bg-surface-2 hover:text-ink",
      )}
    >
      {children}
    </Link>
  );
}

/** `active`: a season ("2024") or "history". `historyHref`: where League history lives (/awards). */
export function SeasonNav({ seasons, active, historyHref }) {
  return (
    <SeasonNavScroll className="sticky top-[calc(var(--header-h)+env(safe-area-inset-top))] z-30 -mx-4 mb-3 bg-bg/95 px-4 py-1.5 backdrop-blur sm:-mx-6 sm:px-6">
      <nav aria-label="Seasons" className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1" data-season-nav>
        <Chip href={historyHref} on={active === "history"}>
          <Landmark size={14} aria-hidden="true" />
          History
        </Chip>
        {seasons.map((s) => (
          <Chip key={s.season} href={`/recap?season=${s.season}`} on={s.season === active}>
            {s.label}
            {!s.finished && <span className="font-normal">so far</span>}
          </Chip>
        ))}
      </nav>
    </SeasonNavScroll>
  );
}

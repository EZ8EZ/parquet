import { shownRows } from "@/lib/odds/share";
import { teamColor } from "@/lib/teamColors";

/**
 * The sportsbook ticker over EZ Bets (D219): every posted line on the shown markets, scrolling past
 * like an arena LED ribbon. Pure CSS (app/globals.css .bets-ticker); with reduced motion it stops
 * and scrolls by hand. Hidden from screen readers: the same lines are in the markets below.
 */
export function OddsTicker({ markets }) {
  const items = markets.flatMap((mk) => [{ label: mk.title, key: `${mk.id}-label` }, ...shownRows(mk).map((r) => ({ team: r.team, odds: r.odds, color: teamColor(r.rosterId), key: `${mk.id}-${r.rosterId}` }))]);
  if (items.length === 0) return null;
  const run = (dup) => (
    <ul className="flex shrink-0 items-center" {...(dup ? { "data-dup": "" } : {})}>
      {items.map((it) =>
        it.label ? (
          <li key={it.key} className="mx-3 rounded-full bg-accent px-2 py-0.5 text-micro font-extrabold uppercase tracking-wider text-accent-ink">
            {it.label}
          </li>
        ) : (
          <li key={it.key} className="mx-3 flex items-center gap-1.5 whitespace-nowrap text-meta">
            <span className="size-1.5 rounded-full" style={{ background: it.color, boxShadow: `0 0 8px ${it.color}` }} />
            <span className="font-semibold text-secondary">{it.team}</span>
            <span className="figure font-extrabold text-ink">{it.odds}</span>
          </li>
        ),
      )}
    </ul>
  );
  return (
    <div className="bets-ticker -mx-4 overflow-hidden border-y border-border bg-surface/60 py-2 sm:mx-0 sm:rounded-control sm:border" aria-hidden="true" data-bets-ticker style={{ "--ticker-s": `${Math.max(30, items.length * 2.6)}s` }}>
      <div>
        {run(false)}
        {run(true)}
      </div>
    </div>
  );
}

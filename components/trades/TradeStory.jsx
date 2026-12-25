"use client";
import { useState } from "react";
import { cn, fmtValue } from "@/lib/ui";
import { Chip } from "@/components/ui";
import { LineDot, TradeLine } from "./TradeLine";

const signed = (n) => (n > 0 ? `+${fmtValue(n)}` : n < 0 ? `−${fmtValue(-n)}` : "0");

/**
 * One trade over time (D282): tap a season, and what each side got is priced as it was then. Same line as the
 * list, on this trade's own scale. `v` is lineView().
 */
export function TradeStory({ v }) {
  const [at, setAt] = useState(v.points.length - 1);
  const p = v.points[at];
  const max = Math.max(1, ...v.sides.flatMap((s) => s.net.map(Math.abs)));
  const gotAt = (s) => s.got.reduce((t, a) => t + a.values[at], 0);
  const top = Math.max(1, ...v.sides.flatMap((s) => s.got.flatMap((a) => a.values)));
  return (
    <div data-trade-story>
      <div role="status" className="min-h-[3.25rem]">
        <p className="text-lede font-bold leading-snug text-ink" data-testid="trade-lead">
          {p.name ? (
            <>
              {p.name} ahead by <span className="figure">{fmtValue(p.by)}</span>
            </>
          ) : (
            "Even"
          )}
        </p>
        <p className="text-note text-secondary">
          {p.key === "now" ? "Today" : p.label === "Trade day" ? "The week of the trade" : `At ${p.label} draft prices`}
          {p.about && `, about one ${p.about}`}
        </p>
      </div>
      {v.points.length > 1 ? (
        <div className="relative mt-3">
          <TradeLine v={v} max={max} at={at} className="h-28" />
          <div role="group" aria-label="Price it in" className="flex">
            {v.points.map((q, i) => (
              <button key={q.key} type="button" aria-pressed={i === at} onClick={() => setAt(i)} className={cn("min-h-11 flex-1 text-meta font-semibold", i === at ? "text-ink" : "text-secondary")}>
                {/* the whole column is the target, not just its label */}
                <span aria-hidden="true" className="absolute bottom-0 top-0" style={{ left: `${(i / v.points.length) * 100}%`, width: `${100 / v.points.length}%` }} />
                {q.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-2 text-note text-secondary">There is no price from when this trade was made, so there is nothing to compare today with.</p>
      )}
      {v.skipped.map((x) => (
        <p key={x.season} className="mt-2 text-meta text-secondary">
          {x.season} left out: Sleeper had no price for {x.name} that season.
        </p>
      ))}
      <div className="mt-4 space-y-5">
        {v.sides.map((s) => (
          <section key={s.rosterId} aria-label={s.name}>
            <h2 className="flex items-center justify-between gap-2 text-note font-semibold text-ink">
              <span className="flex items-center gap-1.5">
                <LineDot v={v} s={s} />
                {s.name}
                {s.mine && (
                  <Chip size="sm" tone="accent">
                    You
                  </Chip>
                )}
              </span>
              <span className="figure text-lede">{signed(s.net[at])}</span>
            </h2>
            <p className="text-meta text-secondary">
              Got <span className="figure">{fmtValue(gotAt(s))}</span>, gave <span className="figure">{fmtValue(gotAt(s) - s.net[at])}</span>
            </p>
            <ul className="mt-2 space-y-2.5">
              {s.got.map((a, i) => (
                <li key={`${a.name}-${i}`}>
                  <span className="flex items-baseline justify-between gap-3 text-note">
                    <span className="text-ink">
                      {a.became ? `${a.name}: ${a.became}` : a.name}
                      {a.unknown && <span className="text-secondary"> (no player on record)</span>}
                    </span>
                    <span className="figure font-semibold text-ink">{fmtValue(a.values[at])}</span>
                  </span>
                  {a.from && <span className="block text-meta text-secondary">from {a.from}</span>}
                  {a.odds && (
                    <span className="block text-meta text-secondary" data-testid="pick-odds">
                      {a.odds}
                    </span>
                  )}
                  <span aria-hidden="true" className="mt-1 block h-2 rounded-full bg-elevated">
                    <span className={cn("block h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none", s.mine ? "bg-accent" : "bg-secondary")} style={{ width: `${Math.max(a.values[at] ? 1.5 : 0, (a.values[at] / top) * 100)}%` }} />
                  </span>
                </li>
              ))}
              {!s.got.length && <li className="text-note text-secondary">Nothing on record</li>}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

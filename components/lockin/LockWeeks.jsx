"use client";
import { useState } from "react";
import { CHART_FIELD, CHART_MARK } from "@/lib/chart-colors";
import { fmt } from "@/lib/lockin/view";
import { cn } from "@/lib/ui";
import { Reveal } from "@/components/ui/Motion";

/** Points left on the table by week; tap a week for its split (D221). `weeks` is historyView().weeks. */
export function LockWeeks({ weeks }) {
  const [open, setOpen] = useState(null);
  return (
    <Reveal as="ul" className="mt-3 space-y-1" aria-label="Points between banked and best game, by week" data-lock-weeks>
      {weeks.map((w, i) => {
        const isOpen = open === w.label;
        const split = w.early != null && w.late != null && w.early + w.late > 0;
        return (
          <li key={w.label}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : w.label)}
              className={cn("press grid min-h-9 w-full grid-cols-[4.5rem_1fr_auto] items-center gap-2 rounded-control px-1 text-left text-meta transition-colors hover:bg-surface-2", isOpen && "bg-surface-2")}
            >
              <span className="text-secondary">{w.label}</span>
              <span className="h-2 rounded-full bg-elevated" aria-hidden="true">
                <span className="bar-grow block h-2 rounded-full" style={{ width: `${Math.max(w.widthPct, 1)}%`, background: CHART_MARK, "--d": i }} />
              </span>
              <span className="figure font-semibold text-ink">{fmt(w.value)}</span>
            </button>
            {isOpen && (
              <div className="open-in px-1 pt-1 pb-2 text-micro text-secondary" data-lock-week-detail>
                {split ? (
                  <>
                    <span className="mb-1 flex h-1.5 overflow-hidden rounded-full bg-elevated" aria-hidden="true">
                      <span style={{ width: `${(w.early / (w.early + w.late)) * 100}%`, background: CHART_MARK }} />
                      <span style={{ width: `${(w.late / (w.early + w.late)) * 100}%`, background: CHART_FIELD }} />
                    </span>
                    Locked before a bigger game <span className="figure font-semibold text-ink">{fmt(w.early)}</span> · held past a bigger score{" "}
                    <span className="figure font-semibold text-ink">{fmt(w.late)}</span>
                  </>
                ) : w.official ? (
                  "Exact total from Sleeper's official points; which game was banked, so the split, isn't known for this week."
                ) : (
                  "No split recorded for this week."
                )}
              </div>
            )}
          </li>
        );
      })}
    </Reveal>
  );
}

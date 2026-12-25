import { fmt } from "@/lib/lockin/view";
import { cn } from "@/lib/ui";
import { Opp } from "./Opp";

/** Two games left against one team are one row: the same past meetings, both days named. */
function byTeam(blocks) {
  const seen = new Map();
  for (const b of blocks) {
    const had = seen.get(b.opponent);
    if (had) had.days.push(b.day);
    else seen.set(b.opponent, { ...b, days: [b.day] });
  }
  return [...seen.values()];
}

/**
 * His last meetings with every team he still faces this week (D281), always open and right under the
 * call: a row a team, a column a meeting, oldest first, against the same violet line as the call. Bright
 * columns beat it. History only: it feeds no number. `v` is opponentsAheadView().
 */
export function OpponentHistory({ v }) {
  if (!v.ok) return null;
  const mark = v.line ? fmt(v.line.value) : null;
  return (
    <section className="pb-4" aria-label="Past games against this week's teams" data-opponent-history>
      <h3 className="flex items-baseline justify-between gap-3 border-t border-border pt-3 text-note font-semibold text-ink">
        Past vs these teams
        {mark && (
          <span className={cn("figure flex items-center gap-1.5 font-semibold", v.line.onTable ? "text-accent-text" : "text-secondary")}>
            <span aria-hidden="true" className={cn("h-0.5 w-4 rounded-full", v.line.onTable ? "bg-accent" : "bg-secondary")} />
            {mark}
            {!v.line.onTable && " season avg"}
          </span>
        )}
      </h3>
      <ul className="mt-2 space-y-4">
        {byTeam(v.blocks).map((b) => {
          const old = [...b.rows].reverse();
          const notes = old.filter((r) => r.notes.length);
          return (
            <li key={b.opponent} data-past-team={b.opponent}>
              <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-3">
                <div>
                  <p className="text-body font-semibold leading-tight text-ink">
                    <Opp team={b.opponent} away={b.days.length > 1 ? null : b.away} />
                  </p>
                  <p className="text-meta text-secondary">{b.days.filter(Boolean).join(", ")}</p>
                  {b.n > 0 && mark && (
                    <p className="mt-1 text-meta text-secondary">
                      <span className="figure text-body font-bold text-ink">
                        {b.beat} of {b.n}
                      </span>{" "}
                      beat it
                    </p>
                  )}
                  {b.avg != null && <p className="figure text-meta text-secondary">{fmt(b.avg)} avg</p>}
                </div>
                {b.n ? (
                  <div>
                    <div className="relative grid h-14 grid-cols-5 gap-x-1.5" aria-hidden="true">
                      {old.map((r) => (
                        <span key={r.date} className="relative h-full">
                          <span className={cn("absolute inset-x-1 bottom-0 rounded-t-[4px]", r.beat ? "bg-ink" : "bg-secondary/40")} style={{ height: `${Math.max(3, r.pct)}%` }} />
                        </span>
                      ))}
                      {v.line && <span className={cn("absolute inset-x-0 h-0.5 translate-y-1/2 rounded-full", v.line.onTable ? "bg-accent" : "bg-secondary")} style={{ bottom: `${v.line.pct}%` }} />}
                    </div>
                    <ol className="mt-1 grid grid-cols-5 gap-x-1.5 text-center" aria-label={`Against ${b.opponent}, oldest first`}>
                      {old.map((r) => (
                        <li key={r.date}>
                          <span className={cn("figure block text-note leading-tight", r.beat ? "font-bold text-ink" : "font-semibold text-secondary")}>{fmt(r.fp)}</span>
                          <span className="figure block text-micro leading-tight text-secondary">{r.label}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : (
                  <p className="text-note text-secondary">Never faced them in the seasons on record</p>
                )}
              </div>
              {notes.length > 0 && (
                <ul className="mt-1.5 space-y-0.5 text-meta text-secondary">
                  {notes.map((r) => (
                    <li key={r.date}>
                      <span className="figure font-semibold text-ink">{r.label}</span> {r.notes.join("; ")}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-micro text-secondary">The odds leave this out: past meetings barely predict the next one.</p>
    </section>
  );
}

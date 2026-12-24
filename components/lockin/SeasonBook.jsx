import { ChevronRight } from "lucide-react";
import { Disclosure } from "@/components/ui";
import Link from "@/components/ui/Link";
import { Reveal } from "@/components/ui/Motion";
import { scorecardView } from "@/lib/lockin/callLog";
import { regradeLine } from "@/lib/lockin/regrade";
import { seasonBook } from "@/lib/lockin/seasonBook";
import { cn } from "@/lib/ui";

/** A week's bar: right of the middle line you beat the rule, left the rule beat you. */
function Bar({ row, i }) {
  const w = { width: `${Math.max(row.side === "even" ? 0 : 3, row.widthPct)}%`, "--d": i };
  return (
    <span className="grid h-3 grid-cols-2" aria-hidden="true">
      <span className="flex justify-end border-r border-border-strong">{row.side === "rule" && <span className="bar-grow block h-full rounded-l-full bg-info" style={{ ...w, transformOrigin: "right" }} />}</span>
      <span>{row.side === "you" && <span className="bar-grow block h-full rounded-r-full bg-accent" style={w} />}</span>
    </span>
  );
}

const ROW = "grid min-h-11 w-full grid-cols-[3.25rem_minmax(0,1fr)_3rem_1rem] items-center gap-2 px-3";

/**
 * The History tab (D266): you against the lock rule, a bar a week, each opening that week's Film
 * Room; then how Parquet's own calls did. Everything here is an official total or a graded call.
 */
export function SeasonBook({ scorecard, week }) {
  const b = seasonBook(scorecard?.season, week);
  const calls = scorecardView(scorecard)?.calls ?? null;
  const rules = scorecard?.graded ? regradeLine(scorecard.regrade) : null;
  if (!b && !calls) return <p className="pt-4 text-note text-muted">No finished week to grade yet.</p>;
  return (
    <div className="space-y-3 pt-4">
      {b && (
        <section aria-labelledby="season-book-title" className="overflow-hidden rounded-card bg-surface" data-season-book>
          <h2 id="season-book-title" className="sr-only">
            You against the lock rule
          </h2>
          <div className="flex items-end justify-between gap-3 p-3">
            <p>
              <span className="figure block text-display font-extrabold leading-none text-ink">{b.totalText}</span>
              <span className="mt-1.5 block text-meta text-secondary">vs the lock rule, {b.n === 1 ? "1 week" : `${b.n} weeks`}</span>
            </p>
            <p className="shrink-0 text-right" data-season-rate>
              <span className="figure block text-body font-bold text-ink">{b.perWeekText} a week</span>
              {b.giveText && <span className="figure block text-meta text-secondary">give or take {b.giveText}</span>}
            </p>
          </div>
          <Reveal as="ul" className="border-t border-border py-1" aria-label="You against the lock rule, by week">
            {b.rows.map((r, i) => {
              const inner = (
                <>
                  <span className="figure text-meta text-secondary">{r.label}</span>
                  <Bar row={r} i={i} />
                  <span className="figure text-right text-note font-bold text-ink">{r.text}</span>
                  {r.href ? <ChevronRight size={16} aria-hidden="true" className="text-faint" /> : <span />}
                </>
              );
              return (
                <li key={r.key} data-season-week={r.key}>
                  {r.href ? (
                    <Link href={r.href} className={cn("press transition-colors hover:bg-surface-2", ROW)}>
                      {inner}
                      <span className="sr-only">, open the Film Room</span>
                    </Link>
                  ) : (
                    <div className={ROW}>{inner}</div>
                  )}
                </li>
              );
            })}
          </Reveal>
        </section>
      )}
      {calls && (
        <section aria-labelledby="season-calls-title" className="rounded-card bg-surface p-3" data-season-calls>
          <h2 id="season-calls-title" className="text-meta text-secondary">
            Parquet&apos;s calls
          </h2>
          <p className="mt-0.5 text-body font-semibold text-ink">{calls.headline}</p>
          {calls.sub && <p className="figure mt-0.5 text-meta text-secondary">{calls.sub}</p>}
          {calls.misses.length > 0 && (
            <Disclosure summary="Latest misses" className="-mb-2">
              <ul className="space-y-1">
                {calls.misses.map((m, i) => (
                  <li key={`${i}-${m}`}>{m}</li>
                ))}
              </ul>
            </Disclosure>
          )}
        </section>
      )}
      <Disclosure summary="How these are counted" className="px-1">
        {b && (
          <p>
            Your official weekly total minus what the lock rule would have banked with the same starters, night by night. The rule keeps your final starters all week, so a mid-week swap counts for or against you. It is told who sat out each night, and it does not weigh the matchup. {b.rows.some((r) => !r.href) ? "Weeks shown together have only a joint official total. " : ""}
            {b.missing ? `${b.missing} can't be graded: the lineup, a game log or the official total is missing. ` : ""}
            {b.giveText ? "\"Give or take\" is how far the weekly average could move by luck alone, 19 times in 20." : ""}
          </p>
        )}
        {calls && (
          <p className="mt-1">
            {calls.note} The last call on each score is graded once the week is over: lock is right when the score beat what holding went on to bank, hold when holding banked more, and ties count for neither. What holding banked follows the same rule for the rest of the week.
          </p>
        )}
        {rules && (
          <div className="mt-1" data-regrade>
            <p>{rules.text}</p>
            {rules.moved.length > 0 && <p className="figure mt-1">{rules.moved.map((m) => `Wk ${m.week}: ${sign(-m.before)} is now ${sign(-m.after)}`).join(", ")}</p>}
            {rules.why.map((w) => (
              <p key={w} className="mt-1">
                {w}
              </p>
            ))}
          </div>
        )}
      </Disclosure>
    </div>
  );
}

const sign = (x) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(1)}`;

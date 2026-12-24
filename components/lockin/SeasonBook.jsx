import { Disclosure } from "@/components/ui";
import { scorecardView } from "@/lib/lockin/callLog";
import { regradeLine } from "@/lib/lockin/regrade";
import { seasonBook } from "@/lib/lockin/seasonBook";
import { SeasonRun } from "./SeasonRun";

/**
 * The Season tab (D271): every week, played and to come, on one line (SeasonRun); then how Parquet's own
 * calls did. Finished weeks are official or recorded finals; run: lib/lockin/seasonRun.js.
 */
export function SeasonBook({ scorecard, week, run = null }) {
  const b = seasonBook(scorecard?.season, week);
  const calls = scorecardView(scorecard)?.calls ?? null;
  const rules = scorecard?.graded ? regradeLine(scorecard.regrade) : null;
  if (!run && !calls) return <p className="pt-4 text-note text-muted">No finished week to grade yet.</p>;
  return (
    <div className="space-y-3 pt-4">
      {run && <SeasonRun run={run} locks={b} />}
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
            Locks: your official weekly total minus what the lock rule would have banked with the same starters, night by night. The rule keeps your final starters all week, so a mid-week swap counts for or against you. It is told who sat out each night, and it does not weigh the matchup. {b.rows.some((r) => !r.href) ? "Weeks shown together have only a joint official total. " : ""}
            {b.missing ? `${b.missing} can't be graded: the lineup, a game log or the official total is missing. ` : ""}
            {b.perWeekText} a week{b.giveText ? `, give or take ${b.giveText}: how far that average could move by luck alone, 19 times in 20` : ""}.
          </p>
        )}
        {run?.projected && <p className="mt-1">Hollow dots are projections: this week&apos;s from the scoreboard above, later weeks at each team&apos;s level on the odds board, re-priced on Mondays. Wins expected is what your opponents&apos; levels and yours would usually have brought by now.</p>}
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

import { Disclosure, SectionHeader } from "@/components/ui";
import { scorecardView } from "@/lib/lockin/callLog";
import { regradeLine } from "@/lib/lockin/regrade";
import { cn } from "@/lib/ui";

/**
 * The scorecard (D171): how Parquet's own calls have done since they began to be recorded, and
 * the season so far under the model's replayed per-player rule (the weekly review's rule, every
 * finished week). Two numbers that answer different questions, so they stay apart and labelled.
 */
export function Scorecard({ scorecard }) {
  const v = scorecardView(scorecard);
  if (!v) return null;
  // D243: which rules graded this, and which finished weeks moved when they last changed
  const rules = scorecard.graded ? regradeLine(scorecard.regrade) : null;
  return (
    <section aria-labelledby="scorecard-title" data-scorecard>
      <SectionHeader id="scorecard-title" title="Scorecard" className="mt-2" />
      <div className="space-y-2">
        <div className="rounded-card bg-surface p-3" data-scorecard-calls>
          <p className="text-meta font-semibold text-accent-text">Parquet&apos;s own calls</p>
          <p className="mt-0.5 text-body font-semibold text-ink">{v.calls.headline}</p>
          {v.calls.sub && <p className="mt-0.5 text-meta text-secondary">{v.calls.sub}</p>}
          {v.calls.misses.length > 0 && (
            <ul className="mt-2 space-y-1" aria-label="Latest misses">
              {v.calls.misses.map((m, i) => (
                <li key={`${i}-${m}`} className="text-meta text-secondary">
                  Missed: {m}
                </li>
              ))}
            </ul>
          )}
        </div>
        {v.season && (
          <div className="rounded-card bg-surface p-3" data-scorecard-season>
            <p className="text-meta font-semibold text-info">The model&apos;s rule, replayed</p>
            <p className="mt-0.5 text-body font-semibold text-ink">{v.season.headline}</p>
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="By week, the rule against your calls">
              {v.season.weeks.map((w) => (
                <li key={w.week} className={cn("figure rounded-full px-2 py-0.5 text-micro font-semibold", w.tone === "rule" ? "bg-info-wash text-info" : w.tone === "you" ? "bg-positive-wash text-positive" : "bg-surface-2 text-muted")}>
                  Wk {w.week} {w.text}
                </li>
              ))}
            </ul>
            {rules && (
              <div className="mt-2 border-t border-border pt-2" data-regrade>
                <p className="text-meta text-secondary">{rules.text}</p>
                {rules.moved.length > 0 && (
                  <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="Weeks whose grade moved under today's rules">
                    {rules.moved.map((m) => (
                      <li key={m.week} className="figure rounded-full bg-warn-wash px-2 py-0.5 text-micro font-semibold text-warn">
                        Wk {m.week} {m.before > 0 ? "+" : m.before < 0 ? "−" : ""}
                        {Math.abs(m.before).toFixed(1)} → {m.after > 0 ? "+" : m.after < 0 ? "−" : ""}
                        {Math.abs(m.after).toFixed(1)}
                      </li>
                    ))}
                  </ul>
                )}
                {rules.why.length > 0 && (
                  <ul className="mt-1.5 space-y-0.5" aria-label="What changed in the rules">
                    {rules.why.map((w) => (
                      <li key={w} className="text-micro text-secondary">
                        {w}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
        <Disclosure summary="How these are counted" className="mt-1">
          <p>
            {v.calls.note}
            {v.season ? ` ${v.season.note}` : ""}
          </p>
          <p className="mt-1">
            Parquet&apos;s own calls: every ten minutes the call the board shows is saved. For each player and tip-off the call standing just before the tip is graded. Lock is right when the score on the table was at least what holding went on to bank; hold is right when holding banked more. What holding banked follows the model&apos;s rule for the rest of his week, so a hold call is not judged by later choices.
          </p>
          <p className="mt-1">
            The replay is the weekly review&apos;s rule (per player, night by night, only what was known then) over every finished week with a live copy. It is not the in-app call, which also weighs the lineup and the matchup; nothing recorded those before the log began. Banked is the official weekly total where the standings give one.
          </p>
        </Disclosure>
      </div>
    </section>
  );
}

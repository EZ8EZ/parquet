import { AlertTriangle } from "lucide-react";
import { Disclosure, SectionHeader } from "@/components/ui";
import { reviewView } from "@/lib/lockin/review";
import { cn } from "@/lib/ui";

/**
 * Last week, call by call (D147): the result, what the model's per-player rule would have
 * banked instead, and each call where the rule and the manager parted, biggest swing first.
 * Read from the snapshot job's last live copy of the week, because Sleeper re-serves finished
 * lock-in weeks with recomputed scores. Left out when there is no live copy.
 */
export function WeekReview({ review }) {
  const v = reviewView(review);
  if (!v) return null;
  return (
    <section aria-labelledby="week-review-title" data-week-review>
      <SectionHeader id="week-review-title" title={v.title} className="mt-2" />
      <div className="rounded-card bg-surface p-3">
        {v.result && <p className="text-meta text-secondary">{v.result}</p>}
        <p className="mt-0.5 text-body font-semibold text-ink">{v.headline}</p>
        {v.flips && <p className="mt-0.5 text-note text-ink">Enough to win, with their score as it was.</p>}
        {v.gapShort && (
          <p className="mt-1 flex gap-1.5 text-meta text-warn" data-review-gap>
            <AlertTriangle size={14} aria-hidden="true" className="mt-px shrink-0" />
            <span>{v.gapShort}</span>
          </p>
        )}
        {v.calls.length > 0 && (
          <ul className="mt-3 space-y-2" aria-label="Calls where the rule and you differed">
            {v.calls.map((c) => (
              <li key={c.playerId} className="rounded-control bg-surface-2 p-3">
                <p className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 text-note">
                    <span className="text-secondary">{c.slot} · </span>
                    <span className="font-semibold text-ink">{c.name}</span>
                  </span>
                  <span className={cn("figure shrink-0 text-body font-bold", c.tone === "gain" ? "text-ink" : c.tone === "loss" ? "text-secondary" : "text-muted")}>{c.diffText}</span>
                </p>
                <p className="mt-1 text-meta text-secondary">{c.text}</p>
                <p className="mt-1 text-micro text-muted">Games: {c.games.map((g) => (g.fp == null ? "DNP" : g.fp.toFixed(1))).join(" · ")}</p>
              </li>
            ))}
          </ul>
        )}
        <Disclosure summary="How this is counted" className="mt-1">
          <p>
            The rule is the model&apos;s per-player lock rule, replayed night by night with only what was known then: his form up to that game, the games he had left, and whether he played that night. Lock when the score on the table is at least what holding is worth. It is not the in-app call, which also weighs the rest of the lineup and the matchup; nothing recorded those calls at the time.
          </p>
          <p className="mt-1">
            Sleeper keeps only the final lineup, so each slot is read as its final starter&apos;s for the whole week. Scores are from the live copy taken during the week{v.asOf ? ` (last ${v.asOf.slice(0, 10)})` : ""}, because Sleeper later re-serves past lock-in weeks with different numbers.
            {v.missing ? ` ${v.missing} slot${v.missing === 1 ? "" : "s"} left out (no game played, or the player has left the roster).` : ""}
          </p>
          {v.provedNote && <p className="mt-1">{v.provedNote}</p>}
          {v.gapNote && <p className="mt-1">{v.gapNote}</p>}
          {v.same.length > 0 && <p className="mt-1">Same call as the rule: {v.same.join(", ")}.</p>}
        </Disclosure>
      </div>
    </section>
  );
}

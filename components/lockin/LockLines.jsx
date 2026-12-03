import { cn } from "@/lib/ui";
import { fmt, lockLineView } from "@/lib/lockin/view";
import { Opp } from "./Opp";

/**
 * His lock lines (D165): for each game he has left, the score that would be worth locking
 * after it, so the owner's own "I want 33 from him before I lock" can be read against the
 * model's. The lines come from his own games (this slot alone); the model's call also weighs
 * the other open slots, so it can differ, and the note says so.
 */
export function LockLines({ card, className }) {
  const v = lockLineView(card);
  if (!v) return null;
  return (
    <section className={cn("rounded-control bg-surface-2 p-3", className)} data-lock-lines aria-label={`${card.name}: score worth locking`}>
      <p className="text-note font-semibold text-ink">Worth locking at</p>
      {v.now && (
        <p className="mt-1 text-meta text-ink" data-lock-line-now={v.now.clears ? "clears" : "short"}>
          Now: <span className="figure font-semibold">{fmt(v.now.x)}</span> on the table against a line of <span className="figure font-semibold">{fmt(v.now.line)}</span>, {v.now.clears ? "at or above it" : "below it"}.
        </p>
      )}
      <ul className="mt-2 divide-y divide-border">
        {v.rows.map((r) => (
          <li key={r.date} className="flex items-baseline justify-between gap-3 py-1.5">
            <span className="min-w-0 text-meta text-secondary">
              After {r.day}
              {r.opponent && (
                <>
                  {" "}
                  <Opp team={r.opponent} away={r.away} />
                </>
              )}
              <span className="block text-micro text-faint">{r.sub}</span>
            </span>
            <span className={cn("figure shrink-0 text-body font-bold", r.last || r.out ? "text-secondary" : "text-ink")}>{r.text}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-micro text-secondary">
        {v.meanText ? `He's expected ${v.meanText} a game when he plays. ` : ""}
        {"Each line counts the chance of a better game later and the chance he misses games. From his own games only; the model's call also weighs your other open slots."}
      </p>
    </section>
  );
}

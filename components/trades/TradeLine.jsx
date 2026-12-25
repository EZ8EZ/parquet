import { heightOf } from "@/lib/tradetracker/board";
import { cn } from "@/lib/ui";

const tone = (v, s) => (s.mine ? "accent" : s === v.sides[0] ? "ink" : s === v.sides[v.sides.length - 1] ? "faint" : "them");
const STROKE = { accent: "stroke-accent", ink: "stroke-ink", faint: "stroke-faint", them: "stroke-them" };
const FILL = { accent: "bg-accent", ink: "bg-ink", faint: "bg-faint", them: "bg-them" };

/** Which line is whose, beside a team's name. Only three teams need telling apart. */
export function LineDot({ v, s }) {
  return v.teams > 2 ? <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", FILL[tone(v, s)])} /> : null;
}

/**
 * Who was ahead, from the day of the trade to today (D282): a line a team around an even middle. A two-team
 * trade is one line, since the other side is its mirror: whoever is ahead now is on top, so a line that starts at
 * the bottom is a trade that turned. `v` is lineView(); `at` lights one point.
 */
export function TradeLine({ v, max, at = null, className }) {
  const n = v.points.length;
  const x = (i) => (n === 1 ? 50 : ((i + 0.5) / n) * 100);
  const sides = v.teams === 2 ? v.sides.slice(0, 1) : v.sides;
  return (
    <div className={cn("relative", className)} aria-hidden="true">
      {at != null && <span className="absolute inset-y-0 rounded-[6px] bg-elevated transition-[left] duration-200 motion-reduce:transition-none" style={{ left: `${(at / n) * 100}%`, width: `${100 / n}%` }} />}
      <span className="absolute inset-x-0 top-1/2 h-px bg-border-strong" />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        {[...sides].reverse().map((s) => (
          <polyline
            key={s.rosterId}
            points={s.net.map((v_, i) => `${x(i)},${100 - heightOf(v_, max)}`).join(" ")}
            fill="none"
            vectorEffect="non-scaling-stroke"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            className={STROKE[tone(v, s)]}
          />
        ))}
      </svg>
      {[...sides].reverse().map((s) =>
        s.net.map((v_, i) => (
          <span
            key={`${s.rosterId}-${i}`}
            className={cn("absolute -translate-x-1/2 translate-y-1/2 rounded-full", i === (at ?? n - 1) ? "size-3" : "size-2", FILL[tone(v, s)])}
            style={{ left: `${x(i)}%`, bottom: `${heightOf(v_, max)}%` }}
          />
        )),
      )}
    </div>
  );
}

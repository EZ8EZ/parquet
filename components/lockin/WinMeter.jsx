"use client";
import { CountUp } from "@/components/ui/Motion";
import { cn } from "@/lib/ui";
import { deltaText, winText } from "@/lib/lockin/scenario";
import { useScenarios } from "./Scenarios";

const whole = (n) => String(Math.round(n));

/** The hero win chance: counts to its new value when a lock or a scenario changes it. */
export function WinFigure({ value, className }) {
  const n = Math.round(value * 100);
  return (
    <span className={cn(n >= 55 ? "text-positive" : n <= 45 ? "text-negative" : "text-ink", "transition-colors duration-500", className)}>
      {winText(value) === String(n) ? <CountUp value={n} format={whole} /> : winText(value)}
      <span className="text-[0.6em] font-bold">%</span>
    </span>
  );
}

/** A whole number that counts to its new value. */
export const Tick = ({ value }) => <CountUp value={Math.round(value)} format={whole} />;

/**
 * Your win chance on one 0 to 100 bar, the middle marked. `other` is where it lands if every score
 * whose lock nobody can see is locked: the ground between the two is hatched, neither yours nor theirs.
 */
export function TugBar({ value, ghost = null, className }) {
  const n = Math.round(value * 100);
  const g = ghost == null ? n : Math.round(ghost * 100);
  const at = (v) => `${v - 100}%`;
  return (
    <div role="img" aria-label={g === n ? `Rough win chance ${n} percent` : `Rough win chance ${n} percent, ${g} if their unknown scores are locked`} className={cn("relative h-2.5", className)}>
      <div className="absolute inset-0 overflow-hidden rounded-full bg-them/70">
        {g !== n && <span className="tug hatch absolute inset-0" style={{ translate: at(Math.max(g, n)) }} />}
        {/* a soft edge: the estimate is rough, so the boundary is not drawn sharp */}
        <span className="tug absolute inset-0 bg-accent" style={{ translate: at(Math.min(g, n)) }}>
          {g === n && <span className="absolute inset-y-0 -right-4 w-8 bg-gradient-to-r from-accent to-transparent blur-[3px]" />}
        </span>
      </div>
      <span aria-hidden="true" className="absolute -bottom-1 -top-1 left-1/2 w-0.5 -translate-x-1/2 rounded-full bg-ink ring-2 ring-surface" />
    </div>
  );
}

/**
 * The board's win chance with the one thing it cannot know: the app assumes their unknown scores
 * are not locked, so the figure is one end of a range. The bar shows the other end too (all of them
 * locked), worked out with the page (D254), and the line under it wears the bar's own hatching.
 */
export function HeroMeter({ win }) {
  const s = useScenarios();
  const n = s?.unknownCount ?? 0;
  const other = n ? s.rangeWin ?? null : null;
  const d = deltaText(other, win);
  const scores = n === 1 ? "their 1 unknown score is" : `their ${n} unknown scores are`;
  return (
    <div className="mt-3">
      <TugBar value={win} ghost={other} />
      {other != null && (
        <p className="mt-2 flex items-center justify-center gap-1.5 text-meta text-muted" data-lock-range>
          {d == null ? (
            <>Same if {scores} locked</>
          ) : (
            <>
              <span aria-hidden="true" className="hatch size-3 shrink-0 rounded-[3px]" />
              <span>
                <span className="figure font-bold text-ink">{winText(other)}%</span> if {scores} locked
              </span>
            </>
          )}
        </p>
      )}
    </div>
  );
}

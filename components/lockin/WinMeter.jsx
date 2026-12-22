"use client";
import { CountUp } from "@/components/ui/Motion";
import { cn } from "@/lib/ui";
import { deltaText } from "@/lib/lockin/scenario";
import { useScenarios } from "./Scenarios";

const whole = (n) => String(Math.round(n));

/** The hero win chance: counts to its new value when a lock or a scenario changes it. */
export function WinFigure({ value, className }) {
  const n = Math.round(value * 100);
  return (
    <span className={cn(n >= 55 ? "text-positive" : n <= 45 ? "text-negative" : "text-ink", "transition-colors duration-500", className)}>
      <CountUp value={n} format={whole} />
      <span className="text-[0.6em] font-bold">%</span>
    </span>
  );
}

/** A whole number that counts to its new value. */
export const Tick = ({ value }) => <CountUp value={Math.round(value)} format={whole} />;

/** You against them on one bar. It slides rather than jumps; `ghost` marks where another scenario would put it. */
export function TugBar({ value, ghost = null, className }) {
  const n = Math.round(value * 100);
  const at = (v) => `${v - 100}%`;
  return (
    <div role="img" aria-label={`Rough win chance ${n} percent`} className={cn("relative h-2.5 overflow-hidden rounded-full bg-them", className)}>
      {/* the span between the two readings: the part of the bar nobody can settle from Sleeper's data */}
      {ghost != null && <span className="tug absolute inset-0 bg-accent/45" style={{ translate: at(Math.round(Math.max(ghost, value) * 100)) }} />}
      {/* a soft edge: the estimate is rough, so the boundary is not drawn sharp */}
      <span className="tug absolute inset-0 bg-accent" style={{ translate: at(ghost != null ? Math.round(Math.min(ghost, value) * 100) : n) }}>
        <span className="absolute inset-y-0 -right-4 w-8 bg-gradient-to-r from-accent to-transparent blur-[3px]" />
      </span>
    </div>
  );
}

/**
 * The board's win chance with the one thing it cannot know: the app assumes their unknown scores
 * are not locked, so the figure is one end of a range. The other end (all of them locked) fills in
 * once the page is up. The bar shows both.
 */
export function HeroMeter({ win }) {
  const s = useScenarios();
  const other = s?.unknownCount ? s.ifLocked?.win ?? null : null;
  const n = s?.unknownCount ?? 0;
  const d = deltaText(other, win);
  return (
    <div className="mt-3">
      <TugBar value={win} ghost={other} />
      {n > 0 && !s.failed && (
        <p className="mt-1.5 min-h-4 text-center text-micro text-secondary" data-lock-range>
          {other == null ? (
            <>Checking {n === 1 ? "their unknown score" : `their ${n} unknown scores`}…</>
          ) : d == null ? (
            <>Same whether or not {n === 1 ? "their unknown score is" : `their ${n} unknown scores are`} locked</>
          ) : (
            <span className="swap-in inline-block">
              <span className="figure font-semibold text-ink">{Math.round(other * 100)}%</span> if {n === 1 ? "their unknown score is" : `their ${n} unknown scores are`} already locked
            </span>
          )}
        </p>
      )}
    </div>
  );
}

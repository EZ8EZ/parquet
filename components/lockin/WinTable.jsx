import { Info } from "lucide-react";
import { Disclosure } from "@/components/ui";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { cn } from "@/lib/ui";
import { winTable } from "@/lib/lockin/matchupView";
import { DeckTrigger } from "./PlayerDeck";

const CALLS = { lock: "Lock now", wait: "At the deadline", hold: "Hold", reuse: "Sub out" };
const GRID = "grid grid-cols-[6.5rem_minmax(0,1fr)_3.25rem] items-center gap-x-2";

/** One choice on the 0 to 100 track: the violet line is following every call, the dot is this change. */
function Choice({ label, c, base, title = null }) {
  const at = (v) => `${v * 100}%`;
  const low = Math.min(c.value, base);
  return (
    <li className={cn(GRID, "min-h-9")} data-whatif-row={c.noise ? "noise" : c.delta > 0 ? "above" : "real"}>
      {title && <span className="col-span-3 pt-2 text-meta font-semibold text-ink">{title}</span>}
      <span className="text-meta text-ink">{label}</span>
      <span aria-hidden="true" className="relative block h-5">
        <span className="absolute inset-x-0 top-1/2 h-px bg-border-strong" />
        {!c.noise && <span className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-ink/60" style={{ left: at(low), width: at(Math.abs(c.value - base)) }} />}
        <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-accent" style={{ left: at(base) }} />
        <span className={cn("absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2", c.noise ? "border-secondary bg-surface" : "border-ink bg-ink")} style={{ left: at(c.value) }} />
      </span>
      <span className="text-right">
        <span className={cn("figure text-body", c.noise ? "text-micro font-semibold text-secondary" : "font-bold text-ink")}>{c.noise ? "≈ same" : c.pct}</span>
        <span className="sr-only">{c.noise ? ` ${c.pct}` : `, ${c.sr}`}</span>
      </span>
    </li>
  );
}

/**
 * Rough win chance by call (D280): one violet line for following every call, and a dot for each single
 * change to the plan. How far a dot sits from the line is what that change is worth. The model's own
 * choice is the line itself: it rests on expected points, not on the dot furthest right.
 */
export function WinTable({ desk }) {
  const t = winTable(desk);
  if (!t) return null;
  return (
    <section aria-labelledby="wintable-title" data-whatif="full" className="pt-3">
      <h2 id="wintable-title" className="sr-only">
        Rough win chance by call
      </h2>
      <div className="rounded-card bg-surface px-3.5 py-3">
        <div className={GRID} data-whatif-base>
          <span className="text-meta font-semibold text-ink">Every call followed</span>
          <span aria-hidden="true" className="relative block h-5">
            <span className="absolute inset-x-0 top-1/2 h-px bg-border-strong" />
            <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-accent" style={{ left: `${t.base * 100}%` }} />
          </span>
          <span className="figure text-right text-lede font-bold text-accent-text">{t.basePct}</span>
        </div>
        <ul>
          {t.rows.map((r) => (
            <li key={r.playerId} className="mt-2 border-t border-border pt-1" data-whatif-player>
              <DeckTrigger playerId={r.playerId} hint="Show details" className="flex min-h-11 w-full items-center gap-2 rounded-control text-left">
                <PlayerAvatar name={r.name} team={r.team} playerId={r.playerId} size="sm" decorative />
                <span className="min-w-0 flex-1 text-note font-semibold text-ink">{r.name}</span>
                <span className="figure text-meta text-secondary" data-whatif-plan>
                  {CALLS[r.plan]} · {r.xText}
                </span>
              </DeckTrigger>
              <ul aria-label={`If you change ${r.name}`}>
                {r.others.map((c) => (
                  <Choice key={c.key} label={CALLS[c.key]} c={c} base={t.base} />
                ))}
              </ul>
            </li>
          ))}
        </ul>
        {t.swaps.length > 0 && (
          <div className="mt-2 border-t border-border pt-3">
            <h3 className="text-note font-semibold text-ink">Swaps tonight</h3>
            <ul className="mt-1">
              {t.swaps.map((s) => (
                <Choice
                  key={s.id}
                  title={s.text}
                  c={s}
                  base={t.base}
                  label={
                    <span className="figure text-secondary" data-swap-points={s.inPlan || !s.points?.real ? "same" : s.points.delta > 0 ? "up" : "down"}>
                      {s.inPlan ? "in the plan" : s.points?.text}
                    </span>
                  }
                />
              ))}
            </ul>
          </div>
        )}
      </div>

      <Disclosure summary="How far to trust these" className="mt-3" icon={<Info size={14} />}>
        <p>Each dot changes one call and keeps the rest. A hollow dot is inside the simulation&apos;s noise.</p>
        <p className="mt-1">Rough: close to right near 0% and 100%, off by up to about 19 points in between.</p>
        <p className="mt-1">In backtests on 240 team-weeks, making calls by win chance did not win more matchups than the model&apos;s points lean, so the model&apos;s call stands even when a dot sits to the right of the line.</p>
        {t.doNothingPct && <p className="mt-1">If you made no further move this week: {t.doNothingPct}.</p>}
      </Disclosure>
    </section>
  );
}

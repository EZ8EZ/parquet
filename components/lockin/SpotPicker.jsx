"use client";
import { useId, useState } from "react";
import { ArrowRight } from "lucide-react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { marks20 } from "@/lib/lockin/marks20";
import { cn } from "@/lib/ui";
import { Listed } from "./Decision";

/** A chance as 20 marks and its figure: the filled ones are the times it happens. */
function Odds({ label, p, pctText }) {
  const n = marks20(p);
  if (n == null) return null;
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-meta text-secondary">{label}</p>
        <span aria-hidden="true" className="mt-1.5 grid grid-cols-[repeat(20,minmax(0,1fr))] gap-[3px]">
          {Array.from({ length: 20 }, (_, i) => (
            <span key={i} className={cn("aspect-square rounded-full transition-colors duration-200 motion-reduce:transition-none", i < n ? "bg-info" : "bg-elevated")} style={{ transitionDelay: `${i * 12}ms` }} />
          ))}
        </span>
      </div>
      <span className="figure min-w-14 shrink-0 whitespace-nowrap text-right text-score font-bold text-ink">{pctText}</span>
    </div>
  );
}

/**
 * Who would take the spot: a face, a chance and a tip each, the picked one drawn out below. The player already in
 * the spot is last, when they could come back to it. Native radios, so arrow keys and screen readers just work.
 */
export function SpotPicker({ options, xText }) {
  const [id, setId] = useState(options[0].playerId);
  const name = useId();
  const o = options.find((k) => k.playerId === id) ?? options[0];
  return (
    <section className="mt-4" data-spot-picker>
      <div role="radiogroup" aria-label={`Who could top ${xText} in this spot`} data-rail className="no-scrollbar -mx-1 flex overflow-x-auto px-1">
        {options.map((k) => {
          const on = k.playerId === o.playerId;
          return (
            <label
              key={k.playerId}
              className={cn(
                "press relative flex min-h-24 min-w-[4.25rem] flex-1 cursor-pointer select-none flex-col items-center gap-1 rounded-t-card px-1 pb-2 pt-3 text-center has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-accent-text",
                on && "bg-surface-2",
              )}
            >
              <input type="radio" name={name} value={k.playerId} checked={on} onChange={() => setId(k.playerId)} className="sr-only" />
              <PlayerAvatar name={k.name} playerId={k.playerId} size="md" decorative className={on ? undefined : "opacity-70"} />
              <span className={cn("max-w-full break-words text-meta font-semibold leading-tight", on ? "text-ink" : "text-secondary")}>{k.last}</span>
              <span className={cn("figure text-body font-bold leading-none", on ? "text-info" : "text-muted")}>
                <span className="sr-only">, </span>
                {k.beatPct ?? "—"}
              </span>
              <span className="text-micro text-secondary">{k.self ? "own games" : k.tip}</span>
            </label>
          );
        })}
      </div>
      <div className="space-y-3 rounded-b-card bg-surface-2 px-3.5 pb-3.5 pt-3" aria-live="polite" data-spot-pick={o.playerId}>
        <Odds label={o.self ? `Tops ${xText} in the games left` : `Tops ${xText} this week`} p={o.beat} pctText={o.beatPct} />
        <Odds label={`${o.first} is worth locking`} p={o.lock} pctText={o.lockPct} />
        <p className="flex flex-wrap items-center gap-x-1.5 text-meta text-secondary">
          <span>{[o.when ? `${o.self ? "Next" : "Tips"} ${o.when}` : null, o.games ? `${o.games} ${o.games === 1 ? "game" : "games"} left` : null].filter(Boolean).join(" · ")}</span>
          <Listed status={o.status} />
        </p>
        {o.moves.length > 0 && (
          <ul aria-label="Lineup moves first" className="flex flex-wrap gap-1.5" data-spot-moves>
            {o.moves.map((m) => (
              <li key={m.playerId} className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-elevated py-1 pl-1 pr-3 text-meta font-semibold text-ink">
                <PlayerAvatar name={m.last} playerId={m.playerId} size="xs" decorative />
                {m.last} {m.from}
                <ArrowRight size={12} aria-hidden="true" />
                <span className="sr-only">to</span>
                {m.to}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

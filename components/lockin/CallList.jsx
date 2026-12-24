"use client";
import { AlertTriangle, ArrowUpFromLine, ChevronRight } from "lucide-react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { lastName } from "@/lib/lockin/holdView";
import { cn } from "@/lib/ui";
import { DeckTrigger } from "./PlayerDeck";

/**
 * A bench move the win chance already assumes, laid out like a call (D264): who starts and where, whose
 * score gives way, and what the slot is worth after. Its deadline is the heading above it; `withWhen`
 * says it on the row where there is no heading.
 */
export function StartRow({ r, withWhen = false }) {
  // "if Eli Brandt's score tonight is under 16.9" -> "Only if Brandt finishes under 16.9"
  const m = /^if (.+)'s score tonight is under ([\d.]+)$/.exec(r.condition ?? "");
  const only = m ? `Only if ${lastName(m[1])} finishes under ${Number(m[2]).toFixed(1)}` : r.condition ? `Only ${r.condition}` : null;
  const forWho = !r.returns && r.occupant ? `In place of ${lastName(r.occupant)}` : null;
  return (
    <article className="overflow-hidden rounded-card bg-surface" data-call={r.action ?? "hazard"}>
      <DeckTrigger playerId={r.playerId} hint="Show details" className="rounded-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
        <span className="flex min-h-18 items-center gap-2.5 px-3 py-3">
          <PlayerAvatar name={r.name} team={r.team} playerId={r.playerId} size="md" decorative />
          <span className="min-w-0 flex-1">
            <span className="block text-body font-semibold leading-tight text-ink">{r.name} </span>
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-elevated px-2 py-0.5 text-micro font-semibold text-ink">
              <ArrowUpFromLine size={12} aria-hidden="true" className="shrink-0" />
              {r.returns ? "Back" : "Start"} at {r.slotLabel ?? "an open slot"}
            </span>
            {(only || forWho) && <span className="mt-1 block text-meta text-secondary">{only ?? forWho}</span>}
            {r.when && (withWhen || r.urgent) && <span className={cn("mt-1 block text-meta", r.urgent ? "font-semibold text-warn" : "text-secondary")}>{r.when}</span>}
            {(r.listed || r.hazard) && (
              <span className="mt-1.5 flex items-center gap-1.5 text-meta font-semibold text-warn">
                <AlertTriangle size={14} aria-hidden="true" className="shrink-0" />
                {r.hazard ?? r.listed}
              </span>
            )}
          </span>
          {r.worth != null && (
            <span className="shrink-0 text-right">
              <span className="block leading-none">
                <span className="figure text-score font-bold text-ink">{r.worth}</span> <span className="text-micro text-secondary">after</span>
              </span>
              {r.slotNow != null && (
                <span className="mt-1.5 block leading-none">
                  <span className="figure text-note font-semibold text-muted">{r.slotNow}</span> <span className="text-micro text-secondary">{lastName(r.occupant)} now</span>
                </span>
              )}
            </span>
          )}
          <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-faint" />
        </span>
      </DeckTrigger>
    </article>
  );
}

"use client";
import { AlertTriangle, CornerDownRight } from "lucide-react";
import { Chip } from "@/components/ui";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { cn } from "@/lib/ui";
import { DeckTrigger } from "./PlayerDeck";

/** A bench move the win chance already assumes ("Then start Ike Novak at C"), as a row; it opens his sheet. */
export function StartRow({ r }) {
  return (
    <article className="overflow-hidden rounded-card bg-surface" data-call={r.action ?? "hazard"}>
      <DeckTrigger playerId={r.playerId} hint="Show details" className="rounded-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
        <span className="block p-3">
          <span className="flex items-start gap-2.5">
            <PlayerAvatar name={r.name} team={r.team} playerId={r.playerId} size="md" decorative />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-body font-semibold text-ink">{r.name}</span>
                {r.listed && (
                  <Chip size="sm" tone={/^(out|suspended)/i.test(r.listed) ? "negative" : "warn"} icon={AlertTriangle}>
                    {r.listed}
                  </Chip>
                )}
              </span>
              <span className="mt-0.5 block text-meta font-semibold text-ink">{r.title}</span>
              {r.when && <span className={cn("mt-0.5 block text-meta", r.urgent ? "font-semibold text-warn" : "text-secondary")}>{r.when}</span>}
            </span>
            <span className="shrink-0 rounded-full bg-surface-2 px-2.5 py-1 text-micro font-semibold text-muted">{r.returns ? "Back in his slot" : "Bench move"}</span>
          </span>
          {r.condition && (
            <span className="mt-2 flex gap-1.5 text-meta text-muted">
              <CornerDownRight size={14} aria-hidden="true" className="mt-px shrink-0 text-secondary" />
              <span>{r.condition[0].toUpperCase() + r.condition.slice(1)}</span>
            </span>
          )}
          {r.hazard && (
            <span className="mt-2.5 flex gap-2 rounded-control bg-warn-wash px-3 py-2 text-meta text-ink">
              <AlertTriangle size={14} aria-hidden="true" className="mt-px shrink-0 text-warn" />
              <span>{r.hazard}</span>
            </span>
          )}
        </span>
      </DeckTrigger>
    </article>
  );
}

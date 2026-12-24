import { AlertTriangle, Hourglass, Lock } from "lucide-react";
import { Chip } from "@/components/ui";
import { SLOT_STATES, fmt, leanView, slotStateKey } from "@/lib/lockin/view";
import { Opp } from "./Opp";
import { StateIcon } from "./StateIcon";

export function slotKeyOf(card) {
  if (!card.lockState) return null;
  return slotStateKey({ playerId: card.playerId, lockState: card.lockState.state, lockStateReason: card.lockState.reason });
}

/**
 * The model's lean as a chip, always named as the model's: lock is violet with a lock
 * (an action that is yours to take), hold is a neutral outline with an hourglass. The
 * confidence is the second word, never a colour. `short` ("Model: lock · clear") is for
 * dense rows. A conditional lean says "If not already locked" unless the caller says it once
 * for the whole list. `quiet` leaves "Model leans" to screen readers, where the list's heading says it.
 */
export function LeanChip({ lean, hideConditional = false, short = false, size = "md", prefix = null, quiet = false }) {
  const v = leanView(lean);
  if (!v) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1" data-lean={v.value}>
      {v.conditional && !hideConditional && <span className="text-meta text-secondary">If not already locked</span>}
      <Chip tone={v.value === "lock" ? "accent" : "info"} icon={v.value === "lock" ? Lock : Hourglass} size={size}>
        {/* D198: the call word reads as the how-to guide's stamp (bold caps); the words, and so the name, stay the same */}
        <span>
          {quiet && prefix && <span aria-hidden="true" className="font-medium">Wait → </span>}
          <span className={quiet ? "sr-only" : undefined}>{prefix ? `${prefix} model leans` : short ? "Model:" : "Model leans"} </span>
          <span className="font-bold uppercase tracking-wide">{v.value}</span> <span className="whitespace-nowrap font-medium opacity-90">· {v.confidence}</span>
        </span>
      </Chip>
    </span>
  );
}

export function Hazards({ card }) {
  if (!card.hazards.length) return null;
  return card.hazards.map((h) => (
    <p key={h.code} className="flex gap-2 rounded-control bg-warn-wash px-3 py-2 text-note text-ink">
      <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-warn" />
      <span>{h.text}</span>
    </p>
  ));
}

function Tile({ label, value, sub }) {
  return (
    <div className="min-w-0 rounded-control bg-surface-2 p-3">
      <p className="text-meta font-medium text-secondary">{label}</p>
      <p className="mt-1 figure text-display font-bold tracking-tight text-ink">{value}</p>
      {sub && <div className="mt-0.5 text-meta text-muted">{sub}</div>}
    </div>
  );
}

/** His slot and what is left, for a player with no call to make (a call's figures are in CallTop). */
export function DecisionFigures({ card }) {
  const key = slotKeyOf(card);
  const state = key ? (
    <span className="inline-flex items-center gap-1">
      <StateIcon state={key} /> {SLOT_STATES[key].label}
    </span>
  ) : null;
  return (
    <div className="grid grid-cols-2 gap-2">
      <Tile label={card.role === "bench" ? "Bench" : "In his slot"} value={card.banked == null || key === "yet" ? "—" : fmt(card.banked)} sub={state} />
      <Tile label="Games left" value={card.gamesLeft} sub={card.nextGame ? <>next {card.nextGame.day} <Opp team={card.nextGame.opponent} away={card.nextGame.away} /></> : "none this week"} />
    </div>
  );
}

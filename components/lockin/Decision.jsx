import { AlertTriangle, ArrowLeftRight, Hourglass, Lock } from "lucide-react";
import { Chip } from "@/components/ui";
import { leanView, slotStateKey } from "@/lib/lockin/view";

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
 * `sub`: the other choice is giving the spot to someone else now, which is not a hold.
 */
export function LeanChip({ lean, hideConditional = false, short = false, size = "md", prefix = null, quiet = false, sub = false }) {
  const v = leanView(lean);
  if (!v) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1" data-lean={v.value}>
      {v.conditional && !hideConditional && <span className="text-meta text-secondary">If not already locked</span>}
      <Chip tone={v.value === "lock" ? "accent" : "info"} icon={v.value === "lock" ? Lock : sub ? ArrowLeftRight : Hourglass} size={size}>
        {/* D198: the call word reads as the how-to guide's stamp (bold caps); the words, and so the name, stay the same */}
        <span>
          {quiet && prefix && <span aria-hidden="true" className="font-medium">Wait → </span>}
          <span className={quiet ? "sr-only" : undefined}>{prefix ? `${prefix} model leans` : short ? "Model:" : "Model leans"} </span>
          <span className="font-bold uppercase tracking-wide">{sub && v.value !== "lock" ? "sub out" : v.value}</span> <span className="whitespace-nowrap font-medium opacity-90">· {v.confidence}</span>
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

/** A listing beside the name of someone who could fill the slot. */
export function Listed({ status }) {
  if (!status) return null;
  return (
    <span className="inline-flex items-center gap-1 text-meta font-semibold text-warn">
      <AlertTriangle size={12} aria-hidden="true" />
      {status}
    </span>
  );
}

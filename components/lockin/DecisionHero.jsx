import { AlertTriangle, ChevronRight, CornerDownRight, Hourglass, Lock } from "lucide-react";
import { Disclosure } from "@/components/ui";
import { cn } from "@/lib/ui";
import { decisionNumbers, distChart, fmt, pct, playerSubtitle } from "@/lib/lockin/view";
import { Hazards, LeanChip } from "./Decision";
import { heldNote } from "@/lib/lockin/matchupView";
import { DeckTrigger } from "./PlayerDeck";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { NextGameChart } from "./NextGameChart";
import { AvailabilityDots } from "./AvailabilityDots";
import { FormLine } from "./CallList";
import { WinDuel } from "./WinDuel";
import { AlreadyLocked } from "./AssumeTile";
import { CallCard, WinMini } from "./CallCards";

/** How far the projected margin is from the line that would flip the call (both on one track). */
function TriggerGauge({ t }) {
  if (t.threshold == null || t.lead == null || t.threshold <= 0 || t.lead < 0) return null;
  const max = Math.max(t.threshold, t.lead) * 1.25 || 1;
  const at = (v) => `${Math.min(100, Math.max(0, (v / max) * 100))}%`;
  return (
    <span className="mt-1.5 block" aria-hidden="true">
      <span className="relative block h-1.5 rounded-full bg-elevated">
        <span className="absolute -inset-y-1 w-0.5 rounded-full bg-ink" style={{ left: at(t.threshold) }} />
        <span className="absolute -top-[3px] size-3 -translate-x-1/2 rounded-full bg-them ring-2 ring-surface" style={{ left: at(t.lead) }} />
      </span>
      <span className="mt-1 flex justify-between text-micro text-secondary">
        <span>their lead now {t.lead}</span>
        <span>flips at {t.threshold}</span>
      </span>
    </span>
  );
}

/** One of the two numbers the call turns on, inline: label, figure, a short note. */
function Gist({ label, value, sub }) {
  return (
    <p className="min-w-0 flex-1 rounded-control bg-surface-2 px-3 py-2">
      <span className="block text-micro leading-tight text-secondary">{label}</span>
      <span className="figure text-lede font-bold text-ink">{value}</span>
      {sub && <span className="ml-1.5 text-micro text-faint">{sub}</span>}
    </p>
  );
}

/** The deadline's reason is worth a line only when it is not simply his next game. */
const plainDeadline = (r) => !r || /^his next game$/i.test(r);

/**
 * A lock-or-hold call on the lock board (D232, D257). Closed: who, the score on the table, the
 * model's lean and the rough win chance each way. Open: the call with what would change it and the
 * one-tap "I already locked", then only what it turns on: the win chance bars (D178), his form (D230),
 * the two numbers, his next game against the score, his chance to play. The lock lines, who else
 * could beat it, the range bar and the method are in his sheet. `row` is this card's callRows entry.
 */
export function DecisionHero({ card, row, applied = null, lead = false }) {
  const n = decisionNumbers(card);
  const dist = distChart(card);
  const lean = row?.lean?.value ?? null;
  const Icon = row?.action === "lock_now" ? Lock : Hourglass;
  const face = (
    <>
      <PlayerAvatar name={card.name} team={card.team} playerId={card.playerId} size="md" decorative />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <h3 className="min-w-0 flex-1 text-body font-semibold leading-tight text-ink">{card.name}</h3>
          <span className="shrink-0 figure text-score font-bold leading-none text-ink">
            {n ? fmt(n.x) : card.banked == null ? "—" : fmt(card.banked)}
            <span className="sr-only"> on the table</span>
          </span>
        </span>
        <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1">
          {lean ? <LeanChip lean={row.lean} hideConditional quiet prefix={row.leanPrefix} size="sm" /> : <span className={cn("text-meta font-semibold", row?.urgent ? "text-warn" : "text-ink")}>{row?.title}</span>}
          <WinMini playerId={card.playerId} win={row?.win} />
        </span>
        {(card.injury?.status || card.hazards.length > 0) && (
          <span className="mt-1.5 flex items-center gap-1.5 text-meta font-semibold text-warn">
            <AlertTriangle size={14} aria-hidden="true" className="shrink-0" />
            {card.injury?.status ?? "Check before you lock"}
          </span>
        )}
      </span>
    </>
  );
  return (
    <CallCard id={`lk-${card.playerId}`} action={row?.action} startOpen={lead} face={face}>
      <p className="text-meta text-secondary">{playerSubtitle(card)}</p>
      {card.hazards.length > 0 && (
        <div className="mt-2 space-y-2">
          <Hazards card={card} />
        </div>
      )}

      {row && (
        <div className={cn("mt-2 rounded-control p-3", lean === "lock" ? "bg-accent-wash ring-1 ring-inset ring-accent-edge" : lean === "hold" ? "bg-info-wash ring-1 ring-inset ring-info-edge" : "bg-surface-2 ring-1 ring-inset ring-border-strong")} data-model-call={row.action}>
          <p className="text-micro text-secondary">{row.conditional ? "The model's call, if not already locked" : "The model's call"}</p>
          <p className={cn("mt-0.5 flex items-start gap-1.5 text-lede font-bold", row.urgent ? "text-warn" : "text-ink")}>
            <Icon size={18} aria-hidden="true" className={cn("mt-0.5 shrink-0", row.urgent ? "text-warn" : lean === "lock" ? "text-accent-text" : lean === "hold" ? "text-info" : "text-secondary")} />
            <span>{row.title}</span>
          </p>
          {!plainDeadline(row.reason) && <p className="mt-1 text-meta text-muted">Deadline: {row.reason}.</p>}
          {/* when the points basis and win chance disagree the chip reads marginal: why, one tap away */}
          {row.leanWhy && (
            <Disclosure summary="Why it's close" className="mt-1" bodyClassName="text-meta">
              <p data-lean-why>{row.leanWhy}</p>
            </Disclosure>
          )}
          {row.triggers.length > 0 && (
            <ul className="mt-2 space-y-2" aria-label="What would change the call">
              {row.triggers.map((t) => (
                <li key={t.text} className="text-meta text-ink">
                  <span className="flex gap-1.5">
                    <CornerDownRight size={14} aria-hidden="true" className="mt-px shrink-0 text-secondary" />
                    <span>
                      {t.text}
                      {t.now && <span className="text-secondary"> ({t.now})</span>}
                    </span>
                  </span>
                  <TriggerGauge t={t} />
                </li>
              ))}
            </ul>
          )}
          {row.markable && <AlreadyLocked slotIndex={row.slotIndex} score={row.banked} name={card.name} applied={applied} className="mt-3" />}
        </div>
      )}

      {/* the decision's own figures first: the rough win chance both ways sits beside the lean (DESIGN.md), then the two numbers it turns on */}
      {row?.win && <WinDuel playerId={card.playerId} win={row.win} className="mt-3" />}
      {row?.form && <FormLine form={row.form} xText={row.xText} />}

      {n && (
        <div className="mt-3 flex gap-2" data-call-gist>
          <Gist label="Expected if held" value={fmt(n.held)} sub={heldNote(card) ? `(${heldNote(card)})` : n.listedOut ? "listed out next game" : `${n.k} ${n.k === 1 ? "game" : "games"} left`} />
          <Gist label="Later game beats it" value={pct(n.pIfPlays)} sub="if he plays" />
        </div>
      )}

      {/* the picture of his next game is one tap further */}
      <Disclosure summary={dist.ok && n && dist.above != null ? `His next game: ${dist.above} of ${dist.n} outcomes beat ${fmt(n.x)}` : "His next game and chance to play"} className="mt-2" bodyClassName="bg-transparent p-0">
        {dist.ok && n && <NextGameChart g={dist} brief />}
        <div className="mt-3">
          <AvailabilityDots card={card} />
        </div>
      </Disclosure>

      <DeckTrigger playerId={card.playerId} hint="Show details" className="-mx-3.5 -mb-3.5 mt-3 w-[calc(100%+1.75rem)] rounded-b-card border-t border-border">
        <span className="flex min-h-12 items-center justify-between px-3.5 text-note font-semibold text-accent-text">
          <span>
            <span className="sr-only">{card.name}: </span>
            Lock lines, who else could beat it, form
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </span>
      </DeckTrigger>
    </CallCard>
  );
}

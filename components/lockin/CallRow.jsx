import { AlertTriangle, ArrowLeftRight, ChevronRight, Hourglass, Lock } from "lucide-react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { lastName, miniLine, rowFacts } from "@/lib/lockin/holdView";
import { fmt } from "@/lib/lockin/view";
import { cn } from "@/lib/ui";
import { LeanChip } from "./Decision";
import { MiniLine } from "./MiniLine";
import { DeckTrigger } from "./PlayerDeck";
import { Countdown, DECIDE_BUFFER_MIN } from "./TonightClock";

/**
 * One call on the board (D262): who, the model's lean, and the two numbers it turns on. An easy call
 * is settled here; a tap opens his sheet, the one place a call is read in full. `row` is callRows' entry.
 */
export function CallRow({ card, row }) {
  const u = row.reuse;
  const held = card.stopping?.expectedIfHeld;
  const after = u ? u.valueText : held == null ? null : fmt(held);
  const facts = u ? { ...rowFacts(card), odds: null } : rowFacts(card);
  const mini = u ? null : miniLine(card);
  const alert = card.injury?.status ?? (card.hazards.length ? "Check before you lock" : null);
  return (
    <article id={`lk-${card.playerId}`} className="call-card scroll-mt-34 overflow-hidden rounded-card bg-surface" data-call={u ? (u.pick === "lock" ? "lock_now" : "hold") : (row.action ?? "none")}>
      <DeckTrigger playerId={card.playerId} hint="Show details" className="rounded-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
        <span className="flex min-h-18 items-center gap-2.5 px-3 py-3">
          <PlayerAvatar name={card.name} team={card.team} playerId={card.playerId} size="md" decorative />
          <span className="min-w-0 flex-1">
            <span className="block text-body font-semibold leading-tight text-ink">{card.name}</span>
            <span className="mt-1.5 block">
              {row.lean ? <LeanChip lean={row.lean} hideConditional quiet prefix={row.leanPrefix} size="sm" sub={!!u} /> : <span className={cn("text-meta font-semibold", row.urgent ? "text-warn" : "text-ink")}>{row.title}</span>}
            </span>
            {u && (
              <span className={cn("mt-1 block text-meta font-semibold", u.urgent ? "text-warn" : "text-ink")} data-reuse-line>
                {u.line}
              </span>
            )}
            {(facts.odds || facts.flag) && (
              <span className="mt-1 block text-meta text-secondary" data-row-facts>
                {facts.odds}
                {facts.odds && facts.flag && " · "}
                {facts.flag && <span className="font-semibold text-ink">{facts.flag}</span>}
              </span>
            )}
            {alert && (
              <span className="mt-1.5 flex items-center gap-1.5 text-meta font-semibold text-warn">
                <AlertTriangle size={14} aria-hidden="true" className="shrink-0" />
                {alert}
              </span>
            )}
          </span>
          <span className="shrink-0 text-right">
            <span className="block leading-none">
              <span className="figure text-score font-bold text-ink">{row.xText}</span> <span className="text-micro text-secondary">now</span>
            </span>
            {after != null && (
              <span className="mt-1.5 block leading-none">
                <span className="figure text-note font-semibold text-muted">{after}</span> <span className="text-micro text-secondary">{u ? "if subbed" : "if held"}</span>
              </span>
            )}
          </span>
          <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-faint" />
        </span>
        {u && <Takers u={u} />}
        {mini && (
          <span className="-mt-1 block px-3 pb-3">
            <MiniLine g={mini} />
          </span>
        )}
      </DeckTrigger>
    </article>
  );
}

/** Who could take the spot, and each one's chance of topping the score in it. */
function Takers({ u }) {
  return (
    <span className="-mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 px-3 pb-3" data-takers>
      {u.options
        .filter((o) => !o.self && o.beatPct)
        .slice(0, 3)
        .map((o) => (
          <span key={o.playerId} className="flex items-center gap-1">
            <PlayerAvatar name={o.name} playerId={o.playerId} size="xs" decorative />
            <span className="block leading-none">
              <span className="block text-micro text-secondary">{o.last}</span>
              <span className="figure mt-1 block text-note font-bold text-info">{o.beatPct}</span>
            </span>
          </span>
        ))}
      <span className="text-micro leading-tight text-secondary">
        tops <span className="figure block">{u.xText}</span>
      </span>
    </span>
  );
}

/** The soonest call, pinned under the header: whose it is, what it says, how long is left. Opens his sheet. */
export function NextCall({ row, at, frozenAt = null }) {
  if (!row) return null;
  const lock = row.lean?.value === "lock";
  const sub = row.reuse?.pick === "sub";
  const Icon = lock ? Lock : sub ? ArrowLeftRight : Hourglass;
  return (
    <div className="sticky top-[calc(env(safe-area-inset-top)+3.25rem)] z-20 mb-2" data-next-call>
      <DeckTrigger playerId={row.playerId} hint="Show details" className="rounded-full bg-elevated/95 shadow-[var(--shadow-pop)] ring-1 ring-inset ring-border-strong backdrop-blur-md">
        <span className="flex min-h-11 items-center gap-2 py-1 pl-1.5 pr-3">
          <PlayerAvatar name={row.name} team={row.team} playerId={row.playerId} size="sm" decorative />
          <span className="sr-only">Next call: </span>
          <span className="min-w-0 flex-1 line-clamp-1 text-note font-semibold text-ink">{lastName(row.name)}</span>
          {row.lean && (
            <span className={cn("inline-flex shrink-0 items-center gap-1 text-note font-bold", lock ? "text-accent-text" : "text-info")}>
              <Icon size={13} strokeWidth={2.5} aria-hidden="true" />
              {lock ? "Lock" : sub ? "Sub out" : "Hold"} <span className="figure">{row.xText}</span>
            </span>
          )}
          {at && <Countdown at={at} bufferMin={DECIDE_BUFFER_MIN} frozenAt={frozenAt} pill compact />}
          <ChevronRight size={16} aria-hidden="true" className="-mr-1 shrink-0 text-faint" />
        </span>
      </DeckTrigger>
    </div>
  );
}

import { AlertTriangle, CornerDownRight, ExternalLink, Hourglass, Lock } from "lucide-react";
import { Chip } from "@/components/ui";
import { fmt } from "@/lib/lockin/view";
import { gamesAheadView, holdFigure, pairNotes } from "@/lib/lockin/holdView";
import { cn } from "@/lib/ui";
import { AlreadyLocked } from "./AssumeTile";
import { Hazards } from "./Decision";
import { HoldFigure } from "./HoldFigure";
import { WinFact } from "./WinDuel";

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

/** Each game he has left: his average against them, his chance of playing, and who is out (D263). */
function GamesAhead({ card }) {
  const games = gamesAheadView(card);
  if (!games.length) return null;
  return (
    <ul className="mt-3 divide-y divide-border border-y border-border" aria-label="Games left" data-games-ahead>
      {games.map((g) => (
        <li key={g.key} className="py-2">
          <p className="flex items-baseline justify-between gap-3 text-note">
            <span className="font-semibold text-ink">{g.title}</span>
            <span className="text-right text-meta text-secondary">
              {g.avg ? (
                <>
                  <span className="figure text-note font-semibold text-ink">{fmt(g.avg.value)}</span> in {g.avg.n} past {g.avg.n === 1 ? "game" : "games"}
                </>
              ) : (
                "never faced"
              )}
            </span>
          </p>
          <p className="text-meta text-secondary first-letter:uppercase">
            {[...g.facts, g.noReport ? "no injury report yet" : null].filter(Boolean).join(" · ")}
          </p>
          {g.out.length > 0 && <p className="text-meta font-semibold text-ink">{g.out.join(", ")}</p>}
        </li>
      ))}
    </ul>
  );
}

/** The deadline's reason is worth a line only when it is not simply his next game. */
const plainDeadline = (r) => !r || /^his next game$/i.test(r);

/**
 * The decision (D262), first in his sheet and sent with the page so a call opens with no wait: the call
 * and what would change it, the score now against what holding is worth, the hold drawn, its odds in
 * words, and the rough win chance. `row` is his callRows entry.
 */
export function CallTop({ card, row }) {
  const g = holdFigure(card);
  const notes = pairNotes(card);
  const held = card.stopping?.expectedIfHeld;
  const lean = row.lean?.value ?? null;
  // "Hold · decide again by Fri 11:55 AM": the call is the heading, its clock the line under it
  const [title, ...clock] = row.title.split(" · ");
  const why = plainDeadline(row.reason) ? null : row.reason;
  // a deadline set by someone else's game is said once, as the reason under it
  const under = [row.conditional ? "If not already locked" : null, ...clock.filter((t) => !why || !/ tips at /.test(t)).map((t) => t[0].toUpperCase() + t.slice(1))].filter(Boolean);
  const Icon = lean === "lock" && row.action !== "wait" ? Lock : Hourglass;
  return (
    <div data-call-top>
      {card.hazards.length > 0 && (
        <div className="mb-3 space-y-2">
          <Hazards card={card} />
        </div>
      )}
      <div data-model-call={row.action}>
        <div className="flex items-center gap-2">
          <Icon size={20} aria-hidden="true" className={cn("shrink-0", row.urgent ? "text-warn" : lean === "lock" ? "text-accent-text" : lean === "hold" ? "text-info" : "text-secondary")} />
          <h3 className={cn("min-w-0 flex-1 text-lede font-bold", row.urgent ? "text-warn" : "text-ink")}>{title}</h3>
          {row.lean && (
            <Chip size="sm" tone={lean === "lock" ? "accent" : "info"}>
              <span className="sr-only">Model leans {lean}, </span>
              {/* a heading that names only the time ("Decide now") still says which way */}
              {title.toLowerCase().includes(lean) ? "" : `leans ${lean} · `}
              {row.lean.confidence}
            </Chip>
          )}
        </div>
        {under.length > 0 && <p className="pl-7 text-meta text-secondary">{under.join(" · ")}</p>}
        {why && <p className="pl-7 text-meta text-secondary">{why}</p>}
        {row.leanWhy && <p className="mt-1 pl-7 text-meta text-muted" data-lean-why>{row.leanWhy}</p>}
        {row.triggers.length > 0 && (
          <ul className="mt-2 space-y-2 pl-7" aria-label="What would change the call">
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
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3" data-call-pair>
        <div>
          <dt className="text-meta text-secondary">Now</dt>
          <dd className="figure text-display font-bold leading-none tracking-tight text-accent-text">{row.xText}</dd>
          {notes?.now && <dd className="mt-1 text-meta text-secondary">{notes.now}</dd>}
        </div>
        <div>
          <dt className="text-meta text-secondary">If held, on average</dt>
          <dd className="figure text-display font-bold leading-none tracking-tight text-ink">{held == null ? "—" : fmt(held)}</dd>
          {notes?.held && <dd className="mt-1 text-meta text-secondary">{notes.held}</dd>}
        </div>
      </dl>
      {g ? (
        <div className="mt-4">
          <HoldFigure key={card.playerId} g={g} />
          <p className="mt-2 text-note text-ink" data-hold-odds>{g.odds}</p>
        </div>
      ) : (
        <p className="mt-4 text-note text-muted">No forecast for the games he has left.</p>
      )}
      <GamesAhead card={card} />
      <div className="mt-3">
        <WinFact playerId={card.playerId} win={row.win} />
      </div>
    </div>
  );
}

/** What to do about it, pinned under the sheet: the lock itself is made in Sleeper, then said here. */
export function CallFooter({ row, applied, sleeperHref }) {
  if (!sleeperHref && !row.markable) return null;
  const now = row.action === "lock_now";
  return (
    <div className="flex w-full gap-2">
      {sleeperHref && (
        <a href={sleeperHref} target="_blank" rel="noopener noreferrer" className={cn("press inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-3.5 text-note font-semibold", now ? "bg-accent text-accent-ink" : "bg-elevated text-ink")}>
          Open Sleeper
          <ExternalLink size={14} aria-hidden="true" />
        </a>
      )}
      {row.markable && <AlreadyLocked slotIndex={row.slotIndex} score={row.banked} name={row.name} applied={applied} className="flex-1" />}
    </div>
  );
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

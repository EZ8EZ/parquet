"use client";
import { Ban, Lock, PencilLine, RotateCcw } from "lucide-react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { cn } from "@/lib/ui";
import { duelRows, duelSide } from "@/lib/lockin/duel";
import { useDeck } from "./PlayerDeck";
import { useWhatIf } from "./WhatIfPanel";

/** The state on his face, one symbol each: a lock, a question (Sleeper hides it), a pencil (your what-if), a bar (it counts but cannot be locked), a reset. */
function Badge({ mark, side }) {
  if (!mark) return null;
  const cls = "absolute -bottom-0.5 flex size-4 items-center justify-center rounded-full ring-2 ring-surface";
  const at = side === "mine" ? "-right-1" : "-left-1";
  if (mark === "locked" || mark === "marked")
    return (
      <span aria-hidden="true" className={cn(cls, at, side === "mine" ? "bg-accent text-accent-ink" : "bg-them text-bg")}>
        <Lock size={9} strokeWidth={3} className={mark === "marked" ? "stamp" : undefined} />
      </span>
    );
  if (mark === "live") return <span aria-hidden="true" className={cn(cls, at, "bg-surface")}><span className="size-2 rounded-full bg-negative motion-safe:animate-pulse" /></span>;
  return (
    <span aria-hidden="true" className={cn(cls, at, "bg-elevated text-ink")}>
      {mark === "maybe" ? <span className="text-[11px] font-extrabold leading-none">?</span> : mark === "whatif" ? <PencilLine size={9} strokeWidth={3} /> : mark === "ineligible" ? <Ban size={9} strokeWidth={3} /> : <RotateCcw size={9} strokeWidth={3} />}
    </span>
  );
}

function Player({ t, side }) {
  const v = duelSide(t);
  const right = side === "theirs";
  const face = t?.playerId ? (
    <span className="relative shrink-0">
      <PlayerAvatar name={t.name ?? t.playerId} team={t.team} playerId={t.playerId} size="sm" decorative className={v.yet ? "opacity-60" : undefined} />
      <Badge mark={v.mark} side={side} />
      {t.flag && (
        <span aria-hidden="true" className={cn("absolute -top-1 rounded px-[3px] text-[11px] font-extrabold leading-[13px]", right ? "-left-1" : "-right-1", t.flag === "out" ? "bg-negative-wash text-negative" : "bg-warn-wash text-warn")}>{t.flag === "out" ? "O" : "Q"}</span>
      )}
    </span>
  ) : (
    <span aria-hidden="true" className="size-8 shrink-0 rounded-full bg-bg" />
  );
  return (
    <span className={cn("flex min-h-11 w-full min-w-0 items-center gap-1", right && "flex-row-reverse text-right")} data-slot-state={v.mark === "marked" ? "locked" : t?.key ?? "empty"} data-assumed={t?.assumed ?? undefined} data-marked={v.mark === "marked" ? "" : undefined}>
      {face}
      <span className={cn("@container min-w-0 flex-1", right ? "pr-0.5" : "pl-0.5")}>
        <span className="sr-only">{side === "mine" ? "Your" : "Their"} {t?.label} </span>
        {/* a long surname shrinks a little, then is cut with an ellipsis: never under 11px, never broken mid-word */}
        <span className={cn("block font-semibold overflow-hidden text-ellipsis leading-[1.2] tracking-tight", v.faint ? "text-secondary" : "text-ink")} style={{ fontSize: `clamp(11px, ${(100 / (0.56 * Math.max(...v.name.split(/[\s-]/).map((w) => w.length + 1)))).toFixed(1)}cqw, 12px)` }}>{v.name}</span>
        {v.left && <span className="block text-micro leading-tight text-secondary"><span className="sr-only">, </span>{v.left}{v.left !== "done" && <span className="sr-only"> to play</span>}</span>}
      </span>
      <span className={cn("figure shrink-0 font-bold", v.yet ? (side === "mine" ? "text-meta text-info" : "text-meta text-faint") : "text-body text-ink", v.faint && "text-faint")}>
        <span className="sr-only">, </span><span className={v.typed ? "underline decoration-dashed decoration-1 underline-offset-4" : undefined}>{v.score}</span>
      </span>
      {v.words && <span className="sr-only">, {v.words}. </span>}
    </span>
  );
}

const TAP = "block w-full rounded-control text-left transition-colors duration-150 active:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent";

/** One side of a row: a tap tries things on that player, or opens him when there is nothing to try. */
function Side({ t, side }) {
  const openWhatIf = useWhatIf();
  const openDeck = useDeck();
  const body = <Player t={t} side={side} />;
  if (t?.choices && openWhatIf)
    return (
      <button type="button" aria-haspopup="dialog" className={TAP} onClick={() => openWhatIf(`${side}:${t.index}`)}>
        {body}<span className="sr-only">What if</span>
      </button>
    );
  if (side === "mine" && t?.playerId && openDeck)
    return (
      <button type="button" aria-haspopup="dialog" className={TAP} onClick={() => openDeck(t.playerId)}>
        {body}<span className="sr-only">Show details</span>
      </button>
    );
  return body;
}

/**
 * The matchup as seven duels (D260): your player and theirs in the same slot, mirrored around the
 * slot's name, both sides in one grammar. State is a badge on the face; under the name, the games
 * he has left. Tapping a player opens What if on him.
 */
export function Duel({ mine, theirs }) {
  return (
    <ol aria-label="Starting slots this week, yours and theirs" className="-mx-1.5 mt-1.5">
      {duelRows(mine, theirs).map((r) => (
        <li key={r.index} data-duel-slot={r.index} className="grid grid-cols-[minmax(0,1fr)_1.75rem_minmax(0,1fr)] items-center border-t border-border/60 first:border-t-0">
          <Side t={r.mine} side="mine" />
          <span aria-hidden="true" className="text-center text-micro font-semibold tracking-tight text-secondary">{r.label}</span>
          <Side t={r.theirs} side="theirs" />
        </li>
      ))}
    </ol>
  );
}

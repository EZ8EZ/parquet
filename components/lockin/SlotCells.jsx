import { Flag, Lock, PencilLine, RotateCcw } from "lucide-react";
import { cn } from "@/lib/ui";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { StateIcon } from "./StateIcon";
import { DeckTrigger } from "./PlayerDeck";
import { AssumeTile } from "./AssumeTile";

const FACE = {
  locked: "tile-locked text-accent-text",
  // D224: done for the week is not a lock (a bench player can still take an unlocked slot), so
  // it sits in the plain raised surface with a finish flag, apart from the lock's violet; before his game, an info outline
  final: "bg-elevated text-ink",
  yet: "bg-transparent text-info ring-1 ring-inset ring-info-edge",
  // sunken, no outline: the dashed outline belongs to assumed tiles alone
  empty: "bg-bg text-faint",
};

/** The glyph that says the state in the tile itself (no legend needed). An assumption gets a pencil, never the real lock. */
function Glyph({ k, assumed = null }) {
  if (assumed) return <PencilLine size={10} strokeWidth={2.5} aria-hidden="true" className="shrink-0 text-secondary" />;
  if (k === "locked") return <Lock size={11} strokeWidth={2.5} aria-hidden="true" className="shrink-0" />;
  if (k === "final") return <Flag size={10} strokeWidth={2.5} aria-hidden="true" className="shrink-0 text-secondary" />;
  if (k === "reset" || k === "benched") return <RotateCcw size={11} strokeWidth={2.5} aria-hidden="true" className="shrink-0 text-faint" />;
  if (k === "live" || k === "unresolved") return <StateIcon state={k} className="size-[11px]" />;
  return null;
}

/**
 * The seven slots as tiles (slotTiles(desk)): label above, the player's face, then the
 * score, or the tip time ("7p") / day when he has not played. State is in the tile: a
 * violet wash and lock when locked, a finish flag when his week is done (D224), a reset glyph, a
 * hairline outline before his game. A violet underline marks a slot whose lock-or-hold
 * call is open. A slot the viewer can make an assumption about opens the what-if
 * choice (AssumeTile); an assumed slot shows a dashed outline and a pencil, never the
 * lock glyph. Other tiles open the player.
 *
 * A tappable tile's accessible name is what it prints, the label and the score (or tip
 * time), followed by the rest in sr-only words (`aside`: who, the state in full, when he
 * plays), so the name contains the visible label (WCAG 2.5.3). The face is decorative
 * (aria-hidden): the monogram or photo, the injury flag (said in `aside` as "listed
 * Out"), the glyphs and the call underline.
 */
export function SlotCells({ tiles, className }) {
  return (
    <ol aria-label="Your starting slots this week" className={cn("grid gap-1.5", className)} style={{ gridTemplateColumns: `repeat(${tiles.length || 7}, minmax(0, 1fr))` }}>
      {tiles.map((t) => {
        // your own lock mark (no typed score) is something you did, not a what-if: it reads as a lock
        // with a solid ring for "you marked it"; typed scores and their slots keep the dashed what-if
        const marked = t.side === "mine" && t.assumed === "locked" && t.typedScore == null;
        const what = marked ? null : t.assumed;
        const aside = marked ? `${t.name ?? "empty"}, locked (you marked it)` : t.assumed ? `${t.name ?? "empty"}, you assumed ${t.assumed === "locked" ? "locked" : "playing on"}` : t.aside;
        const face = (
          <span className="flex flex-col items-center gap-1">
            <span className="text-micro font-semibold text-secondary">
              {t.label}
            </span>
            <span data-slot-state={marked ? "locked" : t.key} data-assumed={t.assumed ?? undefined} data-marked={marked ? "" : undefined} className={cn("relative flex h-[58px] w-full min-w-0 flex-col items-center justify-center gap-1 rounded-control", marked ? `${FACE.locked} ring-1 ring-inset ring-accent-edge` : what ? "bg-surface-2 text-ink outline-1 -outline-offset-1 outline-dashed outline-secondary" : FACE[t.key] ?? "bg-surface-2 text-ink")}>
              {t.flag && (
                <span aria-hidden="true" className={cn("absolute right-0.5 top-0.5 rounded px-[3px] text-[10px] font-extrabold leading-[13px]", t.flag === "out" ? "bg-negative-wash text-negative" : "bg-warn-wash text-warn")}>
                  {t.flag === "out" ? "O" : "Q"}
                </span>
              )}
              {t.playerId ? <PlayerAvatar name={t.name ?? t.playerId} team={t.team} playerId={t.playerId} size="xs" decorative className={t.key === "yet" ? "opacity-60" : undefined} /> : <span aria-hidden="true" className="size-6" />}
              <span className={cn("flex items-center gap-px figure font-bold leading-none", t.key === "yet" ? "text-micro" : what ? "text-meta tracking-tight" : "text-note", (t.key === "reset" || t.key === "benched") && "text-faint")}>
                <Glyph k={marked ? "locked" : t.key} assumed={what} />
                {t.text}
                {aside && <span className="sr-only">, {aside}</span>}
              </span>
              {t.call && <span aria-hidden="true" className="absolute inset-x-2.5 bottom-0 h-[3px] rounded-t-full bg-accent" />}
            </span>
          </span>
        );
        return (
          <li key={t.index} className="min-w-0" data-slot-call={t.call ? "" : undefined}>
            {t.choices ? (
              <AssumeTile tile={t} hint="What if" detailsId={t.playerId}>
                {face}
              </AssumeTile>
            ) : t.playerId ? (
              <DeckTrigger playerId={t.playerId} hint="Show details" className="block w-full rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                {face}
              </DeckTrigger>
            ) : (
              <span role="img" aria-label={t.spoken} className="block">
                {face}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

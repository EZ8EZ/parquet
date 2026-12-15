import { Clock, Flag, Lock, PencilLine, RotateCcw } from "lucide-react";
import { cn } from "@/lib/ui";
import { fmt } from "@/lib/lockin/view";
import { AssumeTile } from "./AssumeTile";
import { PlayerAvatar } from "@/components/PlayerAvatar";

/**
 * The opponent's seven slots, one quiet row under yours in the same column grid: the
 * score with the same in-tile state glyphs (lock, check, reset), blue when locked, a
 * dot before his game, a dash for an empty slot. Spans only: it sits inside the
 * opponent sheet's trigger, which carries the spoken summary.
 */
function Face({ s, label = false }) {
  const live = s.key === "live" && !s.assumed;
  return (
    <span
      data-slot-state={s.key}
      data-assumed={s.assumed ?? undefined}
      className={cn(
        "relative flex h-[52px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-control figure text-meta font-semibold",
        s.assumed ? "bg-surface-2 text-ink outline-1 -outline-offset-1 outline-dashed outline-secondary" : s.key === "locked" ? "bg-them-wash text-them-text" : s.key === "final" ? "bg-elevated text-ink" : s.key === "empty" ? "bg-bg text-faint" : live ? "bg-surface-2 text-ink" : "text-muted",
      )}
    >
      {/* D235/D238: whose slot it is, with his photo like your row, and a pulsing dot while his game is on */}
      {live && <span aria-hidden="true" className="absolute right-1 top-1 size-1.5 rounded-full bg-negative motion-safe:animate-pulse" data-opp-live />}
      {s.playerId ? <PlayerAvatar name={s.name ?? s.playerId} team={s.team} playerId={s.playerId} size="xs" decorative className={s.key === "yet" ? "opacity-60" : undefined} /> : <span aria-hidden="true" className="size-6" />}
      <span className="flex items-center gap-px">
      {s.assumed && <PencilLine size={10} strokeWidth={2.5} aria-hidden="true" className="shrink-0 text-secondary" />}
      {!s.assumed && s.key === "locked" && <Lock size={10} strokeWidth={2.5} aria-hidden="true" className="shrink-0" />}
      {s.key === "final" && <Flag size={10} strokeWidth={2.5} aria-hidden="true" className="shrink-0 text-secondary" />}
      {s.key === "reset" && <RotateCcw size={10} strokeWidth={2.5} aria-hidden="true" className="shrink-0 text-faint" />}
      {s.key === "yet" && !s.assumed && <Clock size={11} strokeWidth={2.5} aria-hidden="true" className="shrink-0" />}
      {label && <span className="sr-only">Their {s.label} </span>}
      {s.assumedScore != null ? fmt(s.assumedScore) : s.key === "yet" ? null : s.key === "empty" ? "—" : s.banked == null ? "—" : fmt(s.banked)}
      {label && (
        <span className="sr-only">
          : {s.name ?? "empty"}, {s.assumed ? `you assumed ${s.assumed === "locked" ? "locked" : "playing on"}` : s.stateLong ?? s.key}
        </span>
      )}
      </span>
    </span>
  );
}

/**
 * The opponent's seven slots, one quiet row under yours in the same column grid: the
 * score with the same in-tile state glyphs, blue when locked, a dot before his game, a
 * dash for an empty slot. A slot the viewer can make an assumption about is a button
 * that opens the what-if choice (with a dashed outline and pencil once assumed).
 */
export function OppStrip({ slots }) {
  return (
    // items-center: a slot with no what-if (an empty one) is a bare tile beside 44px buttons; centring keeps the row on one line
    <span className="grid items-center gap-1.5" style={{ gridTemplateColumns: `repeat(${slots.length || 7}, minmax(0, 1fr))` }}>
      {slots.map((s) =>
        s.choices ? (
          <AssumeTile key={s.index} tile={{ ...s, side: "theirs" }} hint="What if">
            {/* the button's name is the score it prints, framed by sr-only words (WCAG 2.5.3) */}
            <Face s={s} label />
          </AssumeTile>
        ) : (
          <Face key={s.index} s={s} />
        ),
      )}
    </span>
  );
}

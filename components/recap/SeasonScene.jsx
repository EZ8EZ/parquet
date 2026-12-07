import { ArrowRight, Trophy } from "lucide-react";
import { TeamAvatar } from "@/components/TeamAvatar";
import { cn } from "@/lib/ui";

/*
 * THE DRAWN SCENE BESIDE A CHAPTER (D211), in the guide's language (D191, D198): the app's own parts,
 * composed, never clip art. Decorative: the chapter carries the same facts in words.
 */

const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : "—");
const asset = (a) => a.replace(/^a (\d{4} )/, "$1");

function Face({ t, size = "lg", badge }) {
  return (
    <span className="relative inline-flex shrink-0">
      <TeamAvatar name={t.name} avatarId={t.avatarId} teamLogoUrl={t.teamLogoUrl} size={size} />
      {badge}
    </span>
  );
}

function Final({ final }) {
  const { winner, loser, score } = final;
  return (
    <div className="rounded-card bg-surface-2 p-3">
      <span className="block text-center text-micro font-semibold uppercase tracking-wide text-secondary">The final</span>
      <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-start gap-2">
        <span className="flex min-w-0 flex-col items-center gap-1.5 text-center">
          <Face
            t={winner}
            badge={
              <span className="absolute -right-1.5 -top-1.5 flex size-6 items-center justify-center rounded-full bg-accent text-accent-ink shadow-[var(--shadow-pop)]">
                <Trophy size={13} />
              </span>
            }
          />
          <span className="text-note font-semibold text-ink">{winner.name}</span>
        </span>
        <span className="flex flex-col items-center pt-2.5">
          <span className="figure text-lede font-bold text-ink">
            {f1(score.winner)}
            <span className="px-1 text-secondary">–</span>
            <span className="text-secondary">{f1(score.loser)}</span>
          </span>
        </span>
        <span className="flex min-w-0 flex-col items-center gap-1.5 text-center opacity-80">
          <Face t={loser} />
          <span className="text-note text-secondary">{loser.name}</span>
        </span>
      </div>
    </div>
  );
}

function TradeMove({ move }) {
  return (
    <ul className="mt-2 space-y-2">
      {move.sides.map((s) => (
        <li key={s.rosterId} className="flex items-start gap-2.5">
          <Face t={s} size="sm" />
          <span className="min-w-0">
            <span className="block text-meta font-semibold text-ink">{s.name}</span>
            <span className="mt-1 flex flex-wrap gap-1">
              {s.assets.map((a, i) => (
                <span key={i} className={cn("rounded-full px-2 py-0.5 text-micro font-semibold", /^a \d{4} /.test(a) ? "bg-info-wash text-info" : "bg-surface text-ink")}>
                  {asset(a)}
                </span>
              ))}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function PickMove({ move }) {
  return (
    <div className="mt-2 flex items-center gap-3">
      {move.from && (
        <>
          <Face t={move.from} size="sm" />
          <ArrowRight size={14} className="shrink-0 text-secondary" />
        </>
      )}
      <Face t={move.team} size="md" />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5">
          <span className="rounded-control bg-accent-wash px-1.5 py-0.5 figure text-note font-bold text-accent-text ring-1 ring-inset ring-accent-edge">1.01</span>
          {move.note && <span className="rounded-full bg-surface px-2 py-0.5 text-micro font-semibold text-secondary">{move.note}</span>}
        </span>
        <span className="mt-1 block text-note font-semibold text-ink">{move.player}</span>
        <span className="block text-meta text-secondary">
          {move.team.name}
          {move.from ? `, with ${move.from.name}'s pick` : ""}
          {move.chance != null ? ` · a ${Math.round(move.chance * 100)}% shot` : ""}
        </span>
      </span>
    </div>
  );
}

export function SeasonScene({ scene }) {
  if (!scene) return null;
  return (
    <div aria-hidden="true" className="mb-3 space-y-2" data-testid="season-scene">
      {scene.final && <Final final={scene.final} />}
      {scene.move && (
        <div className="rounded-card bg-surface-2 p-3">
          <span className="block text-micro font-semibold uppercase tracking-wide text-secondary">{scene.move.caption}</span>
          {scene.move.kind === "trade" ? <TradeMove move={scene.move} /> : <PickMove move={scene.move} />}
        </div>
      )}
    </div>
  );
}

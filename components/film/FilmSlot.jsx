import { Lock } from "lucide-react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { Sheet } from "@/components/ui";
import { dayLabel } from "@/lib/lockin/calendar";
import { f1, signedPts, slotStory } from "@/lib/reportcard/view";
import { cn } from "@/lib/ui";
import { FilmReport } from "./FilmReport";

/** How a game reads: the one banked (a filled lock), the rule's (a blue ring), one of several it could be (a "?"). */
function Mark({ banked, rule, maybe, mine, children }) {
  return (
    <span
      className={cn(
        "figure flex h-8 w-full min-w-0 items-center justify-center gap-1 rounded-full px-1.5 text-note font-bold",
        banked ? (mine ? "bg-accent text-accent-ink" : "bg-them text-bg") : "bg-surface-2 text-secondary",
        maybe && "text-ink",
        rule && "ring-2 ring-info ring-offset-2 ring-offset-surface",
      )}
    >
      {banked && <Lock size={11} strokeWidth={3} aria-hidden="true" />}
      {children}
      {maybe && <span aria-hidden="true" className="text-micro font-extrabold text-warn">?</span>}
    </span>
  );
}

/** What each mark means, drawn with the marks themselves. */
export function FilmKey({ mine, hidden }) {
  const item = "flex items-center gap-2";
  return (
    <ul aria-label="Key" className="mb-3 flex flex-wrap gap-x-5 gap-y-2 text-meta text-secondary">
      <li className={item}><span aria-hidden="true" className="w-9"><Mark banked mine={mine}>&nbsp;</Mark></span>banked</li>
      <li className={item}><span aria-hidden="true" className="w-9"><Mark rule>&nbsp;</Mark></span>the lock rule</li>
      {hidden > 0 && <li className={item}><span aria-hidden="true" className="w-9"><Mark maybe>&nbsp;</Mark></span>could be it</li>}
    </ul>
  );
}

const TONE = (x) => (x == null || Math.abs(x) < 0.05 ? "text-secondary" : x > 0 ? "text-positive" : "text-negative");

/** One slot's week: his games in order, the banked one and the rule's marked, and the points between them. */
export function FilmSlot({ slot, player, mine, whose, week, rosterId }) {
  const s = slot;
  const name = player?.name ?? s.playerId;
  const face = <PlayerAvatar name={name} team={player?.team} playerId={s.playerId} size="sm" decorative />;
  const swing = s.swing == null ? "?" : signedPts(s.swing);
  return (
    <li data-film-slot={s.playerId} data-known={s.you ? "" : undefined}>
      <Sheet
        triggerHint="Show what happened"
        triggerClassName="px-3 py-3 transition-colors active:bg-surface-2"
        title={name}
        subtitle={`${s.label} · ${s.swing == null ? "banked game not known" : `${swing} against the rule`}`}
        leading={<PlayerAvatar name={name} team={player?.team} playerId={s.playerId} size="md" decorative />}
        trigger={
          <span className="block">
            <span className="flex items-center gap-2.5">
              {face}
              <span className="min-w-0 flex-1 text-body font-semibold text-ink">
                {name} <span className="text-meta font-medium text-secondary">{s.label}</span>
              </span>
              <span className={cn("figure shrink-0 text-lede font-bold", TONE(s.swing))}>
                {s.swing == null ? <><span aria-hidden="true">?</span><span className="sr-only">banked game not known</span></> : swing}
              </span>
            </span>
            <span className="mt-2.5 grid grid-cols-4 gap-2">
              {s.games.map((g, i) => {
                const banked = s.you?.game === i;
                const rule = s.rule.game === i;
                const maybe = s.maybe.includes(i);
                return (
                  <span key={g.date} className="min-w-0 text-center" data-banked={banked || undefined} data-rule={rule || undefined}>
                    <span className="mb-1.5 block text-micro text-secondary">{dayLabel(g.date)}</span>
                    <Mark banked={banked} rule={rule} maybe={maybe} mine={mine}>{g.fp == null ? "DNP" : f1(g.fp)}</Mark>
                    <span className="sr-only">
                      {[banked && "banked", rule && "the lock rule's", maybe && "could be the banked one"].filter(Boolean).map((w) => `, ${w}`).join("")}.{" "}
                    </span>
                  </span>
                );
              })}
            </span>
          </span>
        }
      >
        <div className="space-y-2 text-body text-ink">
          {slotStory(s, whose).map((t) => (
            <p key={t}>{t}</p>
          ))}
          {mine && (s.maybe.length > 0 || s.reported) && (
            <FilmReport week={week} rosterId={rosterId} playerId={s.playerId} reported={s.reported} options={s.maybe.map((i) => ({ day: dayLabel(s.games[i].date), score: s.games[i].fp ?? 0 }))} />
          )}
        </div>
      </Sheet>
    </li>
  );
}

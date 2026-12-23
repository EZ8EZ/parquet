import Link from "@/components/ui/Link";
import { ChevronRight, Clock, Info, PencilLine } from "lucide-react";
import { Sheet } from "@/components/ui";
import { TeamAvatar } from "@/components/TeamAvatar";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { cn } from "@/lib/ui";
import { fmt } from "@/lib/lockin/view";
import { BEAT_NOTE, assumptionLines } from "@/lib/lockin/matchupView";
import { DECIDE_BUFFER_MIN, decideBy } from "@/lib/lockin/time";
import { OpponentBody } from "./Matchup";
import { Duel } from "./Duel";
import { ResetAssume } from "./AssumeTile";
import { WhatIfButton, WhatIfRoot } from "./WhatIfPanel";
import { HeroMeter, Tick, WinFigure } from "./WinMeter";
import { slotTiles } from "@/lib/lockin/view";
import { keptAssume, whatIfBar, withChoices } from "@/lib/lockin/assumeView";
import { onlySaid } from "@/lib/lockin/scenario";
import { Countdown } from "./TonightClock";

/** What "rough" means, one tap from the win chance: calibration, what it is not, what it assumes. */
function RoughBody({ desk }) {
  const lines = assumptionLines(desk.winProb);
  return (
    <div className="space-y-3 text-note text-muted">
      <p>
        <span className="font-semibold text-ink">It is rough.</span> Checked against past weeks, the win chance is close to right near 0% and 100% and can be off by up to about 19 points in between.
      </p>
      <p>
        <span className="font-semibold text-ink">It is not the model&apos;s pick.</span> The model&apos;s leans rest on expected points. In backtests on 240 team-weeks, making calls by win chance did not win more matchups than the points lean.
      </p>
      <p>It assumes you follow every one of the model&apos;s calls this week. The win chance beside each call changes that one call and keeps the rest.</p>
      {lines.length > 0 && (
        <ul className="list-disc space-y-1 pl-4">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
      <p className="text-meta text-secondary">{BEAT_NOTE}</p>
    </div>
  );
}

/**
 * One team's corner: who, the projected final (the number that moves when you lock, hold or try a
 * what-if), and what is already banked under it. Without a projection the banked score is the big one.
 */
function Side({ team, banked, projected, right = false, isMe = false }) {
  const proj = Number.isFinite(projected) ? Math.round(projected) : null;
  const inBank = banked == null ? "\u2014" : fmt(banked);
  return (
    <span className={cn("flex min-w-0 flex-col", right && "items-end text-right")} data-side={isMe ? "mine" : "theirs"}>
      <TeamAvatar name={team.name} avatarId={team.avatarId} teamLogoUrl={team.teamLogoUrl} size="sm" isMe={isMe} />
      <span className="mt-1.5 flex max-w-full items-center gap-0.5 text-meta font-semibold text-ink">
        <span className="min-w-0 [overflow-wrap:anywhere]">{isMe ? "You" : team.name}</span>
        {!isMe && <ChevronRight size={14} aria-hidden="true" className="-mr-1 shrink-0 text-secondary" />}
      </span>
      {proj != null ? (
        <>
          <span className="flex items-baseline gap-1" data-projected>
            <span className="figure text-score font-bold text-ink"><Tick value={proj} /></span>{" "}
            <span className="text-micro text-secondary">proj</span>
          </span>
          <span className="text-micro text-secondary">
            <span className="figure font-semibold text-ink" data-banked>{inBank}</span> banked
          </span>
        </>
      ) : (
        <>
          <span className="figure text-score font-bold text-ink" data-banked>{inBank}</span>
          <span className="text-micro text-secondary">banked</span>
        </>
      )}
    </span>
  );
}

/**
 * The scoreboard footer: Tonight in one line when it has nothing to move (the full
 * Tonight section shows instead when it does).
 */
export function TonightFoot({ line, tz, frozenAt = null, nowMs = null, href = "/lockin?tab=tonight" }) {
  if (!line) return null;
  if (line.noGames) {
    return (
      <Link href={href} className="-mx-3.5 -mb-3.5 mt-3 flex min-h-12 items-center gap-2.5 border-t border-border px-3.5 text-note text-muted" data-tonight="none">
        <Clock size={16} aria-hidden="true" className="shrink-0 text-secondary" />
        <span className="flex-1">No games tonight{line.nextDay ? ` · next on ${line.nextDay}` : ""}</span>
        <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-secondary" />
      </Link>
    );
  }
  const db = line.at ? decideBy(line.at, tz, { nowMs }) : null;
  // tonight's starters are all in slots; or, with nobody left to start, the calls still to make
  const what = line.count > 0 ? `${line.count} ${line.count === 1 ? "player" : "players"}, all in slots` : `${line.calls} ${line.calls === 1 ? "call" : "calls"} to make`;
  const when = db ? (db.passed ? `decide now · tips ${db.tipText}` : `by ${db.byClock} · tips ${db.tipText}`) : line.atText;
  return (
    // The link's name is what it prints (WCAG 2.5.3) plus sr-only words; the countdown
    // stays out of it (aria-hidden), or the name would change every second.
    <Link
      href={href}
      className="-mx-3.5 -mb-3.5 mt-3 flex min-h-[52px] items-center gap-2.5 border-t border-border px-3.5 py-2"
      data-tonight="set"
    >
      <Clock size={18} aria-hidden="true" className="shrink-0 text-warn" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cn("text-note font-semibold", db?.passed ? "text-warn" : "text-ink")}>
            Tonight <span className="font-normal text-secondary">·</span> {when}
            {!db && <span className="sr-only">, first tip time unknown</span>}
          </span>
          {line.at && (
            <span aria-hidden="true" className="contents">
              <Countdown at={line.at} frozenAt={frozenAt} pill bufferMin={DECIDE_BUFFER_MIN} />
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-meta text-muted">
          {what}
          <span className="sr-only">. Open Tonight</span>
        </span>
      </span>
      <span aria-hidden="true" className="flex shrink-0 -space-x-2.5">
        {line.faces.map((f) => (
          <PlayerAvatar key={f.playerId} name={f.name} team={f.team} playerId={f.playerId} size="xs" decorative className="ring-2 ring-surface" />
        ))}
      </span>
      <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-secondary" />
    </Link>
  );
}

/**
 * The matchup (D260). Top: both corners either side of the rough win chance; the bar carries the one
 * thing nobody can see (their unknown locks) as hatched ground. Below: seven duels, your player and
 * theirs in the same slot. Every part answers a tap: the win chance explains itself, their corner opens
 * their week, a player opens What if on him. Renders [data-scoreboard], which moves the status-bar
 * scorebug aside on this page.
 */
export function Scoreboard({ v, desk, footer = null }) {
  const them = v.them;
  const win = v.win;
  const pctNum = win == null ? null : Math.round(win * 100);
  const bar = whatIfBar(desk);
  const mine = withChoices(slotTiles(desk), desk, "mine");
  const theirs = withChoices(v.oppSlots, desk, "theirs");
  // a what-if lock takes his call off the list below; say so, or a deadline could pass unseen (D260)
  const hidden = mine.filter((t) => t.assumed === "locked" && !t.said && t.gamesLeft > 0).length;
  return (
    <section aria-label="This week's matchup" data-scoreboard data-matchup={v.state} className="board-glow rounded-card p-3.5">
      <WhatIfRoot mine={mine} theirs={theirs} themName={them.name}>
        {bar && (
          <div role="status" className="-mx-3.5 -mt-3.5 mb-3 flex items-center gap-3 rounded-t-card border-b border-dashed border-border-strong bg-surface-2 py-1.5 pl-3.5 pr-2" data-whatif-bar>
            <PencilLine size={15} aria-hidden="true" className="shrink-0 text-accent-text" />
            <p className="min-w-0 flex-1 text-meta text-muted">
              <span className="font-semibold text-ink">{bar.count} assumed</span>
              {bar.fromPct && bar.toPct && (
                <span data-whatif-change>
                  {" "}· <span className="sr-only">rough win chance </span><span className="figure font-semibold">{bar.fromPct}</span> → <span className="figure font-bold text-ink">{bar.toPct}</span>
                </span>
              )}
              {hidden > 0 && <span className="block text-warn" data-calls-hidden>{hidden} {hidden === 1 ? "call" : "calls"} hidden by this</span>}
              {/* which ones: the pencils on the faces below say it on screen */}
              <span className="sr-only">. {bar.text.replace(/^\d+ assumed: /, "")}. {bar.contradictions.map((c) => c.text).join(" ")}</span>
            </p>
            <ResetAssume keep={onlySaid(keptAssume(desk))} />
          </div>
        )}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2">
          <Side team={v.me} banked={v.me.banked} projected={v.me.range?.mean} isMe />
          <div className="relative isolate text-center">
            {/* D198: the how-to guide's stage, a soft violet pool the hero figure sits on */}
            <span aria-hidden="true" className="pointer-events-none absolute -inset-x-8 -inset-y-3 -z-10 bg-[radial-gradient(closest-side,var(--color-accent-wash),transparent)]" />
            {pctNum != null ? (
              <>
                <Sheet
                  trigger={
                    <span className="block text-center">
                      <span className="figure block text-hero font-extrabold leading-none tracking-tight" data-win-prob>
                        <WinFigure value={win} />
                      </span>
                      <span className="mt-1 flex items-center justify-center gap-1 whitespace-nowrap text-meta text-muted max-[359px]:max-w-24 max-[359px]:whitespace-normal max-[359px]:leading-tight">
                        rough win chance <Info size={12} aria-hidden="true" className="text-secondary" />
                      </span>
                    </span>
                  }
                  triggerHint=": what it is and is not"
                  triggerClassName="rounded-control focus-visible:outline-2 focus-visible:outline-accent"
                  title="A rough win chance"
                  subtitle="If you follow the model's calls"
                >
                  <RoughBody desk={desk} />
                </Sheet>
                <WhatIfButton />
              </>
            ) : (
              <p className="pt-2 text-note font-semibold text-muted" data-win-prob="unknown">
                Win chance
                <br />
                unknown
              </p>
            )}
          </div>
          <Sheet
            trigger={<Side team={them} banked={them.banked} projected={them.range?.mean} right />}
            triggerHint="Show their week"
            triggerClassName="rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            title={them.name}
            subtitle={[them.ownerName, them.record].filter(Boolean).join(" · ") || null}
            leading={<TeamAvatar name={them.name} avatarId={them.avatarId} teamLogoUrl={them.teamLogoUrl} size="md" />}
          >
            <OpponentBody v={v} desk={desk} />
          </Sheet>
        </div>
        {pctNum != null && <HeroMeter win={win} />}
        <Duel mine={mine} theirs={theirs} />
      </WhatIfRoot>
      {footer}
    </section>
  );
}

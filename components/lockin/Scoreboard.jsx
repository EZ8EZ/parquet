import Link from "next/link";
import { ChevronRight, Clock } from "lucide-react";
import { Sheet } from "@/components/ui";
import { TeamAvatar } from "@/components/TeamAvatar";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { cn } from "@/lib/ui";
import { fmt } from "@/lib/lockin/view";
import { BEAT_NOTE, assumptionLines } from "@/lib/lockin/matchupView";
import { DECIDE_BUFFER_MIN, decideBy } from "@/lib/lockin/time";
import { OpponentBody } from "./Matchup";
import { OppStrip } from "./OppStrip";
import { ResetAssume } from "./AssumeTile";
import { WhatIfPanel } from "./WhatIfPanel";
import { slotTiles } from "@/lib/lockin/view";
import { whatIfBar, withChoices } from "@/lib/lockin/assumeView";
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
 * One team's side (D238): the projected final is the big number, because it is the one that moves
 * when you lock, hold or try a what-if; the banked score sits under it with a thin bar for how much
 * of the projection is already in the bank. Without a projection the banked score stays big.
 */
function Side({ team, banked, projected, record, right = false, isMe = false }) {
  const proj = Number.isFinite(projected) ? Math.round(projected) : null;
  const share = proj && Number.isFinite(banked) ? Math.max(0, Math.min(1, banked / proj)) : null;
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", right && "items-end text-right")} data-side={isMe ? "mine" : "theirs"}>
      <TeamAvatar name={team.name} avatarId={team.avatarId} teamLogoUrl={team.teamLogoUrl} size="sm" isMe={isMe} />
      <span className="mt-1 max-w-full text-meta font-semibold text-muted [overflow-wrap:anywhere]">{isMe ? "You" : team.name}</span>
      {proj != null ? (
        <>
          <span className="figure text-score font-bold text-ink" data-projected>
            {proj}
            <span className="sr-only"> projected</span>
          </span>
          <span className="text-micro text-secondary">
            <span className="figure font-semibold text-ink" data-banked>{banked == null ? "—" : fmt(banked)}</span> banked{record ? ` · ${record}` : ""}
          </span>
          {share != null && (
            <span aria-hidden="true" className="mt-0.5 h-[3px] w-14 overflow-hidden rounded-full bg-surface-2">
              <span className={cn("block h-full rounded-full", isMe ? "bg-accent" : "bg-them")} style={{ width: `${Math.round(share * 100)}%`, marginLeft: right ? "auto" : undefined }} />
            </span>
          )}
        </>
      ) : (
        <>
          <span className="figure text-score font-bold text-ink">{banked == null ? "—" : fmt(banked)}</span>
          <span className="text-micro text-secondary">banked{record ? ` · ${record}` : ""}</span>
        </>
      )}
    </div>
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
 * Home's scoreboard (direction A): your banked score and theirs either side of the rough
 * win chance (one tap explains "rough"), a tug bar whose soft edge says it is not
 * precise, both projected finals as means only (their range is too narrow to print;
 * it is in the opponent sheet with that caveat), your seven slot tiles and their row
 * (tap it for the opponent), then Tonight in one line. Renders [data-scoreboard], which
 * moves the status-bar scorebug aside on this page.
 */
export function Scoreboard({ v, desk, slots, record = null, footer = null }) {
  const them = v.them;
  const win = v.win;
  const pctNum = win == null ? null : Math.round(win * 100);
  const bar = whatIfBar(desk);
  return (
    <section aria-label="This week's matchup" data-scoreboard data-matchup={v.state} className="board-glow rounded-card p-3.5">
      {bar && (
        <div role="status" className="-mx-3.5 -mt-3.5 mb-3 rounded-t-card border-b border-dashed border-border-strong bg-surface-2 px-3.5 py-2.5" data-whatif-bar>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-micro font-semibold text-accent-text">What-if · {bar.count} assumed</p>
              <p className="mt-0.5 text-meta text-ink">{bar.text.replace(/^\d+ assumed: /, "")}</p>
              {bar.fromPct && bar.toPct && (
                <p className="mt-1 text-meta text-muted" data-whatif-change>
                  Rough win chance <span className="figure font-semibold text-ink">{bar.fromPct}</span> → <span className="figure font-bold text-ink">{bar.toPct}</span> with your assumptions
                </p>
              )}
              {bar.contradictions.map((c) => (
                <p key={`${c.side}${c.slot}`} className="mt-1 text-meta text-warn">
                  {c.text}
                </p>
              ))}
            </div>
            <ResetAssume />
          </div>
        </div>
      )}
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
        <Side team={v.me} banked={v.me.banked} projected={v.me.range?.mean} record={record} isMe />
        <div className="relative isolate pt-1 text-center">
          {/* D198: the how-to guide's stage, a soft violet pool the hero figure sits on */}
          <span aria-hidden="true" className="pointer-events-none absolute -inset-x-8 -inset-y-3 -z-10 bg-[radial-gradient(closest-side,var(--color-accent-wash),transparent)]" />
          {pctNum != null ? (
            <>
              <p className={cn("figure text-hero font-extrabold leading-none tracking-tight", pctNum >= 55 ? "text-positive" : pctNum <= 45 ? "text-negative" : "text-ink")} data-win-prob>
                {pctNum}
                <span className="text-display font-bold">%</span>
              </p>
              <div className="mt-0.5 flex items-center justify-center gap-1 whitespace-nowrap text-note text-muted">
                <span>to win ·</span>
                <Sheet
                  trigger={
                    <span className="text-secondary underline decoration-dotted underline-offset-4">
                      rough<span className="sr-only">: what the win chance is and is not</span>
                    </span>
                  }
                  triggerHint="Show details"
                  triggerClassName="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control focus-visible:outline-2 focus-visible:outline-accent"
                  title="A rough win chance"
                  subtitle="If you follow the model's calls"
                >
                  <RoughBody desk={desk} />
                </Sheet>
              </div>
              {/* D238: the what-if sits under the number it changes, not at the foot of the card */}
              <WhatIfPanel compact mine={withChoices(slotTiles(desk), desk, "mine")} theirs={withChoices(v.oppSlots, desk, "theirs")} themName={them.name} />
            </>
          ) : (
            <p className="pt-2 text-note font-semibold text-muted" data-win-prob="unknown">
              Win chance
              <br />
              unknown
            </p>
          )}
        </div>
        <Side team={them} banked={them.banked} projected={them.range?.mean} record={them.record} right />
      </div>

      {pctNum != null && (
        <div role="img" aria-label={`Rough win chance ${pctNum} percent`} className="relative mt-3 h-2 overflow-hidden rounded-full bg-them">
          <span className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${pctNum}%` }} />
          {/* a soft edge: the estimate is rough, so the boundary is not drawn sharp */}
          <span className="absolute inset-y-0 w-8 -translate-x-1/2 bg-gradient-to-r from-accent to-them blur-[3px]" style={{ left: `${pctNum}%` }} />
        </div>
      )}

      <div className="mt-3">{slots}</div>

      <Sheet
        trigger={
          <span className="mt-2 flex min-h-11 items-center gap-1.5 border-t border-border pt-1 text-meta">
            <span className="min-w-0 flex-1 font-semibold text-muted">
              {them.name}
              {/* a count stays with its word ("1 done"), so a wrap never leaves a word alone on the next line */}
              {v.oppSummary ? <span className="font-normal text-secondary"> · {v.oppSummary.replace(/(\d) /g, "$1 ")}</span> : <span className="sr-only">: no slots</span>}
            </span>
            <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-accent-text" />
          </span>
        }
        triggerHint="Show details"
        triggerClassName="block w-full rounded-control text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        title={them.name}
        subtitle={[them.ownerName, them.record].filter(Boolean).join(" · ") || null}
        leading={<TeamAvatar name={them.name} avatarId={them.avatarId} teamLogoUrl={them.teamLogoUrl} size="md" />}
      >
        <OpponentBody v={v} desk={desk} />
      </Sheet>
      <OppStrip slots={withChoices(v.oppSlots, desk, "theirs")} />
      {pctNum == null && <WhatIfPanel mine={withChoices(slotTiles(desk), desk, "mine")} theirs={withChoices(v.oppSlots, desk, "theirs")} themName={them.name} />}
      {footer}
    </section>
  );
}

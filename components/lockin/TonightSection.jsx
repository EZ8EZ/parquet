import Link from "@/components/ui/Link";
import { AlertTriangle, ArrowRight, ChevronRight, Info } from "lucide-react";
import { Card, Chip, Disclosure, List, SectionHeader } from "@/components/ui";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { fmt } from "@/lib/lockin/view";
import { swapScale, tonightView } from "@/lib/lockin/tonightView";
import { DeckTrigger } from "./PlayerDeck";
import { Countdown, DECIDE_BUFFER_MIN, Deadline } from "./TonightClock";
import { displayTz, stripZone } from "@/lib/lockin/time";
import { Reveal } from "@/components/ui/Motion";

function Face({ id, v, size = "sm" }) {
  const p = v.players[id];
  return <PlayerAvatar name={p?.name ?? id} team={p?.team} playerId={id} size={size} decorative />;
}

function Listing({ p }) {
  if (!p?.listing) return null;
  return (
    <Chip tone={p.listing.assumed === "listed_out" ? "negative" : "warn"} size="sm" icon={AlertTriangle}>
      {p.listing.status}
    </Chip>
  );
}

const nameOf = (v, id) => v.players[id]?.name ?? `Player ${id}`;

/**
 * Under or over the swap line, labelled as a model estimate. A final score needs no inputs (the bar
 * above prints it and the line); a projection keeps its figure and range (design principle 6).
 */
function Estimate({ a }) {
  const i = a.belowInputs;
  const inputs = i.final != null ? null : `projected ${fmt(i.projectedFinal)}${i.band ? ` (${fmt(i.band[0])}–${fmt(i.band[1])})` : ""}${i.lineNow ? ` vs ${fmt(i.threshold)} now` : ""}`;
  return (
    <p className="mt-1 text-meta text-secondary">
      Model estimate: <span className="font-semibold text-ink">{a.below ? "under" : "over"} the swap line</span>
      {inputs ? ` · ${inputs}` : ""}
    </p>
  );
}

/** Threshold and the starter's points so far on one scale; facts only, no projection. */
function SwapBar({ a, v }) {
  const early = v.players[a.earlyId];
  const line = early?.line ?? null;
  const sc = swapScale(a.threshold, line);
  const live = early?.status === "in_game";
  const final = early?.status === "complete";
  return (
    <div className="mt-2">
      <Reveal className="relative h-3 rounded-full bg-elevated" aria-hidden="true">
        {sc.pointsPct != null && <span className="bar-grow absolute inset-y-0 left-0 rounded-full bg-secondary" style={{ width: `${sc.pointsPct}%` }} />}
        {sc.thresholdPct != null && <span className="absolute -inset-y-1 w-0.5 rounded-full bg-accent" style={{ left: `${sc.thresholdPct}%` }} />}
      </Reveal>
      <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-meta text-secondary">
        <span>
          {line ? (
            <>
              <span className="figure font-semibold text-ink">{fmt(line.fpSoFar)}</span> pts, {fmt(line.minutesSoFar)} min
              {line.usualMinutes != null ? ` of his usual ${fmt(line.usualMinutes)}` : ""}
              {final ? " (final)" : live ? " so far" : ""}
            </>
          ) : (
            `${nameOf(v, a.earlyId)}'s game has not started`
          )}
        </span>
        <span>
          swap line <span className="figure font-semibold text-accent-text">{fmt(a.threshold)}</span> at the deadline
        </span>
      </p>
      {a.below != null && a.belowInputs && <Estimate a={a} />}
    </div>
  );
}

function Action({ a, v }) {
  if (a.kind === "start") {
    return (
      <DeckTrigger playerId={a.playerId} hint="Show details" className="rounded-control">
        <span className="flex items-center gap-3 py-2">
          <Face id={a.playerId} v={v} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5 text-body font-semibold text-ink">
              Start {nameOf(v, a.playerId)} in {a.slotLabel}
              <Listing p={v.players[a.playerId]} />
            </span>
            <span className="block text-meta text-secondary">
              {a.threshold != null && a.replacesPlayerId
                ? `His earlier game first; ${nameOf(v, a.replacesPlayerId)} can still come in before his ${a.laterTip ?? "later"} start`
                : a.replacesPlayerId
                  ? `${nameOf(v, a.replacesPlayerId)} has no game tonight and keeps his later games`
                  : "For his game tonight"}
            </span>
          </span>
          <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-faint" />
        </span>
      </DeckTrigger>
    );
  }
  if (a.kind === "swap") {
    return (
      <div className="py-2">
        <DeckTrigger playerId={a.laterId} hint="Show details" className="rounded-control">
          <span className="flex items-center gap-2">
            <Face id={a.earlyId} v={v} />
            <ArrowRight size={14} aria-hidden="true" className="shrink-0 text-faint" />
            <Face id={a.laterId} v={v} />
            <span className="min-w-0 flex-1 pl-1">
              <span className="flex flex-wrap items-center gap-1.5 text-body font-semibold text-ink">
                Swap {nameOf(v, a.laterId)} in for {nameOf(v, a.earlyId)}
                {a.slotLabel && <Chip size="sm">{a.slotLabel}</Chip>}
                <Listing p={v.players[a.laterId]} />
              </span>
              <span className="block text-meta text-secondary">
                {/* the deadline is the card's heading; the condition is the line's job */}
                If {nameOf(v, a.earlyId)}&apos;s projected final is under the swap line
              </span>
            </span>
          </span>
        </DeckTrigger>
        <SwapBar a={a} v={v} />
      </div>
    );
  }
  return (
    <p className="py-2 text-body text-ink">
      Lock or hold {nameOf(v, a.playerId)}: {fmt(a.x)} now, {fmt(a.expectedIfHeld)} expected if held
    </p>
  );
}

function Starting({ node, v }) {
  if (!node.starting.length) return null;
  // Each starter is a tap target for his player sheet.
  return (
    <div>
      <p className="text-meta text-secondary">Starting then</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {node.starting.map((id) => {
          const p = v.players[id];
          return (
            <li key={id}>
              <DeckTrigger playerId={id} hint="Show details" className="rounded-full">
                <span className="flex min-h-11 items-center gap-2 rounded-full bg-elevated py-1 pl-1 pr-3 text-note text-ink">
                  <Face id={id} v={v} />
                  <span className="font-semibold">{nameOf(v, id)}</span>
                  {p?.slotLabel && (
                    <span className="text-meta text-secondary">
                      <span className="sr-only">in </span>
                      {p.slotLabel}
                    </span>
                  )}
                  <Listing p={p} />
                </span>
              </DeckTrigger>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Swaps into one slot-filler, a line each: who for whom, and the finish that decides it. */
function Swaps({ swaps, v }) {
  const byLater = Map.groupBy(swaps, (a) => a.laterId);
  return [...byLater].map(([laterId, list]) => (
    <DeckTrigger key={laterId} playerId={laterId} hint="Show details" className="rounded-control">
      <span className="flex items-center gap-3 py-2">
        <Face id={laterId} v={v} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5 text-note font-semibold text-ink">
            Swap in {nameOf(v, laterId)}
            <Listing p={v.players[laterId]} />
          </span>
          {list.map((a) => (
            <span key={a.earlyId} className="block text-meta text-secondary">
              if {nameOf(v, a.earlyId)} is heading under <span className="figure font-semibold text-ink">{fmt(a.threshold)}</span>
            </span>
          ))}
        </span>
        <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-faint" />
      </span>
    </DeckTrigger>
  ));
}

/**
 * One deadline (D257): its time, the lineup moves due by then, then the calls due by then. `calls` maps
 * a player to his call card; without one his call is a plain line. The next deadline counts down.
 */
function Group({ node, v, calls, frozenAt, next = false }) {
  const carded = node.actions.filter((a) => a.kind === "lock_or_hold" && calls?.has(a.playerId));
  const shown = new Set(carded.map((a) => a.playerId));
  const live = (a) => a.kind === "swap" && (v.players[a.earlyId]?.line || a.below != null);
  const swaps = node.actions.filter((a) => a.kind === "swap" && !live(a));
  const rest = node.actions.filter((a) => !shown.has(a.playerId) && !swaps.includes(a));
  const starting = node.starting.filter((id) => !shown.has(id) && !rest.some((a) => a.playerId === id));
  const moves = rest.length + swaps.length + starting.length > 0;
  return (
    <div {...(next ? { "data-tonight-next": "" } : {})}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 px-1">
        <h3 className="text-note font-bold text-ink">
          <Deadline tz={v.tz} nowMs={v.nowMs} at={node.at} fallback={node.atText} capitalize />
        </h3>
        {next && node.at && <Countdown at={node.at} frozenAt={frozenAt} pill bufferMin={DECIDE_BUFFER_MIN} />}
      </div>
      <div className="space-y-2">
        {moves && (
          <Card pad="sm" className="space-y-1">
            {starting.length > 0 && <Starting node={{ ...node, starting }} v={v} />}
            {(rest.length > 0 || swaps.length > 0) && (
              <div className="divide-y divide-border">
                {rest.map((a, i) => (
                  <Action key={i} a={a} v={v} />
                ))}
                <Swaps swaps={swaps} v={v} />
              </div>
            )}
          </Card>
        )}
        {carded.map((a) => (
          <div key={a.playerId}>{calls.get(a.playerId)}</div>
        ))}
      </div>
    </div>
  );
}

function NodeRow({ node, v }) {
  const main = node.actions[0];
  const id = main ? (main.kind === "swap" ? main.laterId : main.playerId) : node.starting[0];
  const summary = node.actions.length
    ? node.actions.map((a) => (a.kind === "swap" ? `swap ${nameOf(v, a.laterId)} in for ${nameOf(v, a.earlyId)} if under ${fmt(a.threshold)}` : a.kind === "start" ? `start ${nameOf(v, a.playerId)} in ${a.slotLabel}` : `lock or hold ${nameOf(v, a.playerId)}`)).join("; ")
    : `${node.starting.map((pid) => nameOf(v, pid)).join(", ")} ${node.starting.length === 1 ? "starts" : "start"}`;
  const face = (
    <span className="flex min-h-14 items-center gap-3 px-4 py-2.5">
      <span className="flex -space-x-2" aria-hidden="true">
        {(node.starting.length ? node.starting : [id]).filter(Boolean).slice(0, 3).map((pid) => (
          <Face key={pid} id={pid} v={v} />
        ))}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-ink">
          <Deadline tz={v.tz} nowMs={v.nowMs} at={node.at} fallback={node.atText} capitalize />
        </span>
        <span className="block text-meta text-secondary">{summary[0].toUpperCase() + summary.slice(1)}</span>
      </span>
      {id && <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-faint" />}
    </span>
  );
  return (
    <li>
      {id ? (
        <DeckTrigger playerId={id} hint="Show details">
          {face}
        </DeckTrigger>
      ) : (
        face
      )}
    </li>
  );
}

function HowItWorks({ record }) {
  return (
    <Disclosure summary="How tonight's order is worked out">
      <p>With more playable players than slots, the earlier tip goes in first: his line is information, and a later player can still replace him. League practice, as confirmed by the owner:</p>
      <ol className="mt-1.5 list-decimal space-y-1 pl-4">
        <li>A starter subbed out loses that game&apos;s score for good.</li>
        <li>A starter can be subbed out while his game is in progress.</li>
        <li>The incoming player must be in the slot before his game&apos;s listed start time, not the actual tip.</li>
        <li>Swaps on a slot and re-entry for a player are unlimited.</li>
      </ol>
      <p className="mt-1.5">
        Ordering players by listed start gained <span className="figure font-semibold text-ink">+{record.gain}</span> points per team-week in a backtest on final scores (n={record.n} team-weeks, 95% interval +{record.lo} to +{record.hi}, assuming early games finish within 150 minutes). There is no record yet for swaps made mid-game, and the in-game projection behind the swap line has not been measured on this league&apos;s full scoring.
      </p>
      <p className="mt-1.5">
        Injury listings: for players listed GTD or DTD by Sleeper, expected values assume he plays, because Sleeper&apos;s listings have no measured play rate. Listings on the official NBA injury report count at the share of such players who played, 2022-2025: Questionable 55%, Doubtful 3%, Probable 95%.
      </p>
    </Disclosure>
  );
}

const RECORD = { gain: 0.88, n: 240, lo: 0.44, hi: 1.41 };

/** One caption line with an info glyph, inset a little so it reads with the list above it. */
function Caveat({ children }) {
  return (
    <p className="flex gap-1.5 px-1">
      <Info size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-info" />
      <span>{children}</span>
    </p>
  );
}

/** Tonight's listed starts as deadlines: the next one counting down, the rest in order under it. */
export function TonightSection({ desk, compact = false, fullHref = "/lockin", frozenAt = null, inTab = false, calls = null }) {
  const tv = tonightView(desk);
  const v = tv ? { ...tv, tz: displayTz(desk), nowMs: frozenAt ? Date.parse(frozenAt) : Date.parse(desk.generatedAt) } : null;
  // Inside /lockin's Tonight tab the tab is the title; the heading stays for screen readers.
  const heading = inTab ? (
    <h2 id="tonight-title" className="sr-only">
      Tonight
    </h2>
  ) : (
    <SectionHeader id="tonight-title" title="Tonight" />
  );
  if (!v) return null;
  if (v.status === "no_games") {
    return (
      <section aria-labelledby="tonight-title" data-tonight="no_games">
        {heading}
        <p className="rounded-card bg-surface px-4 py-3 text-body text-muted">
          No games for your players tonight{v.nextDay ? `. Next game day: ${v.nextDay.day}.` : "."}
        </p>
      </section>
    );
  }
  // the caveat shows only when a player on tonight's open track is listed GTD or DTD
  const onTrack = [v.next, ...v.later].filter(Boolean).flatMap((n) => [...n.starting, ...n.actions.flatMap((a) => [a.playerId, a.earlyId, a.laterId])]);
  // D151: a Questionable or Doubtful from the official report has a measured share; Sleeper's GTD/DTD does not
  const uncertain = onTrack.some((id) => id && v.players[id]?.listing?.assumed === "listed_uncertain" && !v.players[id]?.listing?.measured);
  const official = onTrack.some((id) => id && v.players[id]?.listing?.official && v.players[id]?.listing?.measured);
  return (
    <section aria-labelledby="tonight-title" data-tonight={v.next ? "open" : v.afterAhead?.length ? "after" : "passed"}>
      {heading}
      {v.notes.length > 0 && (
        <div role="status" className="mb-2 flex gap-2 rounded-control bg-surface-2 px-3 py-2 text-note text-ink">
          <Info size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-info" />
          <ul>
            {v.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      )}
      {!v.tipsKnown && <p className="mb-2 text-meta text-secondary">Start times not out yet; ordered by game.</p>}
      {v.next ? (
        <Group node={v.next} v={v} calls={calls} frozenAt={frozenAt} next />
      ) : (
        v.afterAhead?.length ? (
          // games are on: what to do after each one is still ahead, so tonight is not over
          <Card pad="sm" className="space-y-2" data-tonight-after>
            <p className="text-body font-semibold text-ink">Games on now: after-game calls below</p>
            <ul className="space-y-1.5">
              {v.afterAhead.map((g) => (
                <li key={g.playerId} className="text-note text-muted">
                  <span className="font-semibold text-ink">{nameOf(v, g.playerId)}:</span> {stripZone(g.text ?? "").replace(/^After his game:\s*/i, "") || `${fmt(g.expectedIfHeld)} expected if held, ${g.gamesAfter} ${g.gamesAfter === 1 ? "game" : "games"} left after tonight`}
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <p className="rounded-card bg-surface px-4 py-3 text-body text-muted">Every decision point tonight has passed.</p>
        )
      )}
      {/* Home: a later deadline with a move to make shows as a row; the rest are one link */}
      {compact && v.later.some((n) => n.actions.length) && (
        <List className="mt-2" aria-label="Later moves tonight">
          {v.later
            .filter((n) => n.actions.length)
            .map((n) => (
              <NodeRow key={n.key} node={n} v={v} />
            ))}
        </List>
      )}
      {v.later.length > 0 &&
        (compact ? (
          v.later.some((n) => !n.actions.length) && (
            <Link href={fullHref} className="mt-1 inline-flex min-h-11 items-center gap-0.5 text-note font-semibold text-accent-text">
              {v.later.filter((n) => !n.actions.length).length} more {v.later.filter((n) => !n.actions.length).length === 1 ? "deadline" : "deadlines"} tonight
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          )
        ) : (
          <ul className="mt-5 space-y-5" aria-label="Later deadlines tonight">
            {v.later.map((n) => (
              <li key={n.key}>
                <Group node={n} v={v} calls={calls} />
              </li>
            ))}
          </ul>
        ))}
      {/* the listing caveats close the track as one caption under it, not wedged between the next deadline and the later ones */}
      {(uncertain || official) && (
        <div className="mt-2 space-y-1 text-meta text-secondary" data-tonight-caveat>
          {uncertain && <Caveat>GTD or DTD on Sleeper: assumed to play (no measured rate).</Caveat>}
          {official && <Caveat>Official injury report: counted at Q 55%, D 3%, P 95% played (2022-25).</Caveat>}
        </div>
      )}
      {!compact && v.passed.length > 0 && (
        <Disclosure className="mt-1" summary={`${v.passed.length} ${v.passed.length === 1 ? "deadline" : "deadlines"} passed`}>
          <ul className="space-y-1">
            {v.passed.map((n) => (
              <li key={n.key}>
                <Deadline tz={v.tz} nowMs={v.nowMs} at={n.at} fallback={n.atText} capitalize />: {n.starting.map((id) => nameOf(v, id)).join(", ") || n.actions.length + " decisions"}
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
      {!compact && v.afterGames.length > 0 && (
        <Disclosure summary="After tonight's games: what holding is worth">
          <ul className="space-y-1">
            {v.afterGames.map((g) => (
              <li key={g.playerId}>
                {nameOf(v, g.playerId)}: <span className="figure font-semibold text-ink">{fmt(g.expectedIfHeld)}</span> expected if held, {g.gamesAfter} {g.gamesAfter === 1 ? "game" : "games"} left after tonight
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
      {!compact && <HowItWorks record={RECORD} />}
    </section>
  );
}

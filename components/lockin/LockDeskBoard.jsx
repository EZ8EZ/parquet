import { AlertTriangle, CalendarDays } from "lucide-react";
import { Disclosure, EmptyState, List, ListRow, SectionHeader, StatTile, Tabs } from "@/components/ui";
import { isFixtureDesk, loadLockDesk, lockedRangeWin } from "@/lib/lockin/source";
import { firstUp, gapLines, groupCards, playerSubtitle, resultLine, shortDate, stateBody } from "@/lib/lockin/view";
import { DeckTrigger, PlayerDeck } from "./PlayerDeck";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { Opp } from "./Opp";
import { panelContent } from "./panelContent";
import { loadPlayerPanel } from "./panelAction";
import { SlotCells } from "./SlotCells";
import { NoOpponent } from "./Matchup";
import { WinTable } from "./WinTable";
import { SeasonBook } from "./SeasonBook";
import { matchupView } from "@/lib/lockin/matchupView";
import { slotTiles } from "@/lib/lockin/view";
import { CallFooter, CallTop } from "./CallTop";
import { CallRow, NextCall } from "./CallRow";
import { PlayerRow } from "./PlayerRow";
import { WeekPlan } from "./WeekPlan";
import { weekPlan } from "@/lib/lockin/weekPlan";
import { MethodNote } from "./MethodNote";
import { TonightSection } from "./TonightSection";
import { tonightView } from "@/lib/lockin/tonightView";
import { isCall } from "@/lib/lockin/holdView";
import { callRows, nextDeadline, tonightLine } from "@/lib/lockin/matchupView";
import { seasonBook } from "@/lib/lockin/seasonBook";
import { seasonRun } from "@/lib/lockin/seasonRun";
import { fixtureSeason } from "@/lib/lockin/fixtureSeason";
import { loadBoard } from "@/lib/odds/board";
import { displayTz } from "@/lib/lockin/time";
import { serialiseAssume } from "@/lib/lockin/assume";
import { Scoreboard, TonightFoot } from "./Scoreboard";
import { keptAssume, withChoices } from "@/lib/lockin/assumeView";
import { StartRow } from "./CallList";
import { ScenarioProvider } from "./Scenarios";
import { scenarioOf } from "@/lib/lockin/scenarioDesk";
import { Deadline } from "./TonightClock";
import { after } from "next/server";
import { activeLeagueId } from "@/lib/providers";
import { readPreviousGrades, recordGrades, regradeShift } from "@/lib/lockin/regrade";

function Gaps({ desk }) {
  const lines = gapLines(desk);
  if (!lines.length) return null;
  return (
    <div role="status" className="mb-3 rounded-control bg-warn-wash px-3 py-2 text-note text-ink">
      <p className="flex items-center gap-2">
        <AlertTriangle size={16} aria-hidden="true" className="shrink-0 text-warn" />
        Incomplete Sleeper data; what loaded is shown.
      </p>
      <Disclosure summary="What is missing" bodyClassName="bg-transparent p-0">
        <ul className="list-disc pl-4">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </Disclosure>
    </div>
  );
}

function FirstUp({ fu, title, tappable = false, className, moreHref = null }) {
  if (!fu) return null;
  const shown = fu.players.slice(0, 4);
  const more = fu.players.length - shown.length;
  return (
    <>
      <SectionHeader className={className} title={title ?? (fu.tonight ? "First up tonight" : `First up ${fu.day} ${shortDate(fu.date)}`)} />
      <List>
        {shown.map((p) => {
          const row = <ListRow as={tappable ? "span" : undefined} chevron={tappable} leading={p.slotLabel ?? "BN"} avatar={<PlayerAvatar name={p.name} team={p.team} playerId={p.playerId} size="sm" decorative />} title={p.name} meta={<Opp team={p.opponent} away={p.away} />} />;
          return tappable ? (
            <li key={p.playerId}>
              <DeckTrigger playerId={p.playerId} hint="Show details">
                {row}
              </DeckTrigger>
            </li>
          ) : (
            <li key={p.playerId}>{row}</li>
          );
        })}
        {more > 0 && <li>{moreHref ? <ListRow href={moreHref} title={`${more} more ${fu.tonight ? "tonight" : `on ${fu.day}`}`} meta="Every player and night" /> : <ListRow title={`${more} more ${fu.tonight ? "tonight" : `on ${fu.day}`}`} meta="All on the Players tab" />}</li>}
      </List>
    </>
  );
}

function BetweenWeeks({ desk }) {
  const bw = desk.betweenWeeks;
  const line = resultLine(bw);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <StatTile label={`Week ${desk.week}`} value={bw?.result ? bw.result.outcome : "Final"} sub={line ? line.replace(/^Week \d+: \w+ /, "") : "result not loaded"} />
        <StatTile label={`Week ${desk.nextWeek.week} starts`} value={shortDate(desk.nextWeek.start)} />
      </div>
      {bw?.firstGames && <FirstUp fu={{ ...bw.firstGames, tonight: false, players: bw.firstGames.players.map((p) => ({ ...p, slotLabel: null })) }} title={`First up ${bw.firstGames.day} ${shortDate(bw.firstGames.date)}`} />}
    </div>
  );
}

/**
 * Every player's sheet: its title row now, its body on the first tap (D254). The bodies were most of
 * the page's weight, sent again by every live refresh. A deep link (?open=) still brings its own.
 * A call's decision comes with the page (D262), so the thing he is opened for never waits; the calls
 * lead, in decide-by order, so a swipe goes from one to the next.
 */
function panelsFor(desk, methodHref, open, { calls, applied, sleeperHref }) {
  const byId = new Map(desk.cards.map((c) => [c.playerId, c]));
  const order = desk.slotPressure?.rowOrder ?? desk.cards.map((c) => c.playerId);
  const slotFirst = [...calls.keys(), ...desk.slots.map((s) => s.playerId).filter(Boolean), ...order];
  return [...new Set(slotFirst)]
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((c) => ({
      id: c.playerId,
      title: c.name,
      leading: <PlayerAvatar name={c.name} team={c.team} playerId={c.playerId} size="md" decorative />,
      subtitle: playerSubtitle(c),
      content: c.playerId === open ? panelContent(desk, c.playerId, methodHref) : null,
      ...(calls.has(c.playerId) ? { top: <CallTop card={c} row={calls.get(c.playerId)} />, footer: <CallFooter row={calls.get(c.playerId)} applied={applied} sleeperHref={sleeperHref} /> } : {}),
    }));
}

/**
 * D243: today's replay grades, stored per rules version, and what moved since the last version this
 * roster was graded under. Fixture desks and replays are left alone. Never throws.
 */
async function withRegrade(desk) {
  const weeks = desk.scorecard?.season?.weeks;
  if (!weeks?.length || desk.rosterId == null || !desk.season || isFixtureDesk(desk)) return desk.scorecard;
  let leagueId;
  try {
    leagueId = activeLeagueId();
  } catch {
    return desk.scorecard;
  }
  const key = { leagueId, rosterId: desk.rosterId, season: desk.season };
  const previous = await readPreviousGrades(key);
  after(() => recordGrades({ ...key, weeks }));
  return { ...desk.scorecard, regrade: regradeShift(weeks, previous), graded: true };
}

/**
 * D271: the Season tab's weeks. The pairings and team levels come from the weekly odds board, the finals from
 * the desk. Levels are the password view's, as on the odds page; everyone else gets pairings and results.
 */
async function seasonOf(desk, { rosterId, scorecard, mv, names, full }) {
  let s = null;
  if (isFixtureDesk(desk)) s = fixtureSeason(rosterId);
  else {
    const board = await loadBoard();
    const mine = board.season === String(desk.season) ? board.sos?.teams.find((t) => t.rosterId === Number(rosterId)) : null;
    if (mine) s = { games: mine.games, levels: new Map(board.sos.teams.map((t) => [t.rosterId, t.mu])), expWins: mine.expWins, through: board.sos.through, regEnd: board.sos.regEnd };
  }
  const now = mv?.me?.range && mv?.them?.range ? { me: mv.me.range.mean, them: mv.them.range.mean } : null;
  return seasonRun({ rosterId: Number(rosterId), week: desk.week, finals: desk.finals, replay: scorecard?.season, now, names, ...s, ...(full ? {} : { levels: null, expWins: null }) });
}

/**
 * The lock-or-hold board for one roster. mode "compact" is Home's week section: the
 * seven slots, the most urgent decision in full, the other live ones as rows. mode
 * "full" is /lockin: the scoreboard, then Up next / Week / Season tabs (D233, D271).
 * Every player opens in one sheet with previous / next.
 */
export async function LockDeskBoard({ rosterId, mode = "full", players = null, open = null, replay = null, fullHref = "/lockin", desk: given = null, methodOpen = false, me = null, them = null, tab = null, sleeperHref = null, names = {}, fullAccess = false }) {
  const desk = given ?? (await loadLockDesk({ rosterId, players, replay }));
  const compact = mode === "compact";
  const scorecard = compact ? desk.scorecard : await withRegrade(desk);
  const methodHref = `${fullHref}${fullHref.includes("?") ? "&" : "?"}method=open#lockin-method`;
  const common = { "data-lockin-board": mode, "data-status": desk.status, "data-requests": `${desk.requests.count}/${desk.requests.budget}`, "data-engine-ms": desk.requests.wallMs ?? "" };

  if (desk.status !== "in_season") {
    return (
      <section aria-label="Lock-in" {...common}>
        <Gaps desk={desk} />
        {desk.status === "between_weeks" && desk.nextWeek ? (
          <BetweenWeeks desk={desk} />
        ) : (
          <EmptyState icon={<CalendarDays size={28} aria-hidden="true" />} title={{ offseason: "No lock-in week", no_matchup: "No matchup this week", unavailable: "Lock-in data unavailable" }[desk.status] ?? "Nothing to show"}>
            {stateBody(desk)}
          </EmptyState>
        )}
      </section>
    );
  }

  const groups = groupCards(desk);
  const kept = keptAssume(desk);
  const heroes = new Map(groups.live.filter(isCall).map((c) => [c.playerId, c]));
  const hazardOnly = groups.live.filter((c) => !isCall(c));
  // Tonight: listed starts as deadlines (lib/lockin/tonightView.js)
  const tv = tonightView(desk);
  const tonightGames = tv?.status === "games";
  const nodes = tonightGames ? [tv.next, ...tv.later].filter(Boolean) : [];
  const tonightCalls = nodes.flatMap((n) => n.actions.filter((a) => a.kind === "lock_or_hold" && heroes.has(a.playerId)).map((a) => a.playerId));
  const allRows = callRows(desk);
  const rowById = new Map(allRows.filter((r) => r.kind !== "start" && heroes.has(r.playerId)).map((r) => [r.playerId, r]));
  // one order everywhere (page, sheet, faces): tonight's deadlines, then as callRows sorts them
  const calls = new Map([...new Set([...tonightCalls, ...rowById.keys()])].filter((id) => rowById.has(id)).map((id) => [id, rowById.get(id)]));
  const rail = [...calls.values()].map((r) => ({ id: r.playerId, name: r.name, team: r.team, lean: r.reuse?.pick ?? r.lean?.value ?? null, wait: r.action === "wait" && !r.reuse }));
  const panels = panelsFor(desk, methodHref, open, { calls, applied: kept, sleeperHref: isFixtureDesk(desk) ? null : sleeperHref });
  const deck = { panels, rail, initialOpen: open, stamp: desk.generatedAt, load: loadPlayerPanel, ask: { rosterId: desk.rosterId ?? rosterId, assume: serialiseAssume(kept) || null, replay, methodHref } };
  const fu = firstUp(desk);

  // Head-to-head: the scoreboard when there is an opponent; without one, one quiet line and the slots.
  const mv = matchupView(desk, { me, them });

  // the countdown runs from the board's own moment for the fixture and recorded replays
  const frozenAt = isFixtureDesk(desk) || replay ? desk.generatedAt : null;
  const tonight = tv ? <TonightSection desk={desk} compact fullHref={fullHref} frozenAt={frozenAt} /> : null;

  // D253: every scenario control on the board shares one store, seeded with the board itself
  const scenarios = { rosterId: desk.rosterId ?? rosterId, stamp: desk.generatedAt, board: scenarioOf(desk, kept), applied: kept, theirs: withChoices(mv?.oppSlots ?? [], desk, "theirs"), themName: mv?.them?.name ?? null, rangeWin: await lockedRangeWin(desk, { players, replay }) };

  const hazardRow = (id) => <List key={id}><PlayerRow card={desk.cards.find((c) => c.playerId === id)} /></List>;
  const callNode = (r) => (r.kind === "start" ? <StartRow key={`start-${r.playerId}`} r={r} withWhen={compact} /> : heroes.has(r.playerId) ? <CallRow key={r.playerId} card={heroes.get(r.playerId)} row={r} /> : hazardRow(r.playerId));

  if (compact) {
    // Home (direction A): the scoreboard with Tonight in its footer, then Your calls.
    const tz = displayTz(desk);
    const line = tonightLine(desk);
    const sep = fullHref.includes("?") ? "&" : "?";
    const foot = line ? <TonightFoot line={line} tz={tz} frozenAt={frozenAt} nowMs={frozenAt ? Date.parse(frozenAt) : Date.parse(desk.generatedAt)} href={`${fullHref}${sep}tab=tonight`} /> : null;
    const tiles = <SlotCells tiles={withChoices(slotTiles(desk), desk, "mine")} />;
    const book = seasonBook(desk.scorecard?.season, desk.week);
    return (
      <ScenarioProvider {...scenarios}>
      <PlayerDeck {...deck}>
        <section aria-label="Lock-in" {...common}>
          <Gaps desk={desk} />
          {mv && mv.state !== "none" ? (
            <Scoreboard v={mv} desk={desk} footer={foot} />
          ) : (
            <div className="rounded-card bg-surface p-3.5">
              {mv?.state === "none" && <NoOpponent />}
              {tiles}
              {foot}
            </div>
          )}
          {!line && tonight}
          {allRows.length > 0 ? (
            <section aria-labelledby="calls-title">
              <SectionHeader id="calls-title" title={`Your calls · ${allRows.length}`} className="mt-5" href={desk.whatIf ? `${fullHref}${sep}tab=options` : null} cta={desk.whatIf ? "Win % table" : null} />
              <div className="space-y-2">{allRows.map(callNode)}</div>
            </section>
          ) : tonightGames ? null : (
            <FirstUp fu={fu} tappable moreHref={fullHref} className="mt-5" />
          )}
          <List className="mt-3">
            {book && (
              <li>
                <ListRow href={`${fullHref}${sep}tab=history&wv=locks`} title="You against the lock rule" meta={`${book.totalText} over ${book.n === 1 ? "1 week" : `${book.n} weeks`}`} chevron />
              </li>
            )}
            <li>
              <ListRow href={`${fullHref}${sep}tab=week`} title="The week by slot" meta="Games left, and the score worth locking at" chevron />
            </li>
          </List>
        </section>
      </PlayerDeck>
      </ScenarioProvider>
    );
  }

  // The lock board: the same scoreboard as Home, then Up next · Week · Season (D233).
  // Up next is one timeline (D257): the soonest call pinned with its countdown, then the deadlines in
  // order, each with its lineup moves and its calls as rows (D262). Bench moves the win chance assumes
  // (whatIf.plan "then_start") sit at their own deadline. The win chance by call is behind a tap.
  const starts = allRows.filter((r) => r.kind === "start");
  const inTonight = new Map(tonightCalls.filter((id) => calls.has(id)).map((id) => [id, callNode(calls.get(id))]));
  const laterGroups = [...Map.groupBy(allRows.filter((r) => (r.kind === "start" ? true : calls.has(r.playerId) && !inTonight.has(r.playerId))), (r) => r.deadline ?? "")].sort(([p], [q]) => (p ? Date.parse(p) : 0) - (q ? Date.parse(q) : 0));
  const nowMs = frozenAt ? Date.parse(frozenAt) : Date.parse(desk.generatedAt);
  const ahead = (
    <div className="space-y-5 pt-5">
      <h2 className="sr-only">Calls to make</h2>
      {hazardOnly.length > 0 && <List>{hazardOnly.map((c) => <PlayerRow key={c.playerId} card={c} />)}</List>}
      {laterGroups.map(([at, rows]) => (
        <div key={at || "any"}>
          <h3 className="mb-2 px-1 text-note font-bold text-ink">
            <Deadline at={at || null} tz={displayTz(desk)} nowMs={nowMs} fallback="Any time" capitalize withDay />
          </h3>
          <div className="space-y-2">{rows.map(callNode)}</div>
        </div>
      ))}
      {!groups.live.length && !starts.length && (fu ? <FirstUp fu={fu} tappable className="mt-2" /> : <EmptyState icon={<CalendarDays size={28} aria-hidden="true" />} title="Nothing to decide">No score is waiting on a lock-or-hold call.</EmptyState>)}
    </div>
  );
  const week = (
    <div className="pt-3">
      <h2 className="sr-only">Week</h2>
      <WeekPlan plan={weekPlan(desk)} />
      {/* design principle 6: the exclusion list sits one tap away */}
      {desk.excluded.length > 0 && (
        <Disclosure summary={`${desk.excluded.length} not counted`} className="mt-1">
          <p>{desk.excluded.map((e) => `${e.name} (${e.reason === "taxi" ? "taxi" : "IR"})`).join(", ")}.</p>
        </Disclosure>
      )}
    </div>
  );
  // D233: six tabs became three; the old addresses still land on the tab that holds them
  const ids = ["next", "week", "history"];
  const run = await seasonOf(desk, { rosterId, scorecard, mv, names, full: fullAccess });
  const ALIAS = { season: "history", tonight: "next", calls: "next", decide: "next", options: "next", players: "week", nights: "week" };
  const wanted = ALIAS[tab] ?? tab;
  const start = ids.includes(wanted) ? wanted : "next";
  const upcoming = nextDeadline([...calls.values()], nowMs);
  const soonest = [...calls.values()].find((r) => upcoming && r.deadline === upcoming) ?? calls.values().next().value ?? null;
  const tonightLive = !!tv && (tv.toDecide ?? 0) > 0;
  const upNext = (
    <div className="pt-1">
      <NextCall row={soonest} at={upcoming} frozenAt={frozenAt} />
      {tonightLive && (
        <div className="pt-4">
          <TonightSection desk={desk} fullHref={fullHref} frozenAt={frozenAt} inTab calls={inTonight} />
        </div>
      )}
      {ahead}
      {desk.whatIf && (
        <Disclosure summary="Win chance by call" open={tab === "options" || undefined} className="mt-4" bodyClassName="bg-transparent p-0">
          <WinTable desk={desk} />
        </Disclosure>
      )}
    </div>
  );
  const board =
    mv && mv.state !== "none" ? (
      <Scoreboard v={mv} desk={desk} />
    ) : (
      <div className="rounded-card bg-surface p-3.5">
        {mv?.state === "none" && <NoOpponent />}
        <SlotCells tiles={withChoices(slotTiles(desk), desk, "mine")} />
      </div>
    );

  return (
    <ScenarioProvider {...scenarios}>
    <PlayerDeck {...deck}>
      <section aria-label="Lock-in" {...common}>
        <Gaps desk={desk} />
        {board}
        <Tabs
          className="mt-4"
          label="Lock-in views"
          spread
          swipe
          defaultId={start}
          param="tab"
          trackAs="board"
          items={[
            { id: "next", label: "Up next", count: groups.live.length + starts.length || undefined, content: upNext },
            { id: "week", label: "Week", content: week },
            { id: "history", label: "Season", content: <SeasonBook scorecard={scorecard} week={desk.week} run={run} /> },
          ]}
        />
        <MethodNote model={desk.model} record={desk.leanRecord} open={methodOpen} />
      </section>
    </PlayerDeck>
    </ScenarioProvider>
  );
}

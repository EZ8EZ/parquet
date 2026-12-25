import Link from "@/components/ui/Link";
import { basisText, formSummary, opponentsAheadView, playerWeekGrid, rivalsView, signedPts, stripChart } from "@/lib/lockin/view";
import { decideBy } from "@/lib/lockin/time";
import { isCall } from "@/lib/lockin/holdView";
import { Hazards } from "./Decision";
import { Fact } from "./Fact";
import { Listed } from "./CallTop";
import { GamesBack } from "./GamesBack";
import { LockLines } from "./LockLines";
import { OpponentHistory } from "./OpponentHistory";
import { WeekGames } from "./WeekGames";

const Num = ({ children }) => <span className="figure font-semibold text-ink">{children}</span>;

/** Last 15: how often he beat the score on the table; the bars on a tap, his minutes only when they moved. */
function LastGames({ card, open = false }) {
  const strip = stripChart(card);
  const f = formSummary(card);
  if (!strip.ok) return <Fact label="Last games" answer={strip.missing} data-fact="last" />;
  const answer = f?.hit ? (
    <>
      <Num>{f.hit.beat} of {f.hit.of}</Num> beat {f.hit.x.toFixed(1)}
    </>
  ) : f ? (
    <>
      <Num>{f.tiles[1].value}</Num> a game
    </>
  ) : null;
  return (
    <Fact label={`Last ${strip.dots.length}`} answer={answer} open={open} data-fact="last">
      <GamesBack g={strip} name={card.name} />
      {f?.minutes && <p className="mt-2 text-note text-ink" data-minutes-moved>{f.minutes}</p>}
    </Fact>
  );
}

/** Who else could fill the slot if the score is let go. Names and listings; the odds already count them. */
function AlsoAt({ card }) {
  const v = rivalsView(card);
  const others = v?.rows.filter((r) => r.tag === "bench") ?? [];
  if (!v) return null;
  const label = `Also at ${v.slotLabel}`;
  if (!others.length) return <Fact label={label} answer="nobody left to play" data-fact="also"><p className="text-note text-muted">{v.cannot.length ? v.cannot.join("; ") : "No one on the bench can fill this slot this week."}</p></Fact>;
  const canPlay = (r) => !r.elsewhere && !/^(out|suspen|inactive)/i.test(r.status ?? "");
  const free = others.filter(canPlay);
  const last = (n) => n.split(" ").slice(1).join(" ") || n;
  return (
    <Fact label={label} answer={free.length ? free.slice(0, 2).map((r) => last(r.name)).join(", ") + (free.length > 2 ? ` +${free.length - 2}` : "") : "nobody free"} data-fact="also">
      <ul className="space-y-2">
        {[...free, ...others.filter((r) => !canPlay(r))].map((r) => (
          <li key={r.playerId} className="flex flex-wrap items-baseline justify-between gap-x-3 text-note">
            <span className="flex items-center gap-2 font-semibold text-ink">
              {r.name} <Listed status={r.status} />
            </span>
            <span className="text-meta text-secondary">{r.elsewhere ?? r.games.map((g) => g.day).join(", ")}</span>
          </li>
        ))}
      </ul>
      {v.cannot.length > 0 && <p className="mt-2 text-meta text-secondary">{v.cannot.join("; ")}</p>}
    </Fact>
  );
}

function PastGames({ card }) {
  const v = opponentsAheadView(card);
  const teams = [...new Set(v.blocks.map((b) => b.opponent))];
  if (!teams.length) return null;
  return (
    <Fact label={`Past vs ${teams.join(", ")}`} answer="not in the forecast" data-fact="opponents">
      <OpponentHistory v={v} />
    </Fact>
  );
}

function Method({ card, record, methodHref }) {
  return (
    <Fact label="How this is figured" data-fact="method">
      <div className="space-y-2 text-meta text-muted">
        {card.forecast && <p>Forecast {basisText(card.forecast)}.</p>}
        <p>The odds are rough: in a replay, scores given a 30 to 40% chance of being beaten were beaten 28% of the time (n=12,511).</p>
        <p>
          Following the lean: <Num>{signedPts(record.gainPerTeamWeek)}</Num> points per team-week against what managers banked (95% interval {signedPts(record.interval95[0])} to {signedPts(record.interval95[1])}, n={record.n} team-weeks). {record.verdict}
        </p>
        <p>{record.availabilityCaveat}</p>
        <Link href={methodHref} className="inline-flex min-h-11 items-center font-semibold text-accent-text underline underline-offset-2">
          How these numbers are made
        </Link>
      </div>
    </Fact>
  );
}

/**
 * The rest of a player's sheet (D262), loaded when it opens. For a call the decision is already above it
 * (CallTop), so this is the evidence: closed rows that say their answer. For anyone else it is his slot,
 * his week and his last games, with no odds and no action.
 */
export function PlayerPanel({ card, today, record, methodHref, tz, nowMs, tipAt = null }) {
  if (isCall(card)) {
    return (
      <div className="border-b border-border" data-evidence>
        <LastGames card={card} />
        <AlsoAt card={card} />
        <PastGames card={card} />
        <Method card={card} record={record} methodHref={methodHref} />
      </div>
    );
  }
  const db = tipAt ? decideBy(tipAt, tz, { nowMs }) : null;
  const byLine = db ? (db.passed ? ` · decide now (tips ${db.tipText})` : ` · by ${db.byText} (tips ${db.tipText})`) : "";
  const why = card.decision.kind === "lineup" ? `${card.decision.text.replace(/^Then start /, "Start ")}${byLine}` : card.lean.reason;
  return (
    <div className="space-y-3" data-evidence>
      <Hazards card={card} />
      {why && !/^already locked/i.test(why) && <p className={card.decision.kind === "lineup" ? "text-body font-semibold leading-snug text-ink" : "text-note text-muted"} data-player-move>{why}</p>}
      <WeekGames card={card} grid={playerWeekGrid(card, today)} />
      <LockLines card={card} />
      <div className="border-b border-border">
        <LastGames card={card} open />
        <PastGames card={card} />
      </div>
    </div>
  );
}

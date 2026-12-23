import Link from "@/components/ui/Link";
import { Disclosure, Tabs } from "@/components/ui";
import { TrendingDown, TrendingUp, MoveRight } from "lucide-react";
import { basisText, distChart, formSummary, minutesChart, opponentsAheadView, playerWeekGrid, signedPts, stripChart } from "@/lib/lockin/view";
import { winCompare } from "@/lib/lockin/matchupView";
import { cn } from "@/lib/ui";
import { WinPair } from "./CallList";
import { DecisionFigures, Hazards, LeanChip, WhenLine } from "./Decision";
import { LastFifteenStrip } from "./LastFifteenStrip";
import { NextGameChart } from "./NextGameChart";
import { MinutesChart } from "./MinutesChart";
import { OpponentHistory } from "./OpponentHistory";
import { SlotRivals } from "./SlotRivals";
import { WeekGrid } from "./WeekGrid";
import { ModelCall, leanPrefix } from "./WinCall";
import { BEAT_NOTE, roughen } from "@/lib/lockin/matchupView";
import { decideBy } from "@/lib/lockin/time";
import { ProfileBar } from "./ProfileBar";
import { AvailabilityDots } from "./AvailabilityDots";
import { LockLines } from "./LockLines";

function Block({ title, sub, children }) {
  return (
    <section className="pt-5">
      <h3 className="text-body font-semibold text-ink">
        {title}
        {sub && <span className="ml-1.5 text-meta font-normal text-secondary">{sub}</span>}
      </h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}

const Missing = ({ text }) => <p className="text-note text-muted">{text}</p>;

function Record({ record, methodHref }) {
  return (
    <Disclosure summary="The lean's record">
      <ul className="space-y-1.5">
        <li>
          <span className="figure font-semibold text-ink">{signedPts(record.gainPerTeamWeek)}</span> points per team-week against what managers banked (95% interval {signedPts(record.interval95[0])} to {signedPts(record.interval95[1])}, n={record.n} team-weeks). {record.verdict}
        </li>
        <li>{record.availabilityCaveat}</li>
      </ul>
      <Link href={methodHref} className="mt-2 inline-block font-semibold text-accent-text underline underline-offset-2">
        How these numbers are made
      </Link>
    </Disclosure>
  );
}

const TREND = {
  hot: { Icon: TrendingUp, tone: "text-positive", wash: "bg-positive-wash" },
  cold: { Icon: TrendingDown, tone: "text-negative", wash: "bg-negative-wash" },
  steady: { Icon: MoveRight, tone: "text-secondary", wash: "bg-surface-2" },
};

/** The Form tab's read up top (D230): the trend in one line, three figures, then what stands out. */
function FormRead({ f }) {
  const t = TREND[f.trend];
  return (
    <section className="pt-4" data-form-read={f.trend}>
      <p className={cn("flex items-start gap-2 rounded-control px-3 py-2.5 text-note text-ink", t.wash)}>
        <t.Icon size={18} aria-hidden="true" className={cn("mt-px shrink-0", t.tone)} />
        <span>{f.headline}</span>
      </p>
      <dl className="mt-2 grid grid-cols-3 gap-2">
        {f.tiles.map((x) => (
          <div key={x.key} className="rounded-control bg-surface-2 px-3 py-2">
            <dt className="text-micro text-secondary">{x.label}</dt>
            <dd className="figure text-lede font-bold text-ink">{x.value}</dd>
            <dd className="figure text-micro text-muted">{x.sub}</dd>
          </div>
        ))}
      </dl>
      {f.hit && (
        <div className="mt-2" data-form-hit>
          <p className="text-meta text-ink">
            Beat the <span className="figure font-semibold">{f.hit.x.toFixed(1)}</span> on the table in <span className="figure font-semibold">{f.hit.beat} of {f.hit.of}</span>
          </p>
          <span aria-hidden="true" className="mt-1 flex gap-0.5">
            {Array.from({ length: f.hit.of }, (_, i) => (
              <span key={i} className={cn("h-2 flex-1 rounded-full", i < f.hit.beat ? "bg-accent" : "bg-elevated")} />
            ))}
          </span>
        </div>
      )}
      <ul className="mt-2 space-y-1">
        {f.lines.filter((l) => !f.hit || !l.startsWith("Beat the")).map((l) => (
          <li key={l} className="text-note text-muted">{l}</li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Everything about one player, for the sheet, in three short tabs instead of one long
 * scroll: Call (the decision, his next game against the score on the table, boom or
 * bust, chance to play, the lean's record), Form (last 15 games, minutes), Week (his
 * games this week, then his past games against every team he still faces, history only).
 */
export function PlayerPanel({ card, today, record, methodHref, winProb = null, tz, nowMs, tipAt = null }) {
  const db = tipAt ? decideBy(tipAt, tz, { nowMs }) : null;
  const byLine = db ? (db.passed ? ` · decide now (tips ${db.tipText})` : ` · by ${db.byText} (tips ${db.tipText})`) : "";
  const strip = stripChart(card);
  const dist = distChart(card);
  const mins = minutesChart(card);
  const opp = opponentsAheadView(card);
  const fc = card.forecast;
  const win = winCompare(card, winProb);
  const read = formSummary(card);
  const call = (
    <div>
      <div className="space-y-3 pt-3">
        <Hazards card={card} />
        {/* D230: the verdict first, in one panel: the call, the lean with its confidence, and
            the rough win chance either way as bars. The figures and reasons follow it once. */}
        {card.lean.value !== "none" ? (
          <div className="rounded-card bg-surface-2 p-3.5" data-verdict>
            <ModelCall card={card} tz={tz} today={today} nowMs={nowMs} />
            <div className="mt-2">
              <LeanChip lean={card.lean} hideConditional prefix={leanPrefix(card)} />
            </div>
            {win ? <WinPair win={win} className="mt-3" /> : <p className="mt-2 text-note text-muted">{roughen(card.lean.reason)}.</p>}
            {win?.disagree && <p className="mt-2 text-note text-ink">{win.disagree}</p>}
          </div>
        ) : (
          <>
            <ModelCall card={card} tz={tz} today={today} nowMs={nowMs} />
            <p className="text-note text-muted">{card.decision.kind === "lineup" ? `${card.decision.text}${byLine}` : card.lean.reason}</p>
          </>
        )}
        <DecisionFigures card={card} />
        <LockLines card={card} />
        <SlotRivals card={card} headingLevel={3} className="rounded-control bg-surface-2 p-3" />
        <WhenLine card={card} tipAt={tipAt} tz={tz} nowMs={nowMs} />
      </div>
      <Block title="Next game" sub={dist.ok ? `${dist.n} equally likely outcomes` : null}>
        {dist.ok ? <NextGameChart g={dist} /> : <Missing text={dist.missing} />}
      </Block>
      <Block title="Boom or bust">
        <div className="space-y-3">
          <ProfileBar profile={card.profile} x={card.stopping?.x ?? null} />
          <AvailabilityDots card={card} />
        </div>
      </Block>
      <div className="space-y-1 pt-4">
        {fc && <p className="text-meta text-secondary">Forecast {basisText(fc)}.</p>}
        {card.stopping && <p className="text-meta text-secondary">{BEAT_NOTE}</p>}
        {card.lean.value !== "none" && <Record record={record} methodHref={methodHref} />}
      </div>
    </div>
  );
  const form = (
    <div>
      {read && <FormRead f={read} />}
      <Block title={`Last ${strip.ok ? strip.dots.length : 15} games`} sub={strip.ok ? "tap a bar" : null}>
        {strip.ok ? <LastFifteenStrip g={strip} name={card.name} /> : <Missing text={strip.missing} />}
      </Block>
      <Block title="Minutes" sub={mins.ok ? `last ${mins.points.length}` : null}>
        {mins.ok ? <MinutesChart g={mins} /> : <Missing text={mins.missing} />}
      </Block>
    </div>
  );
  // his week and his past games against the teams in it, one tab (the owner's ask)
  const week = (
    <div>
      <Block title="His week">
        {card.weekGames.length ? <WeekGrid grid={playerWeekGrid(card, today)} caption={`${card.name}'s games this week`} single /> : <Missing text="No games found for his team this week." />}
      </Block>
      <div className="pt-5">
        <OpponentHistory v={opp} />
      </div>
    </div>
  );
  return (
    <Tabs
      label={`${card.name}: sections`}
      variant="segmented"
      items={[
        { id: "call", label: "Call", content: call },
        { id: "form", label: "Form", content: form },
        { id: "week", label: "Week", content: week },
      ]}
    />
  );
}

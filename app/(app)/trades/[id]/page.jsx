import Link from "@/components/ui/Link";
import { notFound } from "next/navigation";
import { ArrowUp, ChevronLeft } from "lucide-react";
import { getLeagueHistory } from "@/lib/history";
import { readLensRosterId } from "@/lib/auth/server";
import { loadTradeTracker } from "@/lib/tradetracker/source";
import {
  HOW,
  assetName,
  assetStatus,
  coverageText,
  leadText,
  lineView,
  pts,
  runningTotals,
  sideFigures,
  signedPts,
  tradeDate,
  weekRows,
  weekSpans,
} from "@/lib/tradetracker/view";
import { cn } from "@/lib/ui";
import { pickOddsText } from "@/lib/draft/pickOdds";
import { Card, Chip, Disclosure, List, ListRow, PageHeader, SectionHeader } from "@/components/ui";
import { BankedFigure, MethodNote, PriceNote } from "@/components/trades/TradeTracker";
import { TradeStory } from "@/components/trades/TradeStory";
import { Onward } from "@/components/Onward";
import { onwardFrom } from "@/lib/nav";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trade - Parquet" };

/*
 * ONE TRADE (D183, D282): who was ahead on the day and at each season's prices since, then, for this
 * season's trades, the points each side has banked with what it got, week by week. lib/tradetracker computes; this composes.
 */

function SideTile({ row, side, mine }) {
  const f = sideFigures(row, side);
  return (
    <div className={cn("min-w-0 rounded-control p-3", mine ? "bg-accent-wash" : "bg-surface-2")}>
      <span className="block text-meta font-medium text-secondary">{side.name}</span>
      <span className={cn("mt-1 flex items-center gap-1 figure text-score font-bold", f.ahead ? "text-positive" : "text-ink")}>
        {f.ahead && <ArrowUp aria-hidden="true" className="size-5" />}
        <BankedFigure text={f.banked} />
        {f.ahead && <span className="sr-only">, ahead</span>}
      </span>
      <span className="block text-meta text-secondary">banked</span>
    </div>
  );
}

function assetBanked(a) {
  if (!a.banked) return { value: "—", sub: null };
  const unknown = a.banked.unknown;
  return { value: signedPts(a.banked.total), sub: unknown ? `${unknown} week${unknown === 1 ? "" : "s"} unknown` : "banked" };
}

export default async function TradePage({ params }) {
  const [{ id }, h, lens] = await Promise.all([params, getLeagueHistory(), readLensRosterId().catch(() => null)]);
  const data = await loadTradeTracker(h);
  const row = data.rows.find((r) => r.id === decodeURIComponent(id));
  if (!row) notFound();
  const meRosterId = lens != null ? Number(lens) : null;
  // a league-wide base rate says nothing about this pick, so only odds of its own are shown
  const oddsOf = (pick) => {
    const text = data.sample ? null : pickOddsText(pick, { season: row.season, week: row.leg });
    return text?.includes("base rate") ? null : text;
  };
  const v = lineView(row, { prices: data.prices, playerName: data.playerName, me: meRosterId, oddsOf });
  const lead = leadText(row);
  const title = row.sides.map((s) => s.name).join(" vs ");
  const weeks = weekRows(row);
  const running = runningTotals(row);
  const finalTotals = running[running.length - 1]?.totals ?? null;
  const cols = row.sides.length;

  return (
    <div>
      <PageHeader
        leading={
          <Link href="/trades" aria-label="Back to the trade tracker" className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-secondary transition-colors hover:text-accent-text">
            <ChevronLeft aria-hidden="true" className="size-5" />
          </Link>
        }
        kicker={`Trade · ${tradeDate(row.at, true) ?? "date unknown"} · week ${row.leg}`}
        title={title}
      />
      {data.sample && (
        <p className="-mt-1 mb-3">
          <Chip size="sm">Sample league, invented teams and players</Chip>
        </p>
      )}

      <Card as="section" className="mb-4" aria-label="Who is ahead" data-testid="trade-hero">
        <TradeStory v={v} />
        {row.commissioner && <p className="mt-4 text-meta text-secondary">The commissioner made this trade by hand, so Sleeper kept no record of any picks in it.</p>}
        {row.recordedByOwners && <p className="mt-4 text-meta text-secondary">Made by hand, because Sleeper could not run a three-team trade yet. The owners confirmed the picks.</p>}
      </Card>

      {row.counted && (
        <section className="mb-4" aria-labelledby="banked">
          <SectionHeader id="banked" title="Points banked since" />
          <p className="text-body font-semibold text-ink" data-testid="banked-lead">{lead ?? "Nothing counted yet"}</p>
          <p className="mt-0.5 text-meta text-secondary">
            {coverageText(row, data.season)}
            {row.coverage.covered > 0 && row.coverage.covered < row.coverage.total ? `: ${weekSpans(row.coverage.weeks)}` : ""}
          </p>
          <div className={cn("mt-3 grid gap-2", cols === 2 ? "grid-cols-2" : "grid-cols-1")}>
            {row.sides.map((s) => (
              <SideTile key={s.rosterId} row={row} side={s} mine={meRosterId === s.rosterId} />
            ))}
          </div>
        </section>
      )}

      {row.counted && row.sides.map((s) => (
        <section key={s.rosterId} className="mb-4" aria-labelledby={`side-${s.rosterId}`}>
          <SectionHeader id={`side-${s.rosterId}`} title={`${s.name} received`} />
          {s.assets.length ? (
            <List aria-label={`What ${s.name} received`}>
              {s.assets.map((a, i) => {
                const b = assetBanked(a);
                return (
                  <li key={`${a.kind}-${a.playerId ?? a.label}-${i}`}>
                    <ListRow
                      title={assetName(a)}
                      badge={a.kind === "pick" ? <Chip size="sm">Pick</Chip> : null}
                      meta={assetStatus(a)}
                      value={b.value}
                      valueSub={b.sub}
                    />
                  </li>
                );
              })}
            </List>
          ) : (
            <p className="text-meta text-secondary">Nothing on record.</p>
          )}
          {row.counted && s.assets.some((a) => a.banked?.weeks.length) && (
            <Disclosure className="mt-1" summary="Each player's weeks">
              <ul className="space-y-2">
                {s.assets
                  .filter((a) => a.banked?.weeks.length)
                  .map((a, i) => (
                    <li key={`${a.playerId}-${i}`}>
                      <span className="block font-semibold text-ink">{a.kind === "pick" ? `${a.name ?? "Unknown player"} (${a.label})` : assetName(a)}</span>
                      <span className="block figure">
                        {a.banked.weeks.map((x) => `W${x.week} ${x.banked == null ? "unknown" : `${pts(x.banked)} (${HOW[x.how] ?? x.how})`}`).join(" · ")}
                      </span>
                    </li>
                  ))}
              </ul>
            </Disclosure>
          )}
        </section>
      ))}

      {row.counted && weeks.length > 0 && (
        <section className="mb-4" aria-labelledby="week-table">
          <SectionHeader id="week-table" title="Week by week" />
          <div className="overflow-x-auto rounded-card bg-surface">
            <table className="w-full text-note" data-testid="week-table">
              <caption className="sr-only">Points banked each week since the trade, by side. A question mark is unknown.</caption>
              <thead>
                <tr className="text-left text-meta text-secondary">
                  <th scope="col" className="px-3 py-2 font-medium">
                    Week
                  </th>
                  {row.sides.map((s) => (
                    <th key={s.rosterId} scope="col" className="px-3 py-2 text-right font-medium">
                      {s.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {weeks.map((w) => (
                  <tr key={w.week} className={w.covered ? "" : "text-secondary"}>
                    <th scope="row" className="px-3 py-2 text-left font-medium">
                      {w.week}
                      {!w.covered && <span className="block text-micro font-normal">not counted</span>}
                    </th>
                    {w.cells.map((c) => (
                      <td key={c.rosterId} className="px-3 py-2 text-right figure">
                        {c.unknown ? (
                          <>
                            <span aria-hidden="true">?</span>
                            <span className="sr-only">unknown</span>
                          </>
                        ) : (
                          c.text
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
                {finalTotals && (
                  <tr className="font-semibold text-ink">
                    <th scope="row" className="px-3 py-2 text-left">
                      Counted
                    </th>
                    {row.sides.map((s) => (
                      <td key={s.rosterId} className="px-3 py-2 text-right figure">
                        {pts(finalTotals.get(s.rosterId))}
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {running.length > 1 && (
            <p className="mt-1.5 text-meta text-secondary" data-testid="running-line">
              Running total over counted weeks:{" "}
              {running.map((r) => `W${r.week} ${row.sides.map((s) => pts(r.totals.get(s.rosterId))).join(" vs ")}`).join(" · ")}
            </p>
          )}
        </section>
      )}

      <Disclosure summary="How trades are priced">
        <PriceNote />
      </Disclosure>
      {row.counted && (
        <Disclosure summary="How banked is counted">
          <MethodNote data={data} row={row} />
        </Disclosure>
      )}
      <Onward steps={[{ href: "/trades", label: "Trade tracker", why: "Every trade in the league" }, ...onwardFrom("/trades")]} />
    </div>
  );
}

import { ArrowLeftRight, User } from "lucide-react";
import { getLeagueHistory } from "@/lib/history";
import { readLensRosterId } from "@/lib/auth/server";
import { loadTradeTracker } from "@/lib/tradetracker/source";
import { filterRows, seasonLabel, seasonsOf } from "@/lib/tradetracker/view";
import { Chip, Disclosure, EmptyState, PageHeader } from "@/components/ui";
import { MethodNote, Pills, TradeCard } from "@/components/trades/TradeTracker";
import { Onward } from "@/components/Onward";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trade tracker - Parquet" };

/*
 * TRADE TRACKER (D183). Every trade in the league, newest first: what each side received, the points
 * those players have banked for it since the trade, who is ahead on banked, and value now beside it.
 * Public in sharing mode, so it links only to public pages. lib/tradetracker computes; this composes.
 */

const one = (v) => (Array.isArray(v) ? v[0] : v) ?? null;

export default async function TradesPage({ searchParams }) {
  const [sp, h, lens] = await Promise.all([searchParams, getLeagueHistory(), readLensRosterId().catch(() => null)]);
  const data = await loadTradeTracker(h);
  const seasons = seasonsOf(data.rows);
  const asked = one(sp?.season);
  const season = seasons.includes(String(asked)) ? String(asked) : (seasons.includes(data.season) ? data.season : seasons[0]) ?? data.season;
  const meRosterId = lens != null && h.rostersById.has(Number(lens)) ? Number(lens) : null;
  const mine = one(sp?.mine) === "1" && meRosterId != null;
  const rows = filterRows(data.rows, { season, mine: mine ? meRosterId : null });
  const href = (s, m) => `/trades?season=${s}${m ? "&mine=1" : ""}`;
  const last = data.finished[data.finished.length - 1];

  return (
    <div>
      <PageHeader
        kicker="Every trade in the league"
        title="Trade tracker"
        subtitle="Points banked since each trade, with value now beside them."
        below={
          <div className="mt-3 space-y-2">
            <Pills label="Seasons" items={seasons.map((s) => ({ href: href(s, mine), label: seasonLabel(s), on: s === season }))} />
            {meRosterId != null && (
              <Pills
                label="Whose trades"
                items={[
                  { href: href(season, false), label: "All", icon: <ArrowLeftRight aria-hidden="true" className="size-3.5" />, on: !mine },
                  { href: href(season, true), label: "Mine", icon: <User aria-hidden="true" className="size-3.5" />, on: mine },
                ]}
              />
            )}
          </div>
        }
      />
      {data.sample && (
        <p className="-mt-1 mb-3">
          <Chip size="sm">Sample league, invented teams and players</Chip>
        </p>
      )}
      <p className="mb-2 text-meta text-secondary" data-testid="trades-summary">
        {rows.length} trade{rows.length === 1 ? "" : "s"} in {seasonLabel(season)}
        {season === data.season && last ? ` · banked counted through week ${last}` : ""}
        {season === data.season && data.status !== "ok" ? " · the season's weeks could not be read just now" : ""}
      </p>
      {rows.length ? (
        <ul className="space-y-2" aria-label={`Trades in ${seasonLabel(season)}`} data-testid="trade-list">
          {rows.map((r) => (
            <TradeCard key={r.id} row={r} season={data.season} meRosterId={meRosterId} />
          ))}
        </ul>
      ) : (
        <EmptyState as="h2" icon={<ArrowLeftRight size={28} />} title={mine ? "No trades of yours this season" : "No trades this season"}>
          {mine ? "Your team made no trade in this season." : "Nobody has made a trade in this season yet."}
        </EmptyState>
      )}
      <Disclosure className="mt-3" summary="How banked is counted">
        <MethodNote data={data} />
      </Disclosure>
      <Onward from="/trades" />
    </div>
  );
}

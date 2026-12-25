import { ArrowLeftRight } from "lucide-react";
import { getLeagueHistory } from "@/lib/history";
import { readLensRosterId } from "@/lib/auth/server";
import { loadTradeTracker } from "@/lib/tradetracker/source";
import { lineView, seasonsOf } from "@/lib/tradetracker/view";
import { Chip, Disclosure, EmptyState, PageHeader } from "@/components/ui";
import { PriceNote } from "@/components/trades/TradeTracker";
import { TradeBoard } from "@/components/trades/TradeBoard";
import { Onward } from "@/components/Onward";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trade tracker - Parquet" };

/*
 * TRADE TRACKER (D183, D282). Every trade in the league: who is ahead now, who was on the day, and how far it
 * swung, in whichever order is asked for. Behind the password. lib/tradetracker computes; the list sorts on
 * the phone.
 */

export default async function TradesPage() {
  const [h, lens] = await Promise.all([getLeagueHistory(), readLensRosterId().catch(() => null)]);
  const data = await loadTradeTracker(h);
  const seasons = seasonsOf(data.rows);
  const me = lens != null && h.rostersById.has(Number(lens)) ? Number(lens) : null;
  const trades = data.rows.map((r) => lineView(r, { prices: data.prices, playerName: data.playerName, me, full: false }));

  return (
    <div>
      <PageHeader title="Trade tracker" />
      {data.sample && (
        <p className="-mt-1 mb-3">
          <Chip size="sm">Sample league, invented teams and players</Chip>
        </p>
      )}
      {trades.length ? (
        <TradeBoard trades={trades} seasons={seasons} me={me} />
      ) : (
        <EmptyState as="h2" icon={<ArrowLeftRight size={28} />} title="No trades yet">
          Nobody has made a trade in this league yet.
        </EmptyState>
      )}
      <Disclosure className="mt-3" summary="How trades are priced">
        <PriceNote />
      </Disclosure>
      <Onward from="/trades" />
    </div>
  );
}

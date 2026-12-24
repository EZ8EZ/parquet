import { Suspense } from "react";
import { getLeagueHistory } from "@/lib/history";
import { leagueValueRanking } from "@/lib/roster";
import { loadShape } from "@/lib/trade/loadShape";
import { tradePools } from "@/lib/trade/pools";
import { ButtonLink, PageHeader } from "@/components/ui";
import { Finder } from "@/components/trade/Finder";
import { Onward } from "@/components/Onward";

/** Find a deal (D272): the search runs on the phone, so this only hands over the league and the daily file. */
export const dynamic = "force-dynamic";
export default async function TradeFinderPage() {
  const h = await getLeagueHistory();
  const { players, partners } = tradePools(h, leagueValueRanking(h));
  const shape = await loadShape(h);
  const none = !shape ? "No fresh projection today, so there is nothing to search with." : shape.weeksLeft === 0 ? "This season is done, and the finder only looks at this season." : null;
  return (
    <div>
      <PageHeader kicker="Trade" title="Find a deal" />
      {none ? (
        <div className="rounded-card bg-surface p-4">
          <p className="text-body text-ink">{none}</p>
          <ButtonLink href="/trade" variant="secondary" className="mt-3">Build a deal</ButtonLink>
        </div>
      ) : (
        <Suspense fallback={null}>
          <Finder me={h.me.rosterId} teams={partners} players={players} shape={shape} />
        </Suspense>
      )}
      <Onward from="/trade/finder" />
    </div>
  );
}

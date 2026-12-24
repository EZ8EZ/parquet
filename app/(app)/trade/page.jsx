import { Suspense } from "react";
import { getLeagueHistory } from "@/lib/history";
import { leagueValueRanking } from "@/lib/roster";
import { leagueTimelines } from "@/lib/metrics/duration";
import { consensusForIds, loadConsensus } from "@/lib/rankings/consensus";
import { Disclosure, List, ListRow, PageHeader, SectionHeader } from "@/components/ui";
import { PostureTag } from "@/components/PostureTag";
import { TeamAvatar } from "@/components/TeamAvatar";
import { Onward } from "@/components/Onward";
import { TradeDesk } from "@/components/trade/TradeDesk";
import { TabIndex } from "@/components/TabIndex";
import { LaterPicks } from "@/components/trade/LaterPicks";
import { laterPickTakers } from "@/lib/trade/leaguePrice";
import { loadShape } from "@/lib/trade/loadShape";
import { tradePools } from "@/lib/trade/pools";
import { readOffers } from "@/lib/trade/offers";
import { tradesLastYear } from "@/lib/trade/desk";
export const dynamic = "force-dynamic";
export default async function TradePage() {
  const h = await getLeagueHistory();
  const rosterId = h.me.rosterId;
  const ranking = leagueValueRanking(h);
  const { players, picks, partners } = tradePools(h, ranking);
  // D241: the public consensus for every player in either pool. NOT awaited: the desk
  // renders at once and the pooled share streams in when the public rankings
  // arrive (a day-cached read; at worst an 8-second timeout per source). The promise
  // never rejects - a failure resolves to null and the line is left out.
  const consensus = loadConsensus(h)
    .then((c) => consensusForIds(c, players.map((p) => p.id)))
    .catch(() => null);
  // D252: your round 2+ picks at this league's price, and who has collected the most of them.
  const laterPicks = picks.filter((p) => p.ownerRosterId === rosterId && p.round >= 2).sort((a, b) => b.value - a.value);
  const partnerById = new Map(partners.map((p) => [p.rosterId, p]));
  const takers = laterPickTakers(h, { except: rosterId })
    .filter((t) => partnerById.has(t.rosterId))
    .slice(0, 3)
    .map((t) => ({ ...partnerById.get(t.rosterId), trades: t.trades }));
  // The most motivated partners on the board: lowest timeline coherence. A
  // straddling roster has to pick a direction eventually, and either direction
  // means a trade.
  const motivated = leagueTimelines(h)
    .filter((t) => t.rosterId !== rosterId)
    .slice(-3)
    .reverse();
  // D274: not awaited, like the consensus; null when they cannot be read, never a rejection
  const offers = readOffers({ leagueId: String(h.currentLeague.leagueId), rosterId });
  const shape = await loadShape(h);
  return (
    <div>
      <PageHeader kicker="Trade" title="Build a deal" />
      <Suspense fallback={null}>
        <TradeDesk
          me={rosterId}
          teams={partners}
          players={players}
          picks={picks}
          shape={shape}
          season={h.currentLeague.season}
          leagueId={h.currentLeague.leagueId}
          consensus={consensus}
          trades={tradesLastYear(h.transactions)}
          offers={offers}
        />
      </Suspense>
      <List aria-label="Start from" className="mt-6">
        <li>
          <ListRow href="/trade/finder" title="Find a deal" meta="Swaps that lift your lineup this season" />
        </li>
        <li>
          <ListRow href="/values" title="Look up a value" meta="Any player or pick" />
        </li>
        <li>
          <ListRow href="/lab/leverage" title="Where you can deal from" meta="Your value by position against the league" />
        </li>
      </List>

      <LaterPicks picks={laterPicks} takers={takers} />

      {/* Below the builder: who to actually call. Lowest-TCI rosters are the
            league's most motivated partners - their assets disagree about when they
            win, and fixing that requires a trade in SOME direction. */}
      {motivated.length > 0 && (
        <section aria-labelledby="motivated-title">
          <SectionHeader id="motivated-title" title="Most motivated partners" href="/league" cta="All timelines" />
          <List aria-label="Most motivated partners">
            {motivated.map((t) => {
              const ownerId = h.rostersById.get(t.rosterId)?.ownerId;
              const user = ownerId ? h.usersById.get(ownerId) : undefined;
              return (
                <li key={t.rosterId}>
                  {/* Names and the four facts wrap, never clip (D72, D111). */}
                  <ListRow
                    href={`/managers/${t.rosterId}`}
                    avatar={
                      <TeamAvatar
                        name={t.teamName ?? t.ownerName}
                        avatarId={user?.avatar}
                        teamLogoUrl={user?.teamLogoUrl}
                        size="sm"
                      />
                    }
                    title={t.teamName ?? t.ownerName}
                    badge={<PostureTag posture={t.posture} />}
                    meta={`TCI ${t.tci} · value ~${t.rosterDuration.toFixed(1)}s out · ${Math.round(t.nowShare * 100)}% now / ${Math.round(t.laterShare * 100)}% later`}
                  />
                </li>
              );
            })}
          </List>
          <Disclosure className="mt-1" summary="Why these three">
            The lowest-coherence rosters in the league. Their assets disagree about when
            they win, and either fix - consolidating young or cashing out old - runs
            through a trade. Read the dossier before you call.
          </Disclosure>
        </section>
      )}

      <TabIndex tab="trade" title="More in Trade" exclude={["/trade/finder", "/values"]} />
      <Onward from="/trade" />
    </div>
  );
}

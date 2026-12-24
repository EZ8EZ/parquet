"use client";
import { Suspense, use } from "react";
import { consensusLine, sidesOnConsensus } from "@/lib/rankings/consensusView";
import { priceSplit } from "@/lib/trade/desk";
import { fmtValue } from "@/lib/ui";
import { shareAtLeaguePrice } from "@/lib/trade/leaguePrice";

/** Your share of the package on one price list: a bar from the middle, and the percent. */
function Share({ label, pct, note }) {
  return (
    <li className="py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-body text-ink">{label}</span>
        <span className="figure shrink-0 text-lede font-bold text-ink">{pct}%</span>
      </div>
      <div className="relative mt-1.5 h-1.5 overflow-hidden rounded-full bg-them" aria-hidden="true">
        <span className="absolute inset-y-0 left-0 border-r-2 border-surface bg-accent" style={{ width: `${pct}%` }} />
      </div>
      {note && <p className="mt-1 text-meta text-secondary">{note}</p>}
    </li>
  );
}

function Consensus({ promise, deal }) {
  const data = use(promise);
  const line = data && consensusLine(sidesOnConsensus(deal.give, deal.get, data.players, { givePicks: deal.givePicks.length, getPicks: deal.getPicks.length }));
  return line ? <Share label="Public rankings, pooled" pct={line.pct} note={line.leftOut} /> : null;
}

/**
 * WOULD THEY SAY YES (D269). Facts, never a chance of acceptance: only accepted offers are ever public, so
 * nobody can measure one. Your share of the value on each price list, and how that compares with this
 * league's own trades.
 */
export function PriceCard({ deal, title, consensus, partnerName, partnerTrades }) {
  const total = (players, picks) => [...players, ...picks].reduce((s, a) => s + a.value, 0);
  const give = total(deal.give, deal.givePicks), get = total(deal.get, deal.getPicks);
  const split = priceSplit(give, get);
  const later = (picks) => picks.map((p) => ({ kind: "pick", pick: p, value: p.value }));
  const atLeague = shareAtLeaguePrice({ assets: later(deal.givePicks), total: give }, { assets: later(deal.getPicks), total: get });
  if (!split) return null;
  return (
    <section aria-label="Price" className="rounded-card bg-surface p-4">
      <h2 className="text-lede font-semibold text-ink">{title}</h2>
      <ul className="mt-1 divide-y divide-border">
        <Share label="Our prices" pct={split.mine} note={`${fmtValue(split.get)} for ${fmtValue(split.send)}`} />
        {consensus && (
          <Suspense fallback={<li aria-hidden="true" className="skeleton my-2.5 h-10 rounded-control" />}>
            <Consensus promise={consensus} deal={deal} />
          </Suspense>
        )}
        {atLeague && <Share label="What this league pays for later picks" pct={atLeague.mid} />}
      </ul>
      <ul className="mt-2 space-y-1.5 border-t border-border pt-3 text-note text-muted">
        <li>
          <span className="figure font-semibold text-ink">{split.asLopsided} of {split.of}</span> past trades here were at least this one-sided
        </li>
        {partnerName && (
          <li>
            {partnerName} made <span className="figure font-semibold text-ink">{partnerTrades}</span> {partnerTrades === 1 ? "trade" : "trades"} in the last year
          </li>
        )}
      </ul>
    </section>
  );
}

"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { Button, Disclosure } from "@/components/ui";

const SETTLE_MS = 3000;
const body = (players, picks) => ({ playerIds: players.map((p) => p.id), picks: picks.map(({ round, season, originalRosterId }) => ({ round, season, originalRosterId })) });

function Block({ title, children }) {
  return (
    <div>
      <h3 className="text-note font-semibold text-ink">{title}</h3>
      <div className="mt-0.5 text-body text-muted">{children}</div>
    </div>
  );
}

/**
 * What each side is betting on, in words (lib/trade/index.js). Asked for once a deal someone `built` here
 * has stood still for three seconds, which also files it under "Trades people tried" on the usage page
 * (D242). A deal only opened from a link is asked for on tap, so looking is never logged as trying.
 */
export function Bets({ deal, built }) {
  const request = JSON.stringify({ give: body(deal.give, deal.givePicks), get: body(deal.get, deal.getPicks) });
  const [answer, setAnswer] = useState(null);
  const [asked, setAsked] = useState(false);
  const wanted = built || asked;
  useEffect(() => {
    if (!wanted) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/trade", { method: "POST", headers: { "content-type": "application/json" }, body: request, signal: stop.signal });
        if (res.ok) setAnswer({ request, r: await res.json() });
      } catch {
        // an extra: without it the deal above still stands
      }
    }, built ? SETTLE_MS : 0);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [request, wanted, built]);
  if (!wanted) return <Button variant="ghost" size="sm" onClick={() => setAsked(true)}>What each side is betting on</Button>;
  if (answer?.request !== request) return null;
  const { r } = answer;
  const at = r.leverageShift?.positions;
  return (
    <Disclosure open={asked} summary="What each side is betting on" bodyClassName="space-y-3 text-body">
      <Block title="You">{r.yourBet}</Block>
      <Block title="Them">{r.theirBet}</Block>
      <Block title="What has to be true">{r.keyAssumption}</Block>
      <Block title="Your history">{r.historyCheck}</Block>
      {r.consolidationNote && <Block title="Consolidation">{r.consolidationNote}</Block>}
      {r.fragility && <Block title={r.fragility.direction === "relieves" ? "What it takes off one man" : "What it puts on one man"}>{r.fragility.text}</Block>}
      {at && (
        <Block title="Positional leverage">
          Your <Link href="/lab/leverage" className="text-accent-text underline">Positional Leverage</Link> goes from {r.leverageShift.before} to {r.leverageShift.after}, at{" "}
          {at.length > 1 ? `${at.slice(0, -1).join(", ")} and ${at.at(-1)}` : at[0]}.
        </Block>
      )}
      {r.agencyNotes.length > 0 && (
        <Block title="Whose season decides the picks">
          <ul className="space-y-1.5">
            {r.agencyNotes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </Block>
      )}
    </Disclosure>
  );
}

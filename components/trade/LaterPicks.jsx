import { Disclosure, List, ListRow, SectionHeader } from "@/components/ui";
import { TeamAvatar } from "@/components/TeamAvatar";
import { fmtValue } from "@/lib/ui";
import { LATER_PICK_PREMIUM, leaguePriceOf } from "@/lib/trade/leaguePrice";

/**
 * D252: your seconds and thirds at the market price and at what this league has paid, then the
 * managers who have collected the most of them. Facts about past trades, never a verdict (D6).
 */
export function LaterPicks({ picks, takers }) {
  if (!picks.length) return null;
  const { low, mid, high } = LATER_PICK_PREMIUM;
  return (
    <section aria-labelledby="later-picks-title">
      <SectionHeader id="later-picks-title" title="Your later picks go further here" />
      <p className="mb-2 text-note text-muted">
        This league has paid about {mid}x the market price for seconds and thirds.
      </p>
      <List aria-label="Your later picks">
        {picks.map((p) => {
          const at = leaguePriceOf(p.value);
          return (
            <li key={p.id}>
              <ListRow
                title={p.label}
                meta={`Market ${fmtValue(p.value)} · range here ${fmtValue(at.low)} to ${fmtValue(at.high)}`}
                value={`~${fmtValue(at.mid)}`}
              />
            </li>
          );
        })}
      </List>
      {takers.length > 0 && (
        <>
          <h3 className="mb-2 mt-4 text-note font-semibold text-ink">Who collects them</h3>
          <List aria-label="Who collects later picks">
            {takers.map((t) => (
              <li key={t.rosterId}>
                <ListRow
                  href={`/managers/${t.rosterId}`}
                  avatar={<TeamAvatar name={t.name} avatarId={t.avatarId} teamLogoUrl={t.teamLogoUrl} size="sm" />}
                  title={t.name}
                  meta={`Came out with more later picks in ${t.trades} ${t.trades === 1 ? "trade" : "trades"}`}
                />
              </li>
            ))}
          </List>
        </>
      )}
      <Disclosure className="mt-1" summary="How sure is this">
        Measured on 95 of this league&apos;s trades since 2022. The premium holds with any one
        manager left out, but its size is loose: {low}x to {high}x. Firsts did not clear the same
        test, so they stay at the market price. These picks are small: even at {mid}x they
        round out a deal rather than carry one.
      </Disclosure>
    </section>
  );
}

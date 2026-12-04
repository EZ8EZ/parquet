/**
 * NUMBERS (D166, beta): the app's own lock-in measures for the data-minded, each tool tied to a
 * decision. Lock Value (who banks the most in a slot), Weeks Ahead (every team's projected banked
 * points by week) and Buy / Sell (dynasty value against weekly banking). Public, like the lock page
 * and EZ Bets; the data is rebuilt every morning (.github/workflows/numbers.yml, lib/numbers/load.js), so the page
 * computes nothing heavy itself.
 */
import { Chip, PageHeader, Tabs } from "@/components/ui";
import { Onward } from "@/components/Onward";
import { BuySellTool, LockValueTool, WeeksAheadTool } from "@/components/numbers/NumbersTools";
import { loadNumbers } from "@/lib/numbers/load";
import { POSITIONS, SORTS, asOfLabel, buySell, lockValueRows, weeksAhead } from "@/lib/numbers/view";
import { readLensRosterId } from "@/lib/auth/server";

export const metadata = { title: "Numbers" };

const TABS = ["value", "weeks", "trade"];
const one = (v) => (Array.isArray(v) ? v[0] : v) ?? null;

export default async function NumbersPage({ searchParams }) {
  const sp = await searchParams;
  const [d, lens] = await Promise.all([loadNumbers(), readLensRosterId().catch(() => null)]);
  const me = d.teams.some((t) => t.rosterId === Number(lens)) ? Number(lens) : null;
  const tab = TABS.includes(one(sp.tab)) ? one(sp.tab) : "value";
  const query = {
    sort: SORTS[one(sp.sort)] ? one(sp.sort) : "week",
    pos: POSITIONS.includes(one(sp.pos)) ? one(sp.pos) : null,
    mine: me != null && one(sp.mine) === "1" ? "1" : null,
    all: one(sp.all) === "1" ? "1" : null,
  };
  const value = lockValueRows(d, { sort: query.sort, pos: query.pos, rosterId: query.mine ? me : null, limit: query.mine ? 30 : query.all ? 100 : 25 });
  const asOf = asOfLabel(d);
  return (
    <div>
      <PageHeader
        kicker={d.league}
        title="Numbers"
        aside={<Chip tone="accent" size="sm">Beta</Chip>}
        subtitle={`Our own lock-in measures, each tied to a decision. Built ${asOf}, refreshed every morning.`}
      />
      <Tabs
        label="Numbers tools"
        variant="segmented"
        defaultId={tab}
        items={[
          { id: "value", label: "Lock Value", content: <LockValueTool v={value} query={query} me={me} /> },
          { id: "weeks", label: "Weeks Ahead", content: <WeeksAheadTool v={weeksAhead(d, me)} /> },
          { id: "trade", label: "Buy / Sell", content: <BuySellTool v={buySell(d, me)} me={me} /> },
        ]}
      />
      <p className="mt-5 text-meta text-secondary">Beta: tell us what you would change, add or drop. Rostered players only; free agents are not in the data yet.</p>
      <Onward from="/numbers" />
    </div>
  );
}

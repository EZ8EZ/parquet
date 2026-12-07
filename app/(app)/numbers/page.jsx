/**
 * NUMBERS (D166, D167; public, no longer labelled beta since D188): the app's own lock-in measures for the data-minded, each tool tied to
 * a decision. Lock Value (who banks the most in a slot, in tiers) and Weeks Ahead (every team's
 * projected banked points by week). Buy / Sell was dropped in D167. Public, like the lock page
 * and EZ Bets; the data is rebuilt every morning (.github/workflows/numbers.yml, lib/numbers/load.js), so the page
 * computes nothing heavy itself.
 */
import { Disclosure, PageHeader, Tabs } from "@/components/ui";
import { Onward } from "@/components/Onward";
import { LockValueTool, WeeksAheadTool } from "@/components/numbers/NumbersTools";
import { loadNumbers } from "@/lib/numbers/load";
import { POSITIONS, SORTS, asOfLabel, lockValueRows, weeksAhead } from "@/lib/numbers/view";
import { readLensRosterId } from "@/lib/auth/server";

export const metadata = { title: "Numbers" };

const TABS = ["value", "weeks"];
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
        subtitle={`Built ${asOf}`}
      />
      <Tabs
        label="Numbers tools"
        variant="segmented"
        defaultId={tab}
        items={[
          { id: "value", label: "Lock Value", content: <LockValueTool v={value} query={query} me={me} /> },
          { id: "weeks", label: "Weeks Ahead", content: <WeeksAheadTool v={weeksAhead(d, me)} /> },
        ]}
      />
      {/* design principle 6: what the page is and what it leaves out sit one tap away */}
      <Disclosure summary="About Numbers" className="mt-4">
        <p>Our own lock-in measures, each tied to a decision, rebuilt every morning. Rostered players only; free agents are not in the data yet. Tell us what you would change, add or drop.</p>
      </Disclosure>
      <Onward from="/numbers" />
    </div>
  );
}

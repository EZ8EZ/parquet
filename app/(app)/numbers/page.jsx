/**
 * NUMBERS (D166, D167; public since D188, labelled Beta again with a short intro in D197): the app's own lock-in measures for the data-minded, each tool tied to
 * a decision. Lock Value (who banks the most in a slot, in tiers) and Weeks Ahead (every team's
 * projected banked points by week). Buy / Sell was dropped in D167. Public, like the lock page
 * and EZ Bets; the data is rebuilt every morning (.github/workflows/numbers.yml, lib/numbers/load.js), so the page
 * computes nothing heavy itself.
 */
import { FlaskConical } from "lucide-react";
import { Chip, Disclosure, PageHeader, Tabs } from "@/components/ui";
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
        action={
          <Chip tone="info" icon={FlaskConical}>
            Beta
          </Chip>
        }
      />
      {/* D197: a new product, so it says what it is above the tools (the owner, 7 Dec 2026) */}
      <section aria-label="What Numbers is" data-numbers-intro className="mb-4 rounded-card border border-info-edge bg-info-wash px-4 py-3 text-note text-ink">
        <p className="font-semibold">New and still in beta: the lock engine&apos;s own numbers, for planning ahead.</p>
        <ul className="mt-1.5 space-y-1 text-secondary">
          <li>
            <span className="font-semibold text-ink">Lock Value</span>: who banks the most in a lock-in slot, this week or over a standard 3-game week, in tiers of players worth about the same. Use it for pickups, trades and who gets your open slots.
          </li>
          <li>
            <span className="font-semibold text-ink">Weeks Ahead</span>: every team&apos;s projected banked points for each week left, from its players&apos; game counts. Use it to see heavy and light weeks coming, yours and your opponents&apos;.
          </li>
        </ul>
        <p className="mt-1.5 text-micro text-muted">Rebuilt every morning. Rostered players only for now. Expect changes while we tune it.</p>
      </section>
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

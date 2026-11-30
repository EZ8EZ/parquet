import { Disclosure } from "@/components/ui";
import { cn } from "@/lib/ui";

const f0 = (x) => (x == null ? "–" : Math.round(x).toLocaleString("en-US"));
const pct = (x) => (x == null ? "–" : `${Math.round(x * 100)}%`);

function Table({ data, nameOf, meOwnerId, caption }) {
  return (
    <table className="w-full text-note">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="text-micro text-muted">
          <th scope="col" className="pb-1 text-left font-medium">Team</th>
          <th scope="col" className="pb-1 pl-2 text-right font-medium">Banked</th>
          <th scope="col" className="pb-1 pl-2 text-right font-medium">Sleeper max</th>
          <th scope="col" className="pb-1 pl-2 text-right font-medium">True max</th>
          <th scope="col" className="pb-1 pl-2 text-right font-medium">Kept</th>
        </tr>
      </thead>
      <tbody>
        {data.rows.map((r) => (
          <tr key={r.rosterId} className={cn("border-t border-border", r.ownerId && r.ownerId === meOwnerId && "bg-accent-wash")}>
            <td className="py-2 pr-1 font-semibold text-ink">{nameOf(r)}</td>
            <td className="py-2 pl-2 text-right figure text-secondary">{f0(r.actual)}</td>
            <td className="py-2 pl-2 text-right figure text-secondary">{f0(r.starterMax)}</td>
            <td className="py-2 pl-2 text-right figure font-semibold text-ink">{f0(r.trueMax)}</td>
            <td className="py-2 pl-2 text-right figure text-ink">{pct(r.kept)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * True max PF on the League tab (D146): this season first, then each past season. "Sleeper max"
 * is Sleeper's lock-in max PF (only the players who were in the starting slots, each at his best
 * game); "True max" is the best lineup the whole roster could have banked; "Kept" is banked over
 * true max. Regular season only.
 */
export function MaxPfTable({ current, past, nameOf, meOwnerId, builtAt }) {
  return (
    <div className="space-y-3">
      {current && (
        <div className="rounded-card bg-surface p-3">
          <Table data={current} nameOf={nameOf} meOwnerId={meOwnerId} caption={`${current.season} true max PF`} />
          <p className="mt-2 text-meta text-secondary">
            {current.season} through week {current.weeks} (as of {builtAt}){current.stale ? "; banked shows once the table is rebuilt for the latest week" : ""}.
          </p>
        </div>
      )}
      <p className="px-1 text-meta text-secondary">
        Sleeper&apos;s max PF in lock-in mode only re-scores the players who were in the starting slots. True max puts the best lineup from the whole roster in the seven slots each week, each player in one slot he is eligible for, banking his best game. Kept is how much of that a team actually banked.
      </p>
      {past.map((d) => (
        <Disclosure key={d.season} summary={`${d.season} season`}>
          <Table data={d} nameOf={nameOf} meOwnerId={meOwnerId} caption={`${d.season} true max PF`} />
        </Disclosure>
      ))}
    </div>
  );
}

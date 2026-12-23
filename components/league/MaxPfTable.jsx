import Link from "@/components/ui/Link";
import { Chip, Disclosure } from "@/components/ui";
import { cn } from "@/lib/ui";

const f0 = (x) => (x == null ? "–" : Math.round(x).toLocaleString("en-US"));
const f1 = (x) => (x == null ? "–" : (Math.round(x * 10) / 10).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const pct = (x) => (x == null ? "–" : `${Math.round(x * 100)}%`);

/**
 * The true max PF rows (D146): Team, Banked, Sleeper max, True max, Kept. A season's totals print
 * whole points; one week prints tenths (`precise`). "–" is unknown, never zero. Names wrap (D111).
 * The viewer's row is marked by `meRosterId` (the roster, D185) when given, else by `meOwnerId`.
 */
export function MaxPfRows({ data, nameOf, meOwnerId, meRosterId = null, caption, precise = false }) {
  const f = precise ? f1 : f0;
  const isMe = (r) => (meRosterId != null ? r.rosterId === meRosterId : !!r.ownerId && r.ownerId === meOwnerId);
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
          <tr key={r.rosterId} data-maxpf-roster={r.rosterId} className={cn("border-t border-border", isMe(r) && "bg-accent-wash")}>
            <td className="py-2 pr-1 font-semibold text-ink">
              {nameOf(r)}
              {isMe(r) && (
                <Chip tone="accent" size="sm" className="ml-1.5 align-middle">
                  You
                </Chip>
              )}
            </td>
            <td className="py-2 pl-2 text-right figure text-secondary">{f(r.actual)}</td>
            <td className="py-2 pl-2 text-right figure text-secondary">{f(r.starterMax)}</td>
            <td className="py-2 pl-2 text-right figure font-semibold text-ink">{f(r.trueMax)}</td>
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
 * true max. Regular season only. The week-by-week record is the public /max-pf page (D182).
 */
export function MaxPfTable({ current, past, nameOf, meOwnerId, builtAt }) {
  return (
    <div className="space-y-3">
      {current && (
        <div className="rounded-card bg-surface p-3">
          <MaxPfRows data={current} nameOf={nameOf} meOwnerId={meOwnerId} caption={`${current.season} true max PF`} />
          <p className="mt-2 text-meta text-secondary">
            {current.season} through week {current.weeks} (as of {builtAt}){current.stale ? "; banked shows once the table is rebuilt for the latest week" : ""}.{" "}
            <Link href="/max-pf" className="font-semibold text-accent-text hover:underline">
              Week by week
            </Link>
          </p>
        </div>
      )}
      <p className="px-1 text-meta text-secondary">
        Sleeper&apos;s max PF in lock-in mode only re-scores the players who were in the starting slots. True max puts the best lineup from the whole roster in the seven slots each week, each player in one slot he is eligible for, banking his best game. Kept is how much of that a team actually banked.
      </p>
      {past.map((d) => (
        <Disclosure key={d.season} summary={`${d.season} season`}>
          <MaxPfRows data={d} nameOf={nameOf} meOwnerId={meOwnerId} caption={`${d.season} true max PF`} />
        </Disclosure>
      ))}
    </div>
  );
}

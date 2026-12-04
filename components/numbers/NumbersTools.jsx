import Link from "next/link";
import { Disclosure } from "@/components/ui";
import { cn } from "@/lib/ui";
import { BUY_SELL_GAP, BUY_SELL_MIN_GP, POSITIONS, SORTS, fmt1, pctText } from "@/lib/numbers/view";

/** "Use it for: ..." - every tool opens with the decision it serves. */
function UseFor({ children }) {
  return (
    <p className="rounded-control bg-accent-wash px-3 py-2 text-note text-ink ring-1 ring-inset ring-accent-edge">
      <span className="font-semibold">Use it for: </span>
      {children}
    </p>
  );
}

/** A row of filter links (server navigation), the current one marked. */
function Pills({ label, items }) {
  return (
    <nav aria-label={label} className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5">
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          scroll={false}
          aria-current={it.on ? "true" : undefined}
          className={cn(
            "inline-flex min-h-9 shrink-0 items-center rounded-full px-3 text-meta font-semibold",
            it.on ? "bg-accent text-accent-ink" : "bg-surface-2 text-secondary ring-1 ring-inset ring-border",
          )}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

const href = (q) => {
  const sp = new URLSearchParams(Object.entries(q).filter(([, v]) => v != null && v !== ""));
  return `/numbers?${sp.toString()}`;
};

/** Lock Value: who banks the most in a slot (D166). */
export function LockValueTool({ v, query, me }) {
  const base = { tab: "value", sort: query.sort, pos: query.pos, mine: query.mine, all: query.all };
  return (
    <div className="space-y-3 pt-3" data-numbers-tool="value">
      <UseFor>who to start, stream or trade for. Lock-in pays for a player&apos;s best game of the week, not his average, so more games, more spread and a sure spot in the lineup all bank more.</UseFor>
      <Pills label="Sort by" items={Object.entries(SORTS).map(([k, s]) => ({ label: s.label, href: href({ ...base, sort: k }), on: v.sort === k }))} />
      <Pills
        label="Filter"
        items={[
          { label: "All", href: href({ ...base, pos: null }), on: !query.pos },
          ...POSITIONS.map((p) => ({ label: p, href: href({ ...base, pos: p }), on: query.pos === p })),
          ...(me != null ? [{ label: query.mine ? "My team ✓" : "My team", href: href({ ...base, mine: query.mine ? null : "1" }), on: !!query.mine }] : []),
        ]}
      />
      <p className="text-meta text-secondary">{SORTS[v.sort].sub}, best first.</p>
      {v.rows.length ? (
        <ol className="divide-y divide-border rounded-card bg-surface">
          {v.rows.map((r) => (
            <li key={r.pid} className={cn("flex items-center gap-3 px-3 py-2.5", r.rosterId === me && "bg-accent-wash")} data-player-row>
              <span className="figure w-6 shrink-0 text-right text-meta text-secondary">{r.rank}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold text-ink">
                  {r.name} <span className="text-meta font-normal text-secondary">{r.pos} · {r.nba ?? "FA"}</span>
                </span>
                <span className="block text-micro text-secondary">{r.rosterId === me ? "Your team" : r.team}</span>
                <span className="block text-micro text-faint">{r.sub}</span>
              </span>
              <span className="figure shrink-0 text-lede font-bold text-ink">{r.valueText}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-note text-muted">No players match.</p>
      )}
      {!query.mine && v.rows.length >= 25 && (
        <Link href={href({ ...base, all: query.all ? null : "1" })} scroll={false} className="inline-flex min-h-11 items-center text-note font-semibold text-accent-text">
          {query.all ? "Show the top 25" : "Show the top 100"}
        </Link>
      )}
      <Disclosure summary="How these are figured" bodyClassName="space-y-2 text-note text-secondary">
        <p>
          <span className="font-semibold text-ink">This week</span> is what an empty slot banks from him: the lock engine walks back from his last game this week, keeping a score only when it beats what holding is worth, each game played at his chance of playing. A player with no game left banks 0. <span className="font-semibold text-ink">3-game week</span> is the same over three games, to compare players whatever their schedule.
        </p>
        <p>
          <span className="font-semibold text-ink">Lock edge</span> is what choosing the game adds to his average over three games, if he plays them: the wider his spread, the more it adds. <span className="font-semibold text-ink">Ceiling</span> is his 90th-percentile game. All from his own games (half-life 5 games, last season at half weight) and his play chance (ESPN return dates, else his recent run of missed games).
        </p>
      </Disclosure>
    </div>
  );
}

/** Weeks Ahead: every team's projected banked points by week (D166). */
export function WeeksAheadTool({ v }) {
  return (
    <div className="space-y-3 pt-3" data-numbers-tool="weeks">
      <UseFor>when to push and when to stream or trade. Each team&apos;s best seven in their slots, from the games each player has that week. A light week ahead is the time to add a player with four games; a heavy one is when to go for the win.</UseFor>
      <div className="overflow-hidden rounded-card bg-surface">
        <table className="w-full text-left">
          <caption className="sr-only">Projected banked points by team and week</caption>
          <thead>
            <tr className="border-b border-border text-micro text-secondary">
              <th scope="col" className="px-3 py-2 font-medium">Team</th>
              {v.weeks.map((w) => (
                <th key={w.week} scope="col" className="px-2 py-2 text-right font-medium">{w.short}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {v.rows.map((r) => (
              <tr key={r.rosterId} className={cn(r.mine && "bg-accent-wash")} data-team-row={r.mine ? "mine" : undefined}>
                <th scope="row" className="px-3 py-2 text-note font-semibold text-ink">{r.mine ? `${r.team} (you)` : r.team}</th>
                {r.totals.map((t, i) => (
                  <td key={i} className="px-2 py-2 text-right">
                    <span className="figure block text-note font-bold text-ink">{Math.round(t)}</span>
                    <span className={cn("figure block text-micro", r.ranks[i] <= 3 ? "text-positive" : r.ranks[i] >= v.rows.length - 2 ? "text-negative" : "text-secondary")}>#{r.ranks[i]}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-meta text-secondary">League average: {v.leagueMean.map((m, i) => `${v.weeks[i].short} ${Math.round(m)}`).join(" · ")}. The first week counts only the games still to play from the date above.</p>
      {v.mine && (
        <section aria-labelledby="mine-weeks" className="rounded-card bg-surface p-3">
          <h2 id="mine-weeks" className="text-body font-semibold text-ink">Your players, week by week</h2>
          <p className="text-micro text-secondary">Games, then what a slot banks from him</p>
          <ul className="mt-2 divide-y divide-border">
            {v.mine.players.map((p) => (
              <li key={p.pid} className="flex items-center gap-2 py-1.5">
                <span className="min-w-0 flex-1 text-meta text-ink">
                  {p.name} <span className="text-secondary">{p.pos}</span>
                </span>
                {p.games.map((g, i) => (
                  <span key={i} className={cn("w-14 shrink-0 text-right", g === 0 ? "text-faint" : "text-ink")}>
                    <span className="figure block text-micro text-secondary">{g}g</span>
                    <span className="figure block text-meta font-semibold">{g ? fmt1(p.bank[i]) : "—"}</span>
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function BuySellList({ title, sub, rows, me, kind }) {
  return (
    <section aria-label={title} className="rounded-card bg-surface p-3" data-buysell={kind}>
      <h2 className="text-body font-semibold text-ink">{title}</h2>
      <p className="text-micro text-secondary">{sub}</p>
      {rows.length ? (
        <ul className="mt-2 divide-y divide-border">
          {rows.map((r) => (
            <li key={r.pid} className={cn("flex items-center gap-3 py-2", r.rosterId === me && "-mx-3 bg-accent-wash px-3")}>
              <span className="min-w-0 flex-1">
                <span className="block text-note font-semibold text-ink">
                  {r.name} <span className="font-normal text-secondary">{r.pos}{r.age ? ` · ${r.age}` : ""}</span>
                </span>
                <span className="block text-micro text-secondary">
                  {r.rosterId === me ? "Your team" : r.team}
                  {r.out ? ` · ${r.out.status}` : ""}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="figure block text-micro text-secondary">banks #{r.bankRank} · valued #{r.valueRank}</span>
                <span className="figure block text-note font-bold text-ink">{fmt1(r.r3)} a week</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-note text-muted">None right now.</p>
      )}
    </section>
  );
}

const TAG = { bargain: "Bargain", stash: "Stash" };

/** Buy / Sell: dynasty value against weekly banking (D166). */
export function BuySellTool({ v, me }) {
  return (
    <div className="space-y-3 pt-3" data-numbers-tool="trade">
      <UseFor>trades. Our dynasty value prices a player for the long run (age, injuries, role); what he banks a week is what he is worth to you now. Where the two disagree by {BUY_SELL_GAP}+ places, one side of a trade is getting it wrong for the other&apos;s purposes.</UseFor>
      {v.mine && v.mine.length > 0 && (
        <section aria-label="Your players" className="rounded-card bg-surface p-3">
          <h2 className="text-body font-semibold text-ink">Your roster through this lens</h2>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {v.mine.map((r) => (
              <li key={r.pid} className={cn("rounded-full px-2.5 py-1 text-micro", r.tag === "bargain" ? "bg-positive-wash text-ink" : r.tag === "stash" ? "bg-warn-wash text-ink" : "bg-surface-2 text-secondary")}>
                {r.name}
                {r.tag ? ` · ${TAG[r.tag]}` : ""}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-micro text-secondary">Contending: your stashes are the trade chips, and bargains on other rosters are the targets. Rebuilding: the reverse.</p>
        </section>
      )}
      <BuySellList kind="bargain" title="Bargains: bank now, cheap to buy" sub="Win-now targets for a contender; sell-high chips for a rebuild" rows={v.bargains.slice(0, 12)} me={me} />
      <BuySellList kind="stash" title="Stashes: valued, not banking yet" sub="Usually young or hurt: hold to rebuild, or what a contender sells" rows={v.stashes.slice(0, 12)} me={me} />
      <p className="text-meta text-secondary">
        Ranked among {v.n} rostered players with {BUY_SELL_MIN_GP}+ games this season. &ldquo;Banks&rdquo; is a standard 3-game week, at his chance of playing.
      </p>
    </div>
  );
}

export { pctText };

import { Fragment } from "react";
import Link from "next/link";
import { Disclosure } from "@/components/ui";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { cn } from "@/lib/ui";
import { POSITIONS, SORTS, STYLES, fmt1 } from "@/lib/numbers/view";

/**
 * "Use it for: ..." - every tool opens with the decision it serves, in one plain line; how to read
 * the tool sits one tap away (D178: it was a four-line violet box that outshone the active filter).
 */
function UseFor({ lead, more, moreLabel }) {
  return (
    <div>
      <p className="text-note text-muted">
        <span className="font-semibold text-ink">Use it for:</span> {lead}
      </p>
      {more && (
        <Disclosure summary={moreLabel} className="-mb-1">
          {more}
        </Disclosure>
      )}
    </div>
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

/**
 * Tier colours (D170): a ramp from warm to cool down the board, so the top tiers stand out at a
 * glance; past the fourth every tier is plain. Text tokens, each over 5:1 on surface-2.
 */
const TIER_TONE = ["text-warn", "text-positive", "text-accent-text", "text-info"];
const tierTone = (n) => TIER_TONE[n - 1] ?? "text-secondary";
const TIER_BAR = ["bg-warn", "bg-positive", "bg-accent", "bg-info"];

/** The line above a tier: its number, its range, and how far the board falls after it. */
function TierHead({ t, next }) {
  const range = t.size > 1 && fmt1(t.hi) !== fmt1(t.lo) ? `${fmt1(t.hi)}–${fmt1(t.lo)}` : fmt1(t.hi);
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 bg-surface-2 px-3 pb-1.5 pt-3" data-tier-head={t.n}>
      <span className={cn("flex items-center gap-1.5 text-meta font-bold", tierTone(t.n))}>
        <span aria-hidden="true" className={cn("h-2.5 w-1 rounded-full", TIER_BAR[t.n - 1] ?? "bg-border-strong")} />
        Tier {t.n}
      </span>
      <span className="figure text-micro text-secondary">{range}</span>
      {t.drop != null && (
        <span className={cn("ml-auto text-micro", t.cliff ? "font-semibold text-accent-text" : "text-faint")}>
          {t.cliff ? `drops ${fmt1(t.drop)} to tier ${next}` : `no cliff to tier ${next}`}
        </span>
      )}
    </li>
  );
}

/** Lock Value: who banks the most in a slot, in tiers of players worth about the same (D166, D167). */
export function LockValueTool({ v, query, me }) {
  const base = { tab: "value", sort: query.sort, pos: query.pos, mine: query.mine, all: query.all };
  const tierBy = new Map(v.tiers.map((t) => [t.n, t]));
  return (
    <div className="space-y-3 pt-3" data-numbers-tool="value">
      <UseFor
        lead="who to start, stream or trade for."
        moreLabel="Reading the tiers"
        more="Players in one tier bank about the same in a slot, so inside a tier let the schedule or the matchup decide; a cliff is where swapping one player for another really costs you."
      />
      <Pills label="Sort by" items={Object.entries(SORTS).map(([k, s]) => ({ label: s.label, href: href({ ...base, sort: k }), on: v.sort === k }))} />
      <Pills
        label="Filter"
        items={[
          { label: "All", href: href({ ...base, pos: null }), on: !query.pos },
          ...POSITIONS.map((p) => ({ label: p, href: href({ ...base, pos: p }), on: query.pos === p })),
          ...(me != null ? [{ label: query.mine ? "My team ✓" : "My team", href: href({ ...base, mine: query.mine ? null : "1" }), on: !!query.mine }] : []),
        ]}
      />
      <p className="text-meta text-secondary">
        {SORTS[v.sort].sub.charAt(0).toUpperCase() + SORTS[v.sort].sub.slice(1)}, best first{query.mine ? "; tiers are league-wide" : ""}.
      </p>
      {v.rows.length ? (
        <ol className="overflow-hidden rounded-card bg-surface">
          {v.rows.map((r, i) => (
            <Fragment key={r.pid}>
              {(i === 0 || v.rows[i - 1].tier !== r.tier) && tierBy.has(r.tier) && <TierHead t={tierBy.get(r.tier)} next={r.tier + 1} />}
              <li className={cn("flex items-center gap-3 border-t border-border px-3 py-2.5", r.rosterId === me && "bg-accent-wash")} data-player-row data-tier={r.tier}>
                <span className="figure w-6 shrink-0 text-right text-meta text-secondary">{r.rank}</span>
                <PlayerAvatar name={r.name} team={r.nba} playerId={r.pid} size="sm" decorative />
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold text-ink">{r.name}</span>
                  <span className="block text-micro text-secondary">
                    <span className="font-semibold text-accent-text">{r.pos}</span> · {r.nba ?? "FA"}
                    {r.style && (
                      <span className={cn("ml-1.5 rounded-full px-1.5 py-px font-medium", r.style === "swing" ? "bg-warn-wash text-warn" : "bg-info-wash text-info")} data-style={r.style}>
                        {STYLES[r.style].label}
                      </span>
                    )}
                  </span>
                  <span className="block text-micro text-faint">
                    {r.rosterId === me ? "Your team" : r.team} · {r.sub}
                  </span>
                </span>
                <span className="figure shrink-0 text-lede font-bold text-ink">{r.valueText}</span>
              </li>
            </Fragment>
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
        <p>
          <span className="font-semibold text-ink">Tiers</span> walk down the board: the first may hold two players and each later one a player more, up to ten. A tier ends early at a cliff, the biggest drop in its reach when it is at least 1.5 times the usual step between neighbours there and at least 2.5% of the tier&apos;s top value. Change the sort or the position and the tiers are drawn again.
        </p>
        <p>
          <span className="font-semibold text-ink">{STYLES.swing.label}</span> and <span className="font-semibold text-ink">{STYLES.steady.label}</span> compare his lock edge with players of the same average: the top quarter ({STYLES.swing.note}) and the bottom quarter ({STYLES.steady.note}). Lock-in rewards spread, so at the same average the boom-or-bust player banks more; the steady one is the safer early lock.
        </p>
      </Disclosure>
    </div>
  );
}

/** Weeks Ahead: every team's projected banked points by week (D166). */
export function WeeksAheadTool({ v }) {
  return (
    <div className="space-y-3 pt-3" data-numbers-tool="weeks">
      <UseFor
        lead="when to push and when to stream or trade."
        moreLabel="Reading the weeks"
        more="Each team's best seven in their slots, from the games each player has that week. A light week ahead is the time to add a player with four games; a heavy one is when to go for the win."
      />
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

import { Fragment } from "react";
import Link from "@/components/ui/Link";
import { Disclosure } from "@/components/ui";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { cn } from "@/lib/ui";
import { teamColor } from "@/lib/teamColors";
import { POSITIONS, SORTS, STYLES, fmt1 } from "@/lib/numbers/view";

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
  const qs = sp.toString();
  return qs ? `/numbers?${qs}` : "/numbers";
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
      {/* D186: a cliff is a symbol and its size; the words stay for screen readers. No cliff: nothing on the surface. */}
      {t.drop != null &&
        (t.cliff ? (
          <span className="figure ml-auto text-micro font-semibold text-accent-text">
            <span aria-hidden="true">▼ {fmt1(t.drop)}</span>
            <span className="sr-only">drops {fmt1(t.drop)} to tier {next}</span>
          </span>
        ) : (
          <span className="sr-only">no cliff to tier {next}</span>
        ))}
    </li>
  );
}

/** One player on the board: rank, face, name, position and NBA team, his fantasy owner in its colour, the value. */
function PlayerRow({ r, me }) {
  const mine = r.rosterId === me;
  return (
    <li className={cn("flex items-center gap-3 border-t border-border px-3 py-2.5", mine && "bg-accent-wash")} data-player-row data-tier={r.tier}>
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
        <span className="mt-0.5 flex items-center gap-1.5 text-micro text-secondary" data-owner={r.rosterId}>
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: teamColor(r.rosterId) }} />
          {mine ? <span className="inline-block rounded-full bg-accent px-1.5 font-bold uppercase tracking-wide text-accent-ink">Your team</span> : <span className="font-medium text-ink/80">{r.team}</span>}
        </span>
      </span>
      <span className="figure shrink-0 text-lede font-bold text-ink">{r.valueText}</span>
    </li>
  );
}

/** Lock Value: who banks the most in a slot, in tiers of players worth about the same (D166, D167). */
export function LockValueTool({ v, query, me }) {
  const base = { sort: query.sort, pos: query.pos, mine: query.mine, all: query.all };
  const tierBy = new Map(v.tiers.map((t) => [t.n, t]));
  return (
    <div className="space-y-3 pt-3" data-numbers-tool="value">
      <Pills label="Sort by" items={Object.entries(SORTS).map(([k, s]) => ({ label: s.label, href: href({ ...base, sort: k }), on: v.sort === k }))} />
      <Pills
        label="Filter"
        items={[
          { label: "All", href: href({ ...base, pos: null }), on: !query.pos },
          ...POSITIONS.map((p) => ({ label: p, href: href({ ...base, pos: p }), on: query.pos === p })),
          ...(me != null ? [{ label: query.mine ? "My team ✓" : "My team", href: href({ ...base, mine: query.mine ? null : "1" }), on: !!query.mine }] : []),
        ]}
      />
      {v.rows.length ? (
        <ol className="overflow-hidden rounded-card bg-surface">
          {v.rows.map((r, i) => (
            <Fragment key={r.pid}>
              {(i === 0 || v.rows[i - 1].tier !== r.tier) && tierBy.has(r.tier) && <TierHead t={tierBy.get(r.tier)} next={r.tier + 1} />}
              <PlayerRow r={r} me={me} />
            </Fragment>
          ))}
        </ol>
      ) : (
        <p className="text-note text-muted">No players match.</p>
      )}
      <Disclosure summary="How these are figured" bodyClassName="space-y-2 text-note text-secondary">
        <p>
          Use it for who to start, stream or trade for. Players in one tier bank about the same in a slot, so inside a tier let the schedule or the matchup decide; a cliff (▼, with the size of the drop) is where swapping one player for another really costs you. Each list runs best first; with My team on, the tiers stay league-wide.
        </p>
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

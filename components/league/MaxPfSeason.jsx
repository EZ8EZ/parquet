import { Info } from "lucide-react";
import { Chip, Disclosure, StatTile } from "@/components/ui";
import { rankLabel } from "@/lib/maxpf/trend";
import { cn } from "@/lib/ui";

const CHANGE_TONE = { up: "text-positive", down: "text-negative", same: "text-secondary" };

const f0 = (x) => (x == null ? "–" : Math.round(x).toLocaleString("en-US"));
const pct = (x) => (x == null ? "–" : `${Math.round(x * 100)}%`);

/**
 * One season ranked by regular-season true max (D185): #, Team, True max, Banked, Kept. "–" is
 * unknown, never zero. The viewer's roster carries the wash and a "You" chip. Names wrap (D111).
 */
export function MaxPfSeasonRanks({ data, nameOf, meRosterId, caption }) {
  return (
    <table className="w-full text-note" data-maxpf-season={data.season}>
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="text-micro text-muted">
          <th scope="col" className="w-9 pb-1 pl-1 text-left font-medium">
            <span aria-hidden="true">#</span>
            <span className="sr-only">Rank by true max</span>
          </th>
          <th scope="col" className="pb-1 text-left font-medium">Team</th>
          <th scope="col" className="pb-1 pl-2 text-right font-medium">True max</th>
          <th scope="col" className="pb-1 pl-2 text-right font-medium">Banked</th>
          <th scope="col" className="pb-1 pl-2 text-right font-medium">Kept</th>
        </tr>
      </thead>
      <tbody>
        {data.rows.map((r) => {
          const me = meRosterId != null && r.rosterId === meRosterId;
          return (
            <tr key={r.rosterId} data-maxpf-roster={r.rosterId} aria-current={me ? "true" : undefined} className={cn("border-t border-border", me && "bg-accent-wash")}>
              <td className={cn("py-2 pl-1 figure font-semibold", me ? "text-accent-text" : "text-secondary")}>{rankLabel(r.rank)}</td>
              <td className="py-2 pr-1 font-semibold text-ink">
                {nameOf(r)}
                {me && (
                  <Chip tone="accent" size="sm" className="ml-1.5 align-middle">
                    You
                  </Chip>
                )}
              </td>
              <td className="py-2 pl-2 text-right figure font-semibold text-ink">{f0(r.trueMax)}</td>
              <td className="py-2 pl-2 text-right figure text-secondary">{f0(r.actual)}</td>
              <td className="py-2 pl-2 text-right figure text-ink">{pct(r.kept)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * The viewer's roster's true max rank in each season (D185): one tile per season and a sparkline
 * of the rank (1st at the top). The season in play is marked partial with its weeks so far.
 * Seasons another manager ran say so: the trend follows the roster, not the person.
 */
export function MaxPfTrend({ trend, team }) {
  const pts = trend.map((s, i) => ({ x: ((i + 0.5) / trend.length) * 100, y: s.rank == null ? null : 10 + ((s.rank - 1) / Math.max(1, s.of - 1)) * 80, s }));
  const line = pts.filter((p) => p.y != null);
  const changed = trend.some((s) => s.managerChanged);
  return (
    <section aria-labelledby="maxpf-you" className="rounded-card bg-surface p-3" data-maxpf-trend>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="maxpf-you" className="section-mark text-lede font-semibold text-ink">
          You across seasons
        </h2>
        {team && <p className="text-meta text-secondary">{team}</p>}
      </div>
      <ol aria-label="Your rank by true max, each season" className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${trend.length}, minmax(0, 1fr))` }}>
        {trend.map((s) => (
          <li
            key={s.season}
            data-season={s.season}
            data-partial={s.partial ? "true" : undefined}
            className={cn("flex flex-col items-center rounded-control px-1 py-1.5 text-center", s.partial ? "border border-dashed border-accent-edge bg-accent-wash" : "border border-transparent bg-surface-2")}
          >
            <span className="text-micro text-secondary">
              <span className="sr-only">{`20${s.short.slice(0, 2)}-${s.short.slice(3)}: `}</span>
              <span aria-hidden="true">{s.short}</span>
            </span>
            <span className="figure text-lede font-bold text-ink">
              {rankLabel(s.rank) ?? "–"}
              <span className="sr-only">{` of ${s.of}`}</span>
            </span>
            {s.change ? (
              <span className={cn("figure text-micro font-semibold", CHANGE_TONE[s.change.sign])}>
                <span aria-hidden="true">{s.change.label}</span>
                <span className="sr-only">{`, ${s.change.spoken}`}</span>
              </span>
            ) : (
              <span aria-hidden="true" className="text-micro text-faint">
                –
              </span>
            )}
            {s.partial && (
              <span className="text-micro font-semibold text-accent-text">
                <span aria-hidden="true">{`W${s.weeks}/${s.regularWeeks}`}</span>
                <span className="sr-only">{`, partial: ${s.weeks} of ${s.regularWeeks} weeks`}</span>
              </span>
            )}
            {s.managerChanged && <span className="text-micro text-faint">Other manager</span>}
          </li>
        ))}
      </ol>
      {line.length > 1 && (
        <div aria-hidden="true" className="relative mt-1 h-12">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
            <polyline points={line.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="var(--color-accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </svg>
          {line.map((p) => (
            <span
              key={p.s.season}
              className={cn("absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full", p.s.partial ? "border-2 border-accent bg-surface" : "bg-accent")}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            />
          ))}
        </div>
      )}
      <p className="mt-1 text-meta text-secondary">
        Rank of 14 by regular-season true max; ▲▼ is places moved from the season before.
        {trend.some((s) => s.partial) ? ` ${trend.at(-1).short} is partial: week ${trend.at(-1).weeks} of ${trend.at(-1).regularWeeks}.` : ""}
        {changed ? " The trend follows the roster; “Other manager” marks seasons someone else ran it." : ""}
      </p>
    </section>
  );
}

/**
 * The measured readiness read (D185): three correlations with their n, one plain sentence, one
 * caveat, and the table and method behind a Disclosure. Reports association only, no verdict (D6).
 */
export function MaxPfReadiness({ read }) {
  return (
    <section aria-labelledby="maxpf-ready" className="rounded-card bg-surface p-3" data-maxpf-readiness>
      <h2 id="maxpf-ready" className="section-mark mb-2 text-lede font-semibold text-ink">
        Does a true max rank carry over?
      </h2>
      <p className="mb-1.5 text-meta text-secondary">How a true max rank went with regular-season wins (ρ: 1 is a perfect match, 0 none), 2022-23 to 2025-26.</p>
      <div className="grid grid-cols-3 gap-1.5">
        {read.figures.map((f) => (
          <StatTile key={f.key} size="sm" label={f.label} value={f.value} sub={<span className="whitespace-nowrap">{f.sub}</span>} className="bg-surface-2" />
        ))}
      </div>
      <p className="mt-2 text-note text-ink">{read.sentence}</p>
      <p className="mt-1 text-meta text-secondary">{read.caveat}</p>
      <Disclosure summary="Method" icon={<Info size={16} />} className="mt-1">
        <table className="w-full text-meta">
          <caption className="mb-1 text-left text-meta text-secondary">Made the playoffs (8 of 14 do) and titles won, by true max rank</caption>
          <thead>
            <tr className="text-micro text-muted">
              <th scope="col" className="pb-1 text-left font-medium">Ranked by</th>
              <th scope="col" className="pb-1 pl-2 text-right font-medium">#1-#4</th>
              <th scope="col" className="pb-1 pl-2 text-right font-medium">#5-#14</th>
              <th scope="col" className="pb-1 pl-2 text-right font-medium">Titles</th>
            </tr>
          </thead>
          <tbody>
            {read.table.map((r) => (
              <tr key={r.key} className="border-t border-border">
                <th scope="row" className="py-1.5 pr-1 text-left font-medium text-ink">{r.label}</th>
                <td className="whitespace-nowrap py-1.5 pl-2 text-right figure text-ink">{r.top}</td>
                <td className="whitespace-nowrap py-1.5 pl-2 text-right figure text-ink">{r.rest}</td>
                <td className="whitespace-nowrap py-1.5 pl-2 text-right figure text-ink">{r.champs}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="mt-3 space-y-2">
          {read.detail.map((d) => (
            <li key={d.key}>
              <p className="font-medium text-ink">{d.label}</p>
              <p>
                n = {d.n} team-seasons, {d.seasons}. Wins {d.winsLine}; final place {d.finishLine}. By season (wins):{" "}
                {d.perSeason.map((p) => `${p.season.slice(2)}-${String((Number(p.season) + 1) % 100).padStart(2, "0")} ${p.rho.toFixed(2)}`).join(", ")}.
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-3">
          Method: Spearman&apos;s ρ on ranks within each season, pooled across seasons; 1 is a perfect match, 0 none. Wins are the regular season; final place is 1-8 from the playoff bracket, and the six teams that missed share 9th-14th. The p is a permutation test (wins shuffled within each season, 20,000 draws); the 95% range is approximate. Measured {read.measured} from the record and Sleeper&apos;s public rosters and brackets (scripts/maxpf/readiness.mjs).
        </p>
        <p className="mt-2">
          Caveats: four finished seasons, so the ranges are wide and one season can move them (last season → this, in 2025-26 alone: ρ {read.detail[0].perSeason.at(-1)?.rho.toFixed(2)}). True max and wins share a cause, the roster&apos;s scoring, so the same-season figure describes, it does not forecast. A schedule, trades and lock decisions all sit between a true max and a record.
        </p>
      </Disclosure>
    </section>
  );
}

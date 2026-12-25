"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowDownUp } from "lucide-react";
import Link from "@/components/ui/Link";
import { Chip } from "@/components/ui";
import { SMALL, SORTS, gotShort, seasonLabel, sortTrades } from "@/lib/tradetracker/board";
import { cn, fmtValue } from "@/lib/ui";
import { LineDot, TradeLine } from "./TradeLine";

const PAGE = 15;

function Pills({ label, items, value, onPick, children }) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
      {children}
      {items.map((it) => (
        <button key={String(it.key)} type="button" aria-pressed={it.key === value} onClick={() => onPick(it.key)} className="press flex min-h-11 shrink-0 items-center">
          <span className={cn("rounded-full px-3 py-1.5 text-note font-semibold transition-colors", it.key === value ? "bg-ink text-bg" : "bg-elevated text-ink")}>{it.label}</span>
        </button>
      ))}
    </div>
  );
}

function Team({ v, s }) {
  return (
    <span className="block">
      <span className="flex items-center gap-1.5 text-note font-semibold text-ink">
        <LineDot v={v} s={s} />
        {s.name}
        {s.mine && (
          <Chip size="sm" tone="accent">
            You
          </Chip>
        )}
      </span>
      <span className="block text-meta text-secondary">got {gotShort(s)}</span>
    </span>
  );
}

const says = (p) => (p.name ? `${p.name} by ${fmtValue(p.by)}` : "Even");

/** The headline answers the order asked for, so the number that ranked the card is the one that leads it. */
function headline(v, sort) {
  const lead = (p, verb) => (p.name ? [`${p.name} ${verb} by ${fmtValue(p.by)}`, p.about && `about one ${p.about}`] : ["Even", null]);
  if (sort === "then") return lead(v.points[0], "led");
  if (sort === "swing") return [v.line.swing.by >= SMALL ? `Swung ${fmtValue(v.line.swing.by)} to ${v.line.swing.name}` : "Barely moved", null];
  if (sort === "size") return [`${fmtValue(v.line.size)} changed hands`, v.hasThen ? null : "at today's prices"];
  return lead(v.points[v.points.length - 1], "ahead");
}

function TradeCard({ v, max, sort }) {
  const now = v.points[v.points.length - 1];
  const [head, sub] = headline(v, sort);
  return (
    <li>
      <Link href={`/trades/${encodeURIComponent(v.id)}`} className="press block rounded-card bg-surface p-4 transition-colors hover:bg-surface-2" data-testid="trade-card">
        <span className="flex items-center justify-between gap-2 text-meta text-secondary">
          {v.date}
          <span className="flex gap-1.5">
            {v.teams > 2 && <Chip size="sm">{v.teams} teams</Chip>}
            {v.flipped && (
              <Chip size="sm" tone="info">
                <ArrowDownUp size={12} aria-hidden="true" /> Flipped
              </Chip>
            )}
          </span>
        </span>
        <span className="mt-1 block text-lede font-bold leading-snug text-ink" data-testid="trade-headline">
          {head}
        </span>
        {sub && <span className="block text-meta text-secondary">{sub}</span>}
        <span className="mt-3 block">
          <Team v={v} s={v.sides[0]} />
        </span>
        {v.hasThen ? (
          <span className="my-2 block">
            <TradeLine v={v} max={max} className="h-16" />
            <span className="mt-1 flex justify-between gap-3 text-meta text-secondary">
              <span>
                {v.points[0].label} <span className="block text-ink">{says(v.points[0])}</span>
              </span>
              <span className="text-right">
                Now <span className="block text-ink">{says(now)}</span>
              </span>
            </span>
          </span>
        ) : (
          <span className="my-2 block text-meta text-secondary">No price from when this was made</span>
        )}
        <span className="block space-y-2">
          {v.sides.slice(1).map((s) => (
            <Team key={s.rosterId} v={v} s={s} />
          ))}
        </span>
      </Link>
    </li>
  );
}

/**
 * Every trade in one list (D282), ordered and filtered on the phone: no request per tap. The choices live in the
 * address, so going back from a trade keeps them.
 */
export function TradeBoard({ trades, seasons, me }) {
  const sp = useSearchParams();
  const [shown, setShown] = useState(PAGE);
  const q = {
    sort: SORTS.find((s) => s.key === sp.get("sort"))?.key ?? SORTS[0].key,
    season: seasons.includes(sp.get("season")) ? sp.get("season") : null,
    mine: me != null && sp.get("mine") === "1",
  };
  const pick = (part) => {
    const n = { ...q, ...part };
    const p = new URLSearchParams();
    if (n.sort !== SORTS[0].key) p.set("sort", n.sort);
    if (n.season) p.set("season", n.season);
    if (n.mine) p.set("mine", "1");
    window.history.replaceState(null, "", p.size ? `/trades?${p}` : "/trades");
    setShown(PAGE);
  };
  const inScope = trades.filter((t) => (!q.season || t.season === q.season) && (!q.mine || t.sides.some((s) => s.mine)));
  const list = sortTrades(inScope, q.sort);
  const max = Math.max(1, ...trades.flatMap((t) => t.sides.flatMap((s) => s.net.map(Math.abs))));
  const out = inScope.length - list.length;
  return (
    <>
      <div className="mb-2">
        <Pills label="Order" value={q.sort} onPick={(sort) => pick({ sort })} items={SORTS} />
        <Pills
          label="Show"
          value={q.season}
          onPick={(season) => pick({ season })}
          items={[{ key: null, label: "All seasons" }, ...seasons.map((s) => ({ key: s, label: seasonLabel(s) }))]}
        >
          {me != null && (
            <button type="button" aria-pressed={q.mine} onClick={() => pick({ mine: !q.mine })} className="press flex min-h-11 shrink-0 items-center">
              <span className={cn("rounded-full px-3 py-1.5 text-note font-semibold transition-colors", q.mine ? "bg-accent text-accent-ink" : "bg-elevated text-ink")}>Mine</span>
            </button>
          )}
        </Pills>
      </div>
      <p className="mb-2 text-meta text-secondary" role="status" data-testid="trades-summary">
        {list.length} trade{list.length === 1 ? "" : "s"}
        {out > 0 && ` · ${out} left out, with no price from the time`}
      </p>
      {list.length ? (
        <ul className="space-y-3" aria-label="Trades" data-testid="trade-list">
          {list.slice(0, shown).map((t) => (
            <TradeCard key={t.id} v={t} max={max} sort={q.sort} />
          ))}
        </ul>
      ) : (
        <p className="rounded-card bg-surface p-4 text-note text-secondary">No trades here to show.</p>
      )}
      {list.length > shown && (
        <button type="button" onClick={() => setShown(shown + PAGE)} className="press mt-3 min-h-11 w-full rounded-full bg-elevated text-note font-semibold text-ink">
          Show {Math.min(PAGE, list.length - shown)} more
        </button>
      )}
    </>
  );
}

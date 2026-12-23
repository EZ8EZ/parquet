/**
 * TRADE TRACKER PIECES (D183). Server components: a trade card for the list, the method note both
 * pages share, and the filter pills. Every figure and sentence comes from lib/tradetracker/view.js;
 * these only lay it out. Names wrap, never truncate (D111).
 */
import Link from "@/components/ui/Link";
import { ArrowUp, Info } from "lucide-react";
import { Chip } from "@/components/ui";
import { cn } from "@/lib/ui";
import { coverageText, disagreeText, leadText, receivedShort, sideFigures, tradeDate, valueText, weekSpans } from "@/lib/tradetracker/view";

/** A banked figure; the dash of a trade not counted is read as "not counted". */
export function BankedFigure({ text }) {
  if (text !== "—") return text;
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">not counted</span>
    </>
  );
}

/** A row of filter links, the current one marked (server navigation). */
export function Pills({ label, items }) {
  if (!items.length) return null;
  return (
    <nav aria-label={label} className="flex flex-wrap gap-1.5">
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          scroll={false}
          aria-current={it.on ? "true" : undefined}
          className={cn(
            "inline-flex min-h-9 shrink-0 items-center justify-center gap-1 rounded-full px-3 text-meta font-semibold figure",
            it.on ? "bg-accent text-accent-ink" : "bg-surface-2 text-secondary ring-1 ring-inset ring-border hover:text-ink",
          )}
        >
          {it.icon}
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

/** One trade in the list: both sides, banked since, who is ahead, value now, coverage. */
export function TradeCard({ row, season, meRosterId }) {
  const lead = leadText(row);
  const value = valueText(row);
  const disagree = disagreeText(row);
  return (
    <li>
      <Link href={`/trades/${encodeURIComponent(row.id)}`} className="block rounded-card bg-surface p-3 transition-colors hover:bg-surface-2" data-testid="trade-card">
        <span className="flex items-baseline justify-between gap-2 text-meta text-secondary">
          <span>
            {tradeDate(row.at, row.season !== season) ?? "Date unknown"} · <span aria-hidden="true">W{row.leg}</span>
            <span className="sr-only">week {row.leg}</span>
          </span>
          {row.commissioner && <span>Pick record missing</span>}
        </span>
        {row.sides.map((s) => {
          const f = sideFigures(row, s);
          const mine = meRosterId != null && s.rosterId === meRosterId;
          return (
            <span key={s.rosterId} className={cn("mt-2 flex items-start gap-3 rounded-control px-2 py-1.5", mine ? "bg-accent-wash" : "bg-surface-2")}>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="text-body font-semibold text-ink">{s.name}</span>
                  {mine && (
                    <Chip size="sm" tone="accent">
                      You
                    </Chip>
                  )}
                </span>
                <span className="block text-meta text-secondary">
                  <span className="sr-only">received </span>
                  {receivedShort(s)}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className={cn("flex items-center justify-end gap-0.5 figure text-lede font-bold", f.ahead ? "text-positive" : "text-secondary")}>
                  {f.ahead && <ArrowUp aria-hidden="true" className="size-3.5" />}
                  <BankedFigure text={f.banked} />
                  {f.ahead && <span className="sr-only">, ahead</span>}
                </span>
                <span className="block text-micro text-secondary">banked</span>
              </span>
            </span>
          );
        })}
        <span className="mt-2 flex flex-wrap gap-1.5">
          {lead && <Chip size="sm" tone="outline">{lead}</Chip>}
          {value && <Chip size="sm">{value}</Chip>}
        </span>
        {disagree && (
          <span className="mt-1.5 flex gap-1.5 text-meta text-ink" data-testid="disagree">
            <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-info" />
            <span>{disagree}</span>
          </span>
        )}
        <span className="mt-1 block text-meta text-secondary">{coverageText(row, season)}</span>
      </Link>
    </li>
  );
}

/** How banked is counted, the season's coverage, and why Sleeper's own scores are not used. */
export function MethodNote({ data, row = null }) {
  const withCopy = data.lives.filter((l) => l.fetchedAt).map((l) => l.week);
  const without = data.finished.filter((w) => !withCopy.includes(w));
  const official = data.runs.map((r) => (r.from === r.to ? `${r.from}` : `${r.from}-${r.to}`));
  return (
    <ul className="list-disc space-y-1.5 pl-4">
      <li>
        A player&apos;s points count for the team that received him only when they were banked in one of its starter
        slots. Bench weeks and missed weeks count 0. Counting starts the week after the trade (from week 1 for a trade
        made before the season) and stops when he is traded or dropped again; a later trade gets its own row.
      </li>
      <li>
        A pick banks nothing until it becomes a player. If the team that received it made the pick, that player is
        followed from the draft; if the pick moved on first, it banks nothing for this side.
      </li>
      <li>
        Each starter&apos;s week comes from, in order: the lineup copy the app keeps during the week, when all of his
        games were over before the copy was taken; no games played that week (0); one game, or games that all scored
        the same (that score); or, when the standings give the team&apos;s exact total for a span of weeks and his is
        the only slot left unknown, that total minus the rest, kept only if it equals one of his games. Anything else
        is unknown and is never estimated.
      </li>
      <li>
        A week counts only when every player in the trade is known that week, and &ldquo;ahead by&rdquo; is over the
        counted weeks only.
        {row && row.coverage.total > 0 && ` This trade: ${row.coverage.covered} of ${row.coverage.total} weeks${row.coverage.covered ? ` (${weekSpans(row.coverage.weeks)})` : ""}.`}
      </li>
      <li>
        This season{withCopy.length ? `: lineup copies for ${weekSpans(withCopy)}` : ": no lineup copies yet"}
        {without.length ? `; none for ${weekSpans(without)}` : ""}
        {official.length ? `. Official totals from the standings cover week${official.length === 1 && !official[0].includes("-") ? "" : "s"} ${official.join(", ")}.` : "."}
      </li>
      <li>
        Sleeper&apos;s own scores for past weeks are not used. Sleeper recomputes a finished lock-in week after it ends, and
        its week scores match the official totals for few teams. Who started is read from Sleeper: it does not rewrite
        that.
      </li>
      <li>
        Value now is today&apos;s market value from the app&apos;s valuation (anchored on Sleeper&apos;s dynasty ADP).
        A pick that was drafted is valued as the player it became; a future pick by its expected slot. It is shown
        beside banked and never decides who is ahead.
      </li>
      <li>Earlier seasons kept no copy of what each slot banked, so their trades show value now only.</li>
      <li>
        This page read {data.requests.length} requests{data.gaps.length ? `, ${data.gaps.length} of them failed` : ""}
        {data.logsRead ? ` (${data.logsRead} game logs)` : ""}. Finished weeks are kept for a day once read.
      </li>
    </ul>
  );
}

/**
 * TRADES PEOPLE TRIED (D242), on the usage page (password only): every package someone priced in the
 * trade tool, newest first, and the players asked about most. Nobody else sees this; the trade tool
 * itself says nothing about it. Shapes come from lib/usage/activity.js summarizeTrades.
 */
import { ArrowLeftRight, EyeOff } from "lucide-react";
import { Chip, SectionHeader } from "@/components/ui";

const DIRECTION = {
  buying: { tone: "accent", label: "Buying now" },
  selling: { tone: "info", label: "Selling for later" },
  lateral: { tone: "neutral", label: "Lateral" },
};

const fmt = (n) => Math.round(n).toLocaleString("en-US");
const when = (at) => new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });

function Side({ title, assets, total }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="text-meta font-semibold uppercase tracking-wide text-secondary">{title}</p>
      <ul className="mt-1 space-y-0.5">
        {assets.length ? (
          assets.map((a, i) => (
            <li key={`${a.label}-${i}`} className="flex items-baseline justify-between gap-2 text-note">
              <span className="min-w-0 break-words text-ink">{a.label}</span>
              <span className="shrink-0 text-meta text-secondary figure">{fmt(a.value)}</span>
            </li>
          ))
        ) : (
          <li className="text-note text-secondary">Nothing</li>
        )}
      </ul>
      <p className="mt-1 text-meta font-semibold text-muted figure">{fmt(total)} total</p>
    </div>
  );
}

export function TradeAttempts({ summary, nameOf }) {
  const { attempts, distinct, teams, targets } = summary;
  return (
    <section data-trade-attempts>
      <SectionHeader title="Trades people tried" />
      <p className="flex items-center gap-1.5 text-meta text-secondary">
        <EyeOff size={14} aria-hidden="true" />
        Only visible here. The trade tool doesn&apos;t mention it.
      </p>
      {!attempts.length ? (
        <p className="mt-3 text-note text-secondary">No packages priced yet. Any two-sided deal left standing for a few seconds on the trade page lands here.</p>
      ) : (
        <>
          <p className="mt-3 text-note text-ink">
            <span className="font-semibold figure">{distinct}</span> different {distinct === 1 ? "package" : "packages"} from <span className="font-semibold figure">{teams}</span> {teams === 1 ? "team" : "teams"}
            <span className="text-secondary">, {attempts.length} evaluations in all</span>
          </p>
          {targets.length > 0 && (
            <div className="mt-3">
              <p className="text-meta font-semibold uppercase tracking-wide text-secondary">Most asked about</p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5" data-trade-targets>
                {targets.slice(0, 8).map((t) => (
                  <li key={t.label}>
                    <Chip tone={t.teams > 1 ? "accent" : "outline"} size="sm">
                      {t.label} · {t.teams > 1 ? `${t.teams} teams` : `${t.times}×`}
                    </Chip>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ul className="mt-4 space-y-2" data-trade-list>
            {attempts.slice(0, 25).map((r, i) => {
              const dir = DIRECTION[r.direction] ?? null;
              const delta = (r.getTotal ?? 0) - (r.giveTotal ?? 0);
              return (
                <li key={`${r.at}-${i}`} className="rounded-card bg-surface px-4 py-3" data-trade-attempt>
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex min-w-0 items-center gap-1.5 text-note font-semibold text-ink">
                      <span className="min-w-0 break-words">{r.rosterId != null ? nameOf(r.rosterId) : "Before picking a team"}</span>
                      <ArrowLeftRight size={14} aria-hidden="true" className="shrink-0 text-accent-text" />
                      <span className="sr-only">with</span>
                      <span className="min-w-0 break-words">{r.partnerId != null ? nameOf(r.partnerId) : "picks or free agents"}</span>
                    </p>
                    {dir && (
                      <Chip tone={dir.tone} size="sm" className="shrink-0">
                        {dir.label}
                      </Chip>
                    )}
                  </div>
                  <div className="mt-2 flex gap-4">
                    <Side title="Gives" assets={r.give || []} total={r.giveTotal ?? 0} />
                    <Side title="Gets" assets={r.get || []} total={r.getTotal ?? 0} />
                  </div>
                  <p className="mt-2 flex justify-between text-meta text-secondary">
                    <span className={delta >= 0 ? "text-positive" : "text-negative"}>
                      {delta >= 0 ? "+" : "−"}
                      {fmt(Math.abs(delta))} to the asker, by the model
                    </span>
                    <span>{when(r.at)}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

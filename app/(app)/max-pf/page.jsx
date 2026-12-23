/**
 * TRUE MAX PF, SEASON FIRST (D146, D182, D185). Public, like the lock page, EZ Bets and Numbers.
 * Leads with one season ranked by true max PF (the best lineup each whole roster could have
 * banked over the regular season), the viewer's roster's rank in every season, and a measured read
 * of how far a true max rank has gone with finishes. The week grid and week table sit below,
 * closed until a week is asked for. The record is append-only and grows every week
 * (.github/workflows/maxpf.yml); lib/maxpf/load.js joins the data branch's copy with the bundled
 * one, and lib/maxpf/view.js shapes it, so the page computes nothing itself.
 */
import Link from "@/components/ui/Link";
import { CalendarDays, Info } from "lucide-react";
import { Chip, Disclosure, PageHeader } from "@/components/ui";
import { MaxPfRows } from "@/components/league/MaxPfTable";
import { MaxPfReadiness, MaxPfSeasonRanks, MaxPfTrend } from "@/components/league/MaxPfSeason";
import { Onward } from "@/components/Onward";
import { loadMaxPf, officialPointsThrough } from "@/lib/maxpf/load";
import { maxPfSeasons, maxPfWeeks } from "@/lib/maxpf";
import { dateLabel, maxPfView } from "@/lib/maxpf/view";
import { readinessRead } from "@/lib/maxpf/readiness";
import { readLensRosterId } from "@/lib/auth/server";
import { cn } from "@/lib/ui";

export const metadata = { title: "Max PF" };

/** A row of links (server navigation), the current one marked; `wrap` for the week grid. */
function Picks({ label, items, wrap = false }) {
  if (!items.length) return null;
  return (
    <nav aria-label={label} className={cn("flex gap-1.5", wrap ? "flex-wrap" : "no-scrollbar -mx-1 overflow-x-auto px-1 py-0.5")}>
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          scroll={false}
          aria-current={it.on ? "true" : undefined}
          className={cn(
            "inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-full px-3 text-meta font-semibold figure",
            it.on ? "bg-accent text-accent-ink" : "bg-surface-2 text-secondary ring-1 ring-inset ring-border hover:text-ink",
          )}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

const nameOf = (r) => r.team ?? `Team ${r.rosterId}`;

export default async function MaxPfPage({ searchParams }) {
  const [sp, data, lens] = await Promise.all([searchParams, loadMaxPf(), readLensRosterId().catch(() => null)]);
  // this season's banked total: the official season points after the record's last regular week
  const cur = maxPfSeasons(data)[0];
  const curWeeks = maxPfWeeks(cur, data).regular.length;
  const live = curWeeks ? await officialPointsThrough(cur, data.seasons[cur]?.leagueId, curWeeks) : null;
  const v = maxPfView(data, sp, { lensRosterId: lens != null ? Number(lens) : null, liveActual: live });
  const read = readinessRead();
  const wk = v.week;
  const t = v.totals;
  const partial = v.isCurrent && t && t.weeks < t.regularWeeks;
  const meNow = v.trend?.at(-1)?.team ?? null;
  return (
    <div className="space-y-4">
      <PageHeader
        kicker={`Every season since ${v.genesisLabel}`}
        title="Max PF"
        subtitle="Each roster's best possible lineup, by season."
        below={<Picks label="Seasons" items={v.seasonPicks} wrap />}
      />

      {v.trend ? (
        <MaxPfTrend trend={v.trend} team={meNow} />
      ) : (
        <p className="rounded-card bg-surface p-3 text-meta text-secondary" data-maxpf-noteam>
          <Link href="/teams?next=%2Fmax-pf" className="font-semibold text-accent-text hover:underline">
            Pick your team
          </Link>{" "}
          to see its rank in every season.
        </p>
      )}

      {t && (
        <section aria-labelledby="maxpf-season" className="rounded-card bg-surface p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h2 id="maxpf-season" className="section-mark text-lede font-semibold text-ink">
              {v.seasonLabel} regular season
            </h2>
            {partial ? (
              <Chip tone="info" size="sm" icon={CalendarDays}>
                Partial · {t.weeks} of {t.regularWeeks} weeks
              </Chip>
            ) : (
              <p className="text-meta text-secondary">{t.weeks} weeks</p>
            )}
          </div>
          <MaxPfSeasonRanks data={t} nameOf={nameOf} meRosterId={v.meRosterId} caption={`${v.seasonLabel} regular season, ranked by true max PF`} />
          <p className="mt-2 text-meta text-secondary">
            Ranked by true max over regular-season weeks
            {v.isCurrent && t.rows.some((r) => r.actual != null) ? "; banked is the official season points" : ""}
            {t.rows.every((r) => r.actual == null) ? "; banked unknown" : ""}.
          </p>
        </section>
      )}

      <MaxPfReadiness read={read} />

      <Disclosure
        summary="Weeks"
        icon={<CalendarDays size={16} />}
        open={v.weeksOpen}
        className="rounded-card bg-surface px-3"
        bodyClassName="bg-transparent p-0 text-ink"
      >
        <section aria-labelledby="maxpf-week" className="pb-3" data-maxpf-week={wk?.week ?? ""}>
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 id="maxpf-week" className="text-lede font-semibold text-ink">
              {wk ? `Week ${wk.week}` : "No weeks yet"}
            </h2>
            {wk && <p className="text-meta text-secondary">{wk.playoffs ? "Playoffs and later" : v.seasonLabel}</p>}
          </div>
          <div className="space-y-2">
            <Picks label={`${v.seasonLabel} regular-season weeks`} items={v.weekPicks.regular} wrap />
            {v.weekPicks.after.length > 0 && (
              <>
                <p className="pt-1 text-meta text-secondary">Playoffs and later</p>
                <Picks label={`${v.seasonLabel} playoff weeks`} items={v.weekPicks.after} wrap />
              </>
            )}
          </div>
          {wk && (
            <div className="mt-3">
              <MaxPfRows data={wk} nameOf={nameOf} meRosterId={v.meRosterId} caption={`${v.seasonLabel} week ${wk.week} true max PF`} precise />
              <p className="mt-2 text-meta text-secondary">
                Written {dateLabel(wk.written) ?? "on an unknown date"}
                {wk.actualAt ? `; banked added ${dateLabel(wk.actualAt)}` : ""}
                {wk.rows.some((r) => r.actual == null) ? ". Banked is unknown where it shows –" : ""}.
              </p>
            </div>
          )}
        </section>
      </Disclosure>

      <div className="space-y-1">
        <Disclosure summary="About" icon={<Info size={16} />}>
          <p>
            Sleeper&apos;s max PF in lock-in mode (Sleeper max) only re-scores the players who were in the starting slots, each at his best game. True max is the whole roster: each week, the best lineup of any rostered players in the seven slots (PG, SG, SF, PF, C and two UTIL), each player once in a slot he is eligible for, each banking his best finished game of that week. Kept is banked over true max. A season&apos;s rank is by true max summed over its regular-season weeks; ties share a rank.
          </p>
          <p className="mt-2">
            n = {v.n.weeks.toLocaleString("en-US")} weeks across {v.n.seasons} seasons, 14 teams a week, from Sleeper&apos;s public box scores and rosters. A week is written once all of its NBA games are final and is never rewritten after that. Season totals are the regular season only. Rows follow the roster, as the record does: a roster keeps its history when its manager changes.
          </p>
          <p className="mt-2">
            Caveats: eligibility uses each player&apos;s positions today, so a few past weeks show a true max below Sleeper max (27 of 1,288 roster-weeks in 2022-23 to 2025-26, counted Dec 6, 2026). Banked comes from copies checked against the lock pattern for past seasons and from the change in official season points across the week in {v.currentLabel}; Sleeper re-serves finished lock-in weeks with recomputed scores, so its later copies are not used.
            {v.unknownBanked.length > 0 && ` In ${v.currentLabel}, week${v.unknownBanked.length > 1 ? "s" : ""} ${v.unknownBanked.join(", ")} ${v.unknownBanked.length > 1 ? "have no official total of their own" : "has no official total of its own"} (only totals over several weeks were kept, or none yet), so banked is unknown there.`}
          </p>
        </Disclosure>
        <p className="px-1 text-meta text-secondary">Record updated {dateLabel(v.builtAt) ?? "–"}; a new week is added after each lock-in week ends.</p>
      </div>
      <Onward from="/max-pf" />
    </div>
  );
}

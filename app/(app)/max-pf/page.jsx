/**
 * TRUE MAX PF, WEEK BY WEEK (D146, D182). Public, like the lock page, EZ Bets and Numbers: every
 * team's true max PF (the best lineup its whole roster could have banked), Sleeper's starters-only
 * max and what it banked, for each week since the league's first lock-in season, plus season totals.
 * The record is append-only and grows every week (.github/workflows/maxpf.yml); lib/maxpf/load.js
 * joins the data branch's copy with the bundled one, so the page computes nothing itself.
 */
import Link from "next/link";
import { Disclosure, PageHeader } from "@/components/ui";
import { MaxPfRows } from "@/components/league/MaxPfTable";
import { Onward } from "@/components/Onward";
import { loadMaxPf, officialPointsThrough } from "@/lib/maxpf/load";
import { maxPfSeasons, maxPfWeeks } from "@/lib/maxpf";
import { dateLabel, maxPfView } from "@/lib/maxpf/view";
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
  const wk = v.week;
  return (
    <div>
      <PageHeader
        kicker={`Every week since ${v.genesisLabel}`}
        title="Max PF"
        subtitle="The best lineup each roster could have banked, week by week."
        below={<Picks label="Seasons" items={v.seasonPicks} wrap />}
      />

      <section aria-labelledby="maxpf-week" className="rounded-card bg-surface p-3" data-maxpf-week={wk?.week ?? ""}>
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
            <MaxPfRows data={wk} nameOf={nameOf} meOwnerId={v.meOwnerId} caption={`${v.seasonLabel} week ${wk.week} true max PF`} precise />
            <p className="mt-2 text-meta text-secondary">
              Written {dateLabel(wk.written) ?? "on an unknown date"}
              {wk.actualAt ? `; banked added ${dateLabel(wk.actualAt)}` : ""}
              {wk.rows.some((r) => r.actual == null) ? ". Banked is unknown where it shows –" : ""}.
            </p>
          </div>
        )}
      </section>

      {v.totals && (
        <section aria-labelledby="maxpf-season" className="mt-4 rounded-card bg-surface p-3">
          <h2 id="maxpf-season" className="mb-2 text-lede font-semibold text-ink">
            {v.seasonLabel} regular season
          </h2>
          <MaxPfRows data={v.totals} nameOf={nameOf} meOwnerId={v.meOwnerId} caption={`${v.seasonLabel} regular-season true max PF`} />
          <p className="mt-2 text-meta text-secondary">
            {v.isCurrent ? `Weeks 1-${v.totals.weeks} so far` : `${v.totals.weeks} weeks`}
            {v.isCurrent && v.totals.rows.some((r) => r.actual != null) ? "; banked is the official season points" : ""}
            {v.totals.rows.every((r) => r.actual == null) ? "; banked unknown" : ""}.
          </p>
        </section>
      )}

      <div className="mt-4 space-y-1">
        <Disclosure summary="How this is measured">
          <p>
            Sleeper&apos;s max PF in lock-in mode (Sleeper max) only re-scores the players who were in the starting slots, each at his best game. True max is the whole roster: each week, the best lineup of any rostered players in the seven slots (PG, SG, SF, PF, C and two UTIL), each player once in a slot he is eligible for, each banking his best finished game of that week. Kept is banked over true max.
          </p>
          <p className="mt-2">
            n = {v.n.weeks.toLocaleString("en-US")} weeks across {v.n.seasons} seasons, 14 teams a week, from Sleeper&apos;s public box scores and rosters. A week is written once all of its NBA games are final and is never rewritten after that. Season totals are the regular season only.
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

import Link from "@/components/ui/Link";
import { AlertTriangle, ClipboardCheck } from "lucide-react";
import { getLeagueHistory } from "@/lib/history";
import { loadReportCardForApp } from "@/lib/reportcard/source";
import { MIN_SLOTS } from "@/lib/reportcard/week";
import { bandCounts, reportView } from "@/lib/reportcard/view";
import { Card, Chip, Disclosure, EmptyState, List, ListRow, PageHeader, SectionHeader } from "@/components/ui";
import { SeasonLinks } from "@/components/league/SeasonLinks";
import { Onward } from "@/components/Onward";

export const dynamic = "force-dynamic";
export const metadata = { title: "Report card - Parquet" };

/*
 * WEEKLY REPORT CARD (D181). The page answers "how did my week go against the league?": the
 * viewer's letter for a finished week, the two letters it is built from and where they came from,
 * then all fourteen rosters ranked that week, then the method and its caveats. Letter grades are
 * allowed here and only here (D181 sets D6 aside for this page). Public in sharing mode, so it
 * links only to other public pages. All figures come from lib/reportcard; this page composes.
 */

const one = (v) => (Array.isArray(v) ? v[0] : v) ?? null;
const etTime = (iso) =>
  iso
    ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso))
    : null;

// a plain class string: tailwind-merge reads text-score as a colour and drops it beside text-ink
const LETTER_SIZE = { hero: "text-hero", tile: "text-display", row: "text-score" };
function Letter({ children, size = "row", mine }) {
  return <span className={`figure font-extrabold leading-none tracking-tight ${LETTER_SIZE[size]} ${mine ? "text-accent-text" : "text-ink"}`}>{children}</span>;
}

function ComponentTile({ label, part }) {
  return (
    <div className="min-w-0 rounded-control bg-surface-2 p-3">
      <span className="block text-meta font-medium text-secondary">{label}</span>
      <span className="mt-1 flex items-baseline gap-2">
        <Letter size="tile">{part.letter}</Letter>
        <span className="min-w-0 text-note font-semibold text-ink">{part.text}</span>
      </span>
      <span className="mt-0.5 block text-meta text-secondary">{part.sub}</span>
    </div>
  );
}

function Hero({ hero, week }) {
  return (
    <Card as="section" tone="glow" className="mb-4" aria-label={`Your grade for week ${week}`}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <span className="block text-meta font-medium text-secondary">Your grade, week {week}</span>
          <span className="mt-1 block" data-testid="hero-letter">
            <Letter size="hero">{hero.letter}</Letter>
          </span>
        </div>
        {hero.place && <span className="pb-1 figure text-note font-semibold text-secondary">{hero.place} this week</span>}
      </div>
      <p className="mt-2 figure text-note text-ink">{hero.line}</p>
      {hero.basis && <p className="mt-1 text-meta text-secondary">{hero.basis}: the other part has no data this week.</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <ComponentTile label="Lock calls" part={hero.lock} />
        <ComponentTile label="Bench left" part={hero.bench} />
      </div>
    </Card>
  );
}

export default async function ReportCardPage({ searchParams }) {
  const sp = await searchParams;
  const [h, data] = await Promise.all([getLeagueHistory(), loadReportCardForApp(one(sp?.week))]);
  const nameOf = (rid) => {
    const r = h.rostersById.get(rid);
    const u = r?.ownerId ? h.usersById.get(r.ownerId) : null;
    return u?.teamName || u?.displayName || `Roster ${rid}`;
  };
  const header = (subtitle) => <PageHeader kicker={h.me.teamName ?? h.me.displayName} title="Report card" subtitle={subtitle} />;

  if (data.status !== "ok" && data.status !== "too_few") {
    return (
      <div>
        {header("Each finished week, graded against the league")}
        <EmptyState as="h2" icon={<ClipboardCheck size={28} />} title={data.status === "unavailable" ? "League not loaded" : "No week to grade yet"}>
          {data.status === "unavailable"
            ? "The league could not be read just now, so nothing is graded."
            : "A week is graded once it is finished and a copy of its lineups was kept."}
        </EmptyState>
        <Onward from="/report-card" />
      </div>
    );
  }

  const gradable = data.weeks.filter((w) => w.lock || w.bench).map((w) => w.week);
  const ungraded = data.weeks.filter((w) => !w.lock && !w.bench).map((w) => w.week);
  const span = (ws) => (ws.length > 2 && ws[ws.length - 1] - ws[0] === ws.length - 1 ? `${ws[0]}-${ws[ws.length - 1]}` : ws.join(", "));
  const asOf = etTime(data.asOf);
  const picker = (
    <SeasonLinks
      className="mb-3"
      label="Week"
      seasons={gradable.map((w) => `Week ${w}`)}
      active={`Week ${data.week}`}
      hrefFor={(s) => `/report-card?week=${s.split(" ")[1]}`}
    />
  );

  if (data.status === "too_few") {
    return (
      <div>
        {header(`Week ${data.week}`)}
        {picker}
        <EmptyState as="h2" icon={<ClipboardCheck size={28} />} title={`Week ${data.week} is not graded`}>
          {`Only ${data.gradedCount} of ${data.components.length} rosters could be graded, and a week needs half. The standings give no total for week ${data.week} alone, so lock calls count only the slots that were final when the lineup copy was taken${asOf ? ` (${asOf} ET)` : ""}, and most rosters had fewer than ${MIN_SLOTS}.`}
        </EmptyState>
        <Onward from="/report-card" />
      </div>
    );
  }

  const v = reportView(data, { meRosterId: h.me.rosterId, nameOf });
  const c = v.counts;

  return (
    <div>
      {header(`Week ${v.week}, graded against the league that week`)}
      {picker}
      {data.sample && (
        <p className="-mt-1 mb-3">
          <Chip size="sm">Sample league, invented teams and players</Chip>
        </p>
      )}
      {data.requestedUngradable && <p className="-mt-1 mb-3 text-meta text-secondary">That week has no grade yet; showing week {v.week}.</p>}

      {v.hero ? (
        <Hero hero={v.hero} week={v.week} />
      ) : (
        <Card className="mb-4">
          <p className="text-body text-ink">
            <Link href="/teams" className="font-semibold text-accent-text underline">
              Pick a team
            </Link>{" "}
            to see its grade first.
          </p>
        </Card>
      )}

      <SectionHeader title={`League, week ${v.week}`} />
      <p className="-mt-1 mb-2 text-meta text-secondary">
        {v.n} rosters ranked this week · {bandCounts(v.n)}
      </p>
      {c.source === "live" && (
        <p className="mb-2 flex gap-1.5 text-meta text-secondary" data-testid="copy-note">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-warn" />
          <span>
            No official total for week {v.week} alone, so this week is graded on lock calls only, from the slots that
            were final when the lineup copy was taken{asOf ? ` (${asOf} ET)` : ""}: {c.liveSlots} of {c.livePlayed}.
          </span>
        </p>
      )}
      <List aria-label={`Grades for week ${v.week}`} data-testid="report-table">
        {v.rows.map((r) => (
          <li key={r.rosterId}>
            <ListRow
              leading={r.rank ?? "—"}
              highlight={r.mine}
              title={r.name}
              badge={
                <>
                  {r.mine && (
                    <Chip size="sm" tone="accent">
                      You
                    </Chip>
                  )}
                  {r.fallback && (
                    <Chip size="sm" tone="warn" icon={AlertTriangle}>
                      {r.fallback}
                    </Chip>
                  )}
                </>
              }
              meta={
                <>
                  <span className="figure">{r.meta}</span>
                  {r.basis && <span className="block">{r.basis}</span>}
                </>
              }
              value={
                <>
                  <span className="sr-only">Grade </span>
                  <Letter mine={r.mine}>{r.letter}</Letter>
                </>
              }
              valueSub={
                <span className="whitespace-nowrap">
                  Lock {r.lockLetter} · Bench {r.benchLetter}
                </span>
              }
            />
          </li>
        ))}
      </List>

      <Disclosure className="mt-2" summary="How the grade is worked out">
        <ul className="list-disc space-y-1.5 pl-4">
          <li>
            Two parts, equal weight. Lock calls: points banked minus what the app&apos;s per-player lock rule would
            have banked from the same games. Bench left: points banked as a share of the week&apos;s true max, the best
            lineup the whole roster could have fielded.
          </li>
          <li>
            Each part is scored against the other rosters that week (how far above or below the week&apos;s average,
            in standard deviations), and the two scores are averaged. The rank sets the letter, and tied rosters share
            the better one. With {v.n} rosters: {bandCounts(v.n)}. Each part also gets its own letter the same way.
          </li>
          <li>
            A roster with no data for one part gets &ldquo;&mdash;&rdquo; for it and is graded on the other. This week:
            lock calls for {c.withLock} of {c.rosters}, bench left for {c.withBench} of {c.rosters}.
          </li>
          <li>
            The lock rule is replayed as if it was known at each deadline whether the player would play that night.
            Nobody knew that for sure, so the rule gets a small head start.
          </li>
          <li>
            True max is hindsight: it assumes you knew each player&apos;s best game of the week. Reaching 100% is rare.
          </li>
          {c.source === "official" ? (
            <li>
              Banked is the week&apos;s official total from Sleeper&apos;s standings, for both parts. The lineup copy
              kept during the week{asOf ? ` (${asOf} ET)` : ""} gives only who started: the rule&apos;s replay needs
              nothing else from it.
              {c.copyChecked > 0 &&
                ` Its own totals match ${c.copyExact} of ${c.copyChecked} official ones (widest gap ${c.copyMaxGap.toFixed(1)}), so they are not used.`}
              {c.fallbacks > 0 &&
                ` ${c.fallbacks} roster${c.fallbacks === 1 ? " has" : "s have"} no official total: lock calls from the copy's finished slots only, no bench grade.`}
            </li>
          ) : (
            <li>
              With no official total for the week, banked comes from the lineup copy{asOf ? ` (${asOf} ET)` : ""}, and only
              for slots whose games were all over when it was taken: {c.liveSlots} of {c.livePlayed} slots this week. The
              lock figure is scaled to 7 slots. A roster needs {MIN_SLOTS} final slots
              {c.fewSlots > 0 ? `; ${c.fewSlots} had fewer` : ""}. There is no bench grade, since the copy&apos;s total can
              miss games.
            </li>
          )}
          <li>
            Sleeper&apos;s own past-week scores are not used: Sleeper recomputes a finished lock-in week&apos;s banked
            scores, and they match the official totals for few rosters.
          </li>
          {ungraded.length > 0 && <li>Week{ungraded.length === 1 ? "" : "s"} {span(ungraded)}: no lineup copy was kept, so no grade.</li>}
          <li>
            True max comes from {data.trueMaxBuilt ? `a dataset built ${data.trueMaxBuilt}` : "the sample league"}; a week
            it does not cover has no bench grade. Only finished regular-season weeks are graded, never the week in
            progress.
          </li>
          <li>
            Grading this week read {data.players} starters&apos; game logs in {data.requests.length} requests
            {data.gaps.length ? `, ${data.gaps.length} of them failed` : ""}. A finished week is kept for a day once read.
          </li>
        </ul>
      </Disclosure>
      <Onward from="/report-card" />
    </div>
  );
}

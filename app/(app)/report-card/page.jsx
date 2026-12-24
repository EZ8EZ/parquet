import Link from "@/components/ui/Link";
import { AlertTriangle, ChevronRight, Clapperboard } from "lucide-react";
import { getLeagueHistory } from "@/lib/history";
import { loadReportCardForApp } from "@/lib/reportcard/source";
import { MIN_SLOTS } from "@/lib/reportcard/week";
import { f1, reportView, signedPts } from "@/lib/reportcard/view";
import { Card, Chip, Disclosure, EmptyState, PageHeader, SectionHeader } from "@/components/ui";
import { Reveal } from "@/components/ui/Motion";
import { FilmKey, FilmSlot } from "@/components/film/FilmSlot";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { TeamAvatar } from "@/components/TeamAvatar";
import { SeasonLinks } from "@/components/league/SeasonLinks";
import { Onward } from "@/components/Onward";
import { cn } from "@/lib/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Film Room - Parquet" };

/*
 * THE FILM ROOM (D261, was the report card, D181). The page answers "which of my locks cost me last
 * week?": the week against the lock rule, the ladder up to a perfect week, then every starter's games
 * with the banked one and the rule's marked. `?team=` opens another team's film. The week's figure is
 * exact (the official total); a slot names its game only when that is certain. No letters: a
 * place in the league and a number of points say more. All figures come from lib/reportcard.
 */

const one = (v) => (Array.isArray(v) ? v[0] : v) ?? null;
const etTime = (iso) =>
  iso
    ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso))
    : null;
const toneOf = (x) => (x == null || Math.abs(x) < 0.05 ? "text-ink" : x > 0 ? "text-positive" : "text-negative");
const BAR = { banked: "bg-accent", rule: "bg-info", starters: "bg-border-strong", lineup: "bg-border-strong" };

function Hero({ film, mine, foe }) {
  const top = Math.max(...film.ladder.map((l) => l.value), 1);
  return (
    <Card as="section" tone="glow" className="mb-5" aria-label="The week against the lock rule">
      <div className="flex items-end justify-between gap-3">
        <p>
          <span className={cn("figure block text-hero font-extrabold leading-none tracking-tight", toneOf(film.edge))} data-testid="film-edge">{film.edgeText}</span>
          <span className="mt-1.5 block text-meta text-secondary">{film.why ?? "points vs the lock rule"}</span>
        </p>
        {film.place && <span className="figure shrink-0 pb-0.5 text-note font-semibold text-secondary">{film.place}</span>}
      </div>
      {film.ladder.length > 1 && (
        <Reveal className="mt-4 space-y-2.5" role="list" aria-label="From what was banked to a perfect week">
          {film.ladder.map((l, i) => (
            <div key={l.id} role="listitem" data-ladder={l.id}>
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-meta text-secondary">{l.label}</span>
                <span className="figure text-note font-bold text-ink">{f1(l.value)}</span>
              </span>
              <span aria-hidden="true" className="mt-1 block h-2 overflow-hidden rounded-full bg-elevated">
                <span className={cn("bar-grow block h-full rounded-full", l.id === "banked" && !mine ? "bg-them" : BAR[l.id])} style={{ width: `${(100 * l.value) / top}%`, "--d": i }} />
              </span>
            </div>
          ))}
        </Reveal>
      )}
      {film.result && (
        <p className="mt-4 border-t border-border pt-3 text-note text-ink" data-testid="film-result">
          <span className="figure font-semibold">{film.result.text}</span>
          {foe && <span className="text-secondary"> against {foe}</span>}
          {film.result.flip && <span className="mt-0.5 block font-semibold text-info">{film.result.flip}</span>}
        </p>
      )}
    </Card>
  );
}

function Moment({ label, m, nameOf, player, href }) {
  const s = m.slot;
  const p = player(s.playerId);
  return (
    <li className="min-w-0">
      <Link href={href} className="press block h-full rounded-card bg-surface p-3">
        <span className="block text-meta font-semibold text-secondary">{label}</span>
        <span className="mt-2 flex items-center justify-between gap-2">
          <PlayerAvatar name={p?.name ?? s.playerId} team={p?.team} playerId={s.playerId} size="md" decorative />
          <span className={cn("figure text-score font-extrabold", toneOf(s.swing))}>{signedPts(s.swing)}</span>
        </span>
        <span className="mt-2 block text-note font-semibold text-ink">{p?.name ?? s.playerId}</span>
        <span className="figure block text-meta text-secondary">banked {f1(s.you.score)}, rule {f1(s.rule.score)}</span>
        <span className="mt-1 block text-meta text-secondary [overflow-wrap:anywhere]">{nameOf(m.rosterId)}</span>
      </Link>
    </li>
  );
}

export default async function FilmRoomPage({ searchParams }) {
  const sp = await searchParams;
  const [h, data] = await Promise.all([getLeagueHistory(), loadReportCardForApp(one(sp?.week))]);
  const userOf = (rid) => {
    const r = h.rostersById.get(rid);
    return r?.ownerId ? h.usersById.get(r.ownerId) : null;
  };
  const nameOf = (rid) => {
    const u = userOf(rid);
    return u?.teamName || u?.displayName || `Roster ${rid}`;
  };
  const player = (pid) => {
    const p = h.players.get(String(pid));
    return p ? { name: p.fullName ?? p.name, team: p.team } : null;
  };
  const header = (kicker, subtitle) => <PageHeader kicker={kicker} title="Film Room" subtitle={subtitle} />;
  const myName = h.me?.teamName ?? h.me?.displayName;

  if (data.status !== "ok" && data.status !== "too_few") {
    return (
      <div>
        {header(myName)}
        <EmptyState as="h2" icon={<Clapperboard size={28} />} title={data.status === "unavailable" ? "League not loaded" : "No film yet"}>
          {data.status === "unavailable" ? "Sleeper did not answer just now. Try again in a minute." : "The first finished week shows up here on Monday."}
        </EmptyState>
        <Onward from="/report-card" />
      </div>
    );
  }

  const meId = h.me?.rosterId ?? null;
  const asked = Number(one(sp?.team));
  const teamId = data.components?.some((c) => c.rosterId === asked) ? asked : meId;
  const mine = teamId != null && teamId === meId;
  const hrefFor = (week, team = teamId) => `/report-card?week=${week}${team != null && team !== meId ? `&team=${team}` : ""}`;
  const weeks = data.weeks.filter((w) => w.lock && (w.only == null || w.only === teamId)).map((w) => w.week);
  const asOf = etTime(data.asOf);
  const picker = <SeasonLinks className="mb-4" label="Week" seasons={weeks.map((w) => `Week ${w}`)} active={`Week ${data.week}`} hrefFor={(s) => hrefFor(s.split(" ")[1])} />;

  if (data.status === "too_few") {
    return (
      <div>
        {header(myName)}
        {picker}
        <EmptyState as="h2" icon={<Clapperboard size={28} />} title={`No film for week ${data.week}`}>
          There is no official total for that week alone, and too few games were final when its lineups were saved.
        </EmptyState>
        <Onward from="/report-card" />
      </div>
    );
  }

  const v = reportView(data, { teamId, meRosterId: meId });
  const film = v.film;
  return (
    <div>
      {header(teamId != null ? nameOf(teamId) : null)}
      {picker}
      {data.sample && (
        <p className="-mt-1 mb-3">
          <Chip size="sm">Sample league, invented teams and players</Chip>
        </p>
      )}
      {data.requestedUngradable && <p className="-mt-1 mb-3 text-meta text-secondary">No film for that week. Showing week {v.week}.</p>}
      {!mine && meId != null && (
        <p className="-mt-2 mb-2">
          <Link href={hrefFor(v.week, meId)} className="inline-flex min-h-11 items-center text-note font-semibold text-accent-text">Back to your film</Link>
        </p>
      )}
      {v.live && (
        <p className="mb-3 flex gap-1.5 text-meta text-secondary" data-testid="copy-note">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-warn" />
          <span>No official total for week {v.week}: a rough read from {v.live.slots} of {v.live.played} slots.</span>
        </p>
      )}

      {film ? (
        <>
          <Hero film={film} mine={mine} foe={film.foeId != null ? nameOf(film.foeId) : null} />
          {film.slots.length > 0 && (
            <section aria-labelledby="film-title" className="mb-6">
              <SectionHeader id="film-title" title="Game by game" />
              <FilmKey mine={mine} hidden={film.hidden} />
              {mine && film.hidden > 0 && !data.sample && <p className="-mt-1 mb-3 text-note font-semibold text-accent-text">Tap a player to say which game you locked.</p>}
              <ul aria-label="Each starter's games" className="divide-y divide-border overflow-hidden rounded-card bg-surface" data-testid="film-slots">
                {film.slots.map((s) => (
                  <FilmSlot key={`${s.label}-${s.playerId}`} slot={s} player={player(s.playerId)} mine={mine} whose={mine ? "You" : nameOf(teamId)} week={v.week} rosterId={teamId} />
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <Card className="mb-5">
          <p className="text-body text-ink">
            <Link href="/teams" className="font-semibold text-accent-text underline">Pick a team</Link> to see its film first.
          </p>
        </Card>
      )}

      {(v.moments.up || v.moments.down) && (
        <section aria-labelledby="moments-title" className="mb-6">
          <SectionHeader id="moments-title" title="Around the league" />
          <ul className="grid grid-cols-2 gap-2" data-testid="film-moments">
            {v.moments.up && <Moment label="Beat the rule" m={v.moments.up} nameOf={nameOf} player={player} href={hrefFor(v.week, v.moments.up.rosterId)} />}
            {v.moments.down && <Moment label="The rule beat" m={v.moments.down} nameOf={nameOf} player={player} href={hrefFor(v.week, v.moments.down.rosterId)} />}
          </ul>
        </section>
      )}

      {v.ranked && (
        <>
          <SectionHeader title="Against the rule" />
          <Reveal as="ol" aria-label={`Every team against the lock rule, week ${v.week}`} data-testid="report-table" className="divide-y divide-border overflow-hidden rounded-card bg-surface">
            {v.rows.map((r) => (
              <li key={r.rosterId}>
                <Link href={hrefFor(v.week, r.rosterId)} aria-current={r.open ? "true" : undefined} className={cn("flex min-h-14 items-center gap-2.5 px-3 py-2 transition-colors active:bg-surface-2", r.mine && "bg-accent-wash")}>
                  <span className="w-5 shrink-0 text-right figure text-meta font-semibold text-secondary">{r.rank ?? "—"}</span>
                  <TeamAvatar name={nameOf(r.rosterId)} avatarId={userOf(r.rosterId)?.avatarId} teamLogoUrl={userOf(r.rosterId)?.teamLogoUrl} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-note font-semibold text-ink [overflow-wrap:anywhere]">
                      {nameOf(r.rosterId)}
                      {r.mine && <span className="ml-1.5 text-meta font-semibold text-accent-text">You</span>}
                    </span>
                    {r.why ? (
                      <span className="block text-meta text-secondary">{r.why}</span>
                    ) : (
                      <span aria-hidden="true" className="relative mt-1.5 block h-1.5 rounded-full bg-elevated">
                        <span className="absolute inset-y-[-2px] left-1/2 w-px bg-secondary" />
                        <span className={cn("bar-grow absolute inset-y-0 rounded-full", r.edge >= 0 ? "left-1/2 bg-positive" : "right-1/2 bg-negative")} style={{ width: `${r.width}%`, transformOrigin: r.edge >= 0 ? "left" : "right" }} />
                      </span>
                    )}
                    {r.fallback && <span className="mt-1 block text-meta text-warn">No official total: finished slots only</span>}
                  </span>
                  <span className={cn("w-14 shrink-0 text-right figure text-body font-bold", toneOf(r.edge))}>{r.text}</span>
                  <ChevronRight size={16} aria-hidden="true" className="-mr-1 shrink-0 text-faint" />
                </Link>
              </li>
            ))}
          </Reveal>
        </>
      )}

      <Disclosure className="mt-2" summary="How this is worked out">
        <ul className="list-disc space-y-1.5 pl-4">
          <li>
            The lock rule goes game by game with only what was known then: his form up to that night and the games he had
            left. It locks when the score on the table is worth at least as much as holding. It does get told whether he
            would play that night, a small head start.
          </li>
          <li>
            {v.live
              ? `With no official total, points come from the lineups saved during the week${asOf ? ` (${asOf} ET)` : ""}, counting only slots that were final by then and scaled to 7. A team needs ${MIN_SLOTS}.`
              : "Banked is the week's official total from Sleeper's standings, so every team's figure is exact, except where a row says otherwise."}
          </li>
          <li>
            Sleeper never says which game was locked. A game is marked as banked when somebody recorded the lock, or when
            it is the only score that makes the official total add up. Otherwise each game it could be gets a &ldquo;?&rdquo;.
          </li>
          <li>
            Every lock perfect is each starter&apos;s best game. Perfect lineup too is the best lineup the whole roster had.
            Both need hindsight. Each slot is read as its final starter&apos;s for the whole week.
          </li>
          <li>Around the league picks from the games known for sure, so a bigger one can be hidden.</li>
          <li>One week is a small sample. A hold that paid off can still have been the longer shot.</li>
        </ul>
      </Disclosure>
      <Onward from="/report-card" />
    </div>
  );
}

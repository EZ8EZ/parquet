import Link from "next/link";
import {
  Award,
  BookOpen,
  CalendarRange,
  ClipboardCheck,
  Crown,
  Flame,
  GitBranch,
  Handshake,
  Search,
  ShieldQuestion,
  TrendingUp,
  Trophy,
  Umbrella,
  Zap,
} from "lucide-react";
import { getLeagueHistory } from "@/lib/history";
import { ordinal } from "@/lib/derive/describe";
import { loadSeasonRecap } from "@/lib/recap";
import { loadSeasonStories, seasonLabel } from "@/lib/seasonStory";
import { SeasonScene } from "@/components/recap/SeasonScene";
import { Card, Chip, Disclosure, EmptyState, List, ListRow, PageHeader, Tabs } from "@/components/ui";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { photosEnabled } from "@/lib/photos";
import { fmtValue, cn } from "@/lib/ui";
import { Onward } from "@/components/Onward";
export const dynamic = "force-dynamic";
/*
 * SEASON RECAP (D207). One page per season, the same for every reader: the season told as
 * a story, the champion, that season's awards, the final standings, every trade and the
 * traded picks that became players. Everything comes from lib/recap and lib/seasonStory;
 * this page only composes. A recap states what happened, never whether it was a good idea
 * (D6).
 */
const AWARD_ICON = {
  champion: Trophy,
  "regular-season": Crown,
  "most-points": Flame,
  "best-week": Zap,
  sharpest: ClipboardCheck,
  "most-improved": TrendingUp,
  "hard-luck": Umbrella,
  "trade-machine": Handshake,
  "waiver-hawk": Search,
};

/** One award of the season: what it is, who won it, the number behind it. */
function SeasonAward({ a }) {
  const Icon = AWARD_ICON[a.id] ?? Award;
  return (
    <div className="relative overflow-hidden rounded-card bg-surface px-3 py-3">
      <Icon size={44} strokeWidth={1.5} aria-hidden="true" className="absolute -right-1 -top-1 text-accent opacity-[0.16]" />
      <span className="block text-meta font-semibold text-secondary">{a.title}</span>
      <span className="mt-0.5 block text-balance pr-6 text-body font-bold text-ink">{a.name}</span>
      <span className="figure mt-0.5 block text-meta font-semibold text-accent-text">{a.stat}</span>
    </div>
  );
}

/** Where a team's season ended, for the standings row. */
function finishChip(place, playoffTeams) {
  if (place === 1) return <Chip size="sm" tone="accent" icon={Trophy}>Champion</Chip>;
  if (place === 2) return <Chip size="sm" tone="info">Final</Chip>;
  if (place != null && place <= playoffTeams) return <Chip size="sm">{ordinal(place)}</Chip>;
  return null;
}

/** One row of seasons, newest first; the open one is lit. */
function SeasonRow({ stories, active }) {
  if (stories.length < 2) return null;
  return (
    <nav aria-label="Seasons" className="-mx-1 mb-3 flex flex-wrap gap-1.5">
      {stories.map((s) => {
        const on = s.season === active;
        return (
          <Link
            key={s.season}
            href={`/recap?season=${s.season}`}
            aria-current={on ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-control px-3 text-note font-semibold transition-colors",
              on ? "bg-accent-wash text-accent-text ring-1 ring-inset ring-accent-edge" : "bg-surface text-secondary hover:bg-surface-2 hover:text-ink",
            )}
          >
            {s.label}
            {!s.finished && <span className="ml-1 font-normal">so far</span>}
          </Link>
        );
      })}
    </nav>
  );
}

/** The season told as a story (D203, narrated D207): a chapter title and a few paragraphs. */
function StoryCard({ story }) {
  if (!story) return null;
  return (
    <Card className="mb-3" data-testid="season-story">
      <h2 className="mb-1 flex items-center gap-2 text-meta font-semibold text-secondary">
        <BookOpen size={16} aria-hidden="true" />
        {story.finished ? `The story of ${story.label}` : `${story.label} so far`}
      </h2>
      {story.title && <p className="mb-2 text-lede font-bold text-ink">{story.title}</p>}
      <SeasonScene scene={story.scene} />
      {story.paragraphs.map((p, i) => (
        <p key={i} className={cn("text-body text-ink", i > 0 && "mt-2")}>
          {p}
        </p>
      ))}
    </Card>
  );
}

export default async function RecapPage({ searchParams }) {
  const sp = await searchParams;
  const want = typeof sp?.season === "string" ? sp.season : null;
  const h = await getLeagueHistory();
  const stories = await loadSeasonStories(h).catch(() => []);
  const live = want ? stories.find((s) => s.season === want && !s.finished) : null;
  if (live) {
    // The season still being played has a story so far, and nothing else to recap yet.
    return (
      <div>
        <PageHeader kicker="Season recap" title={`The ${live.label} season`} subtitle="Still being played" />
        <SeasonRow stories={stories} active={live.season} />
        <StoryCard story={live} />
        <Onward from="/recap" />
      </div>
    );
  }
  const recap = await loadSeasonRecap(h, { season: want });
  if (!recap) {
    return (
      <div>
        <PageHeader kicker="Season recap" title="No season to recap yet" />
        <EmptyState icon={<ShieldQuestion size={28} />} title="Nothing's finished">
          This league has no completed season on record yet.
        </EmptyState>
      </div>
    );
  }
  const { season, currentSeasonNote, champion, standings, playoffTeams, awards, trades, picksResolved } = recap;
  const isLatest = (stories.find((x) => x.finished)?.season ?? season) === season;

  const tradesPanel = (
    <>
      <h2 className="sr-only">Trades in {seasonLabel(season)}</h2>
      {trades.length === 0 ? (
        <EmptyState icon={<Handshake size={26} />} title="No trades">
          Nobody made a trade in {seasonLabel(season)}.
        </EmptyState>
      ) : (
        <List aria-label={`Trades in ${seasonLabel(season)}`}>
          {trades.map((t) => (
            <li key={t.transactionId}>
              <ListRow
                href={`/deals/${encodeURIComponent(t.transactionId)}`}
                leading={t.week != null ? `wk ${t.week}` : null}
                title={<span className="font-normal text-note">{t.description}</span>}
                meta={t.recorded ? "Recorded by the owners" : null}
              />
            </li>
          ))}
        </List>
      )}
    </>
  );

  const picksPanel = (
    <>
      <h2 className="sr-only">Traded picks that became players</h2>
      {picksResolved.length === 0 ? (
        <EmptyState icon={<GitBranch size={26} />} title="Nothing resolved">
          No traded pick turned into a player during the {season} draft.
        </EmptyState>
      ) : (
        <List aria-label="Traded picks that became players">
          {picksResolved.map((p) => (
            <li key={p.key}>
              <ListRow
                href={`/drafts/${season}`}
                avatar={photosEnabled() ? <PlayerAvatar name={p.playerName} team={p.team} playerId={p.playerId} size="sm" /> : null}
                title={p.playerName}
                meta={`${p.label}${p.position ? ` · ${p.position}` : ""} · ${p.ownerName}`}
              />
            </li>
          ))}
        </List>
      )}
    </>
  );

  return (
    <div>
      <PageHeader
        kicker="Season recap"
        title={`The ${seasonLabel(season)} season`}
        subtitle={isLatest ? "The last season that finished" : "A finished season"}
      />
      <SeasonRow stories={stories} active={season} />
      {currentSeasonNote && isLatest && (
        <Disclosure className="-mt-3 mb-1" summary="Which season this is">
          <p>This recaps the last season that actually finished. {currentSeasonNote}</p>
        </Disclosure>
      )}

      <StoryCard story={stories.find((x) => x.season === season)} />

      {champion && (
        <Card tone="accent" className="mb-3">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-accent-text">
              <Trophy size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-meta font-medium text-secondary">{seasonLabel(season)} champion</p>
              <p className="text-lede font-bold text-ink">{champion.name}</p>
              <p className="mt-0.5 text-note text-muted">
                {champion.runnerUpName
                  ? `Beat ${champion.runnerUpName} in the final${champion.finalScore ? `, ${fmtValue(champion.finalScore.winner)} to ${fmtValue(champion.finalScore.loser)}` : ""}.`
                  : "Took the title."}
                {champion.seed ? ` ${ordinal(champion.seed)} in the regular season.` : ""}
              </p>
            </div>
          </div>
        </Card>
      )}

      {awards.length > 0 && (
        <section aria-labelledby="season-awards" className="mb-4" data-testid="season-awards">
          <h2 id="season-awards" className="mb-2 flex items-center gap-2 text-meta font-semibold text-secondary">
            <Award size={16} aria-hidden="true" />
            {seasonLabel(season)} awards
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {awards.map((a) => (
              <SeasonAward key={a.id} a={a} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="final-standings" className="mb-2">
        <h2 id="final-standings" className="mb-2 flex items-center gap-2 text-meta font-semibold text-secondary">
          <CalendarRange size={16} aria-hidden="true" />
          Final standings
        </h2>
        <List aria-label={`Final standings, ${seasonLabel(season)}`}>
          {standings.map((r) => (
            <li key={r.rosterId}>
              <ListRow
                dense
                leading={r.rank}
                title={r.name}
                badge={finishChip(r.playoffPlace, playoffTeams)}
                meta={`${r.manager ? `${r.manager} · ` : ""}${fmtValue(r.fpts)} points`}
                value={`${r.wins}-${r.losses}${r.ties ? `-${r.ties}` : ""}`}
              />
            </li>
          ))}
        </List>
      </section>

      <Tabs
        className="mt-4"
        label="Season detail"
        items={[
          { id: "trades", label: "Trades", count: trades.length, content: tradesPanel },
          { id: "picks", label: "Picks", count: picksResolved.length, content: picksPanel },
        ]}
      />
      <Onward from="/recap" />
    </div>
  );
}

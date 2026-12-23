import { Fragment } from "react";
import Link from "@/components/ui/Link";
import {
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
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
import { SeasonArt, seasonArt } from "@/components/recap/SeasonArt";
import { SeasonNav, seasonChips } from "@/components/recap/SeasonNav";
import {
  Card,
  Chip,
  Disclosure,
  EmptyState,
  List,
  ListRow,
  PageHeader,
  Tabs,
} from "@/components/ui";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { photosEnabled } from "@/lib/photos";
import { fmtValue, cn } from "@/lib/ui";
import { Onward } from "@/components/Onward";
import { isFocusLocked } from "@/lib/auth/focusServer";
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
      <Icon
        size={44}
        strokeWidth={1.5}
        aria-hidden="true"
        className="absolute -right-1 -top-1 text-accent opacity-[0.16]"
      />
      <span className="block text-meta font-semibold text-secondary">
        {a.title}
      </span>
      <span className="mt-0.5 block text-balance pr-6 text-body font-bold text-ink">
        {a.name}
      </span>
      <span className="figure mt-0.5 block text-meta font-semibold text-accent-text">
        {a.stat}
      </span>
    </div>
  );
}

/** Where a team's season ended, for the standings row. */
function finishChip(place, playoffTeams) {
  if (place === 1)
    return (
      <Chip size="sm" tone="accent" icon={Trophy}>
        Champion
      </Chip>
    );
  if (place === 2)
    return (
      <Chip size="sm" tone="info">
        Final
      </Chip>
    );
  if (place != null && place <= playoffTeams)
    return <Chip size="sm">{ordinal(place)}</Chip>;
  return null;
}

/** How many trades show before the rest fold away (D218): a busy year ran to 34. */
const TRADES_SHOWN = 6;

/**
 * Turn the page (D218): the chapter before and after this one, in the order the seasons happened.
 * `stories` is newest first, so the older chapter is the next index and the newer the one before.
 */
function ChapterNav({ stories, season }) {
  const i = stories.findIndex((s) => s.season === season);
  if (i < 0) return null;
  const older = stories[i + 1];
  const newer = stories[i - 1];
  if (!older && !newer) return null;
  const card = (s, dir) => {
    const Icon = dir === "prev" ? ChevronLeft : ChevronRight;
    return (
      <Link
        href={`/recap?season=${s.season}`}
        className={cn(
          "group flex min-h-16 items-center gap-2 rounded-control bg-surface-2 px-3 py-2.5 transition-colors hover:bg-accent-wash",
          dir === "next" && "col-start-2 flex-row-reverse text-right",
        )}
      >
        <Icon size={18} aria-hidden="true" className="shrink-0 text-faint transition-colors group-hover:text-accent-text" />
        <span className="min-w-0 flex-1">
          <span className="block text-micro font-semibold uppercase tracking-wide text-secondary">
            {dir === "prev" ? "Previous chapter" : s.finished ? "Next chapter" : "Next: so far"}
          </span>
          <span className="block text-note font-semibold text-ink">{s.label}</span>
          {s.title && <span className="line-clamp-2 block text-meta leading-snug text-muted">{s.title}</span>}
        </span>
      </Link>
    );
  };
  return (
    <nav aria-label="Other chapters" className="mt-5 grid grid-cols-2 gap-2 border-t border-border pt-4" data-testid="chapter-nav">
      {older && card(older, "prev")}
      {newer && card(newer, "next")}
    </nav>
  );
}

/**
 * The season told as a story (D203, narrated D207), set for reading (D214): the chapter title
 * as the page's display line, the scene (the drawn art when the season has it, D216), then the
 * paragraphs at a reading size and measure.
 */
function StoryCard({ story, stories }) {
  if (!story) return null;
  return (
    <article
      className="mb-4 rounded-card bg-surface px-4 pb-5 pt-4"
      data-testid="season-story"
    >
      <h2 className="flex items-center gap-2 text-micro font-semibold uppercase tracking-wide text-secondary">
        <BookOpen size={14} aria-hidden="true" />
        {story.finished
          ? `The story of ${story.label}`
          : `${story.label} so far`}
      </h2>
      {story.title && (
        <p className="mt-1.5 text-balance text-display font-bold leading-tight text-ink">
          {story.title}
        </p>
      )}
      {seasonArt(story.season) ? (
        <SeasonArt
          season={story.season}
          label={story.label}
          title={story.title}
        />
      ) : (
        story.scene && (
          <div className="mt-3">
            <SeasonScene scene={story.scene} />
          </div>
        )
      )}
      <div className="mt-3 max-w-[62ch] space-y-3 text-[15px] leading-[1.65] text-ink">
        {story.paragraphs.map((p, i) => (
          <Fragment key={i}>
            {i === story.liveFrom && (
              <p
                className="flex items-center gap-2 pt-1 text-micro font-semibold uppercase tracking-wide text-accent-text"
                aria-hidden="true"
              >
                <span className="h-px flex-1 bg-border" />
                Where it stands
                <span className="h-px flex-1 bg-border" />
              </p>
            )}
            <p className={cn(i === 0 && "text-lede leading-[1.55]")}>{p}</p>
          </Fragment>
        ))}
      </div>
      <ChapterNav stories={stories} season={story.season} />
    </article>
  );
}

/** What a shared recap link unfurls as (D214): the season and its chapter, with its own card. */
export async function generateMetadata({ searchParams }) {
  const sp = await searchParams;
  const want =
    typeof sp?.season === "string" && /^\d{4}$/.test(sp.season)
      ? sp.season
      : null;
  const h = await getLeagueHistory().catch(() => null);
  const stories = h ? await loadSeasonStories(h).catch(() => []) : [];
  const story =
    (want && stories.find((s) => s.season === want)) ||
    stories.find((s) => s.finished);
  if (!story) return { title: "Season recap" };
  const title = `${story.finished ? story.label : `${story.label} so far`}${story.title ? `: ${story.title}` : ""}`;
  const description = story.paragraphs[0]?.split(/(?<=\.)\s/)[0] ?? "";
  const images = [
    {
      url: `/api/og/recap?season=${story.season}`,
      width: 1200,
      height: 630,
      alt: title,
    },
  ];
  return {
    title: `${title} · Season recap`,
    description,
    openGraph: { title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function RecapPage({ searchParams }) {
  const sp = await searchParams;
  const want = typeof sp?.season === "string" ? sp.season : null;
  const h = await getLeagueHistory();
  const stories = await loadSeasonStories(h).catch(() => []);
  const live = want
    ? stories.find((s) => s.season === want && !s.finished)
    : null;
  if (live) {
    // The season still being played has a story so far, and nothing else to recap yet.
    return (
      <div>
        <PageHeader
          kicker="Season recap"
          title={`The ${live.label} season`}
          subtitle="Still being played"
        />
        <SeasonNav
          seasons={seasonChips(h.chain, seasonLabel)}
          active={live.season}
          historyHref="/awards"
        />
        <StoryCard story={live} stories={stories} />
        <Onward from="/recap" />
      </div>
    );
  }
  // D218: the recap is public; deal and draft pages are not, so their rows are not links then
  const [recap, locked] = await Promise.all([loadSeasonRecap(h, { season: want }), isFocusLocked().catch(() => false)]);
  if (!recap) {
    return (
      <div>
        <PageHeader kicker="Season recap" title="No season to recap yet" />
        <EmptyState
          icon={<ShieldQuestion size={28} />}
          title="Nothing's finished"
        >
          This league has no completed season on record yet.
        </EmptyState>
      </div>
    );
  }
  const {
    season,
    champion,
    standings,
    playoffTeams,
    awards,
    trades,
    picksResolved,
  } = recap;
  // The champion has its own card above the grid, so the grid skips the Champion award (D218)
  const gridAwards = champion ? awards.filter((a) => a.id !== "champion") : awards;
  const isLatest =
    (stories.find((x) => x.finished)?.season ?? season) === season;

  const tradeRow = (t) => (
    <li key={t.transactionId}>
      <ListRow
        href={locked ? undefined : `/deals/${encodeURIComponent(t.transactionId)}`}
        leading={t.week != null ? `wk ${t.week}` : null}
        title={<span className="font-normal text-note">{t.description}</span>}
        meta={t.recorded ? "Recorded by the owners" : null}
      />
    </li>
  );

  const tradesPanel = (
    <>
      <h2 className="sr-only">Trades in {seasonLabel(season)}</h2>
      {trades.length === 0 ? (
        <EmptyState icon={<Handshake size={26} />} title="No trades">
          Nobody made a trade in {seasonLabel(season)}.
        </EmptyState>
      ) : (
        <>
          <List aria-label={`Trades in ${seasonLabel(season)}`}>
            {trades.slice(0, TRADES_SHOWN).map(tradeRow)}
          </List>
          {trades.length > TRADES_SHOWN && (
            <Disclosure className="mt-1" bodyClassName="bg-transparent p-0" summary={`Show the other ${trades.length - TRADES_SHOWN} trades`}>
              <List aria-label={`More trades in ${seasonLabel(season)}`}>{trades.slice(TRADES_SHOWN).map(tradeRow)}</List>
            </Disclosure>
          )}
        </>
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
                href={locked ? undefined : `/drafts/${season}`}
                avatar={
                  photosEnabled() ? (
                    <PlayerAvatar
                      name={p.playerName}
                      team={p.team}
                      playerId={p.playerId}
                      size="sm"
                    />
                  ) : null
                }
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
        subtitle={champion ? `Won by ${champion.name}` : isLatest ? "The last season that finished" : "A finished season"}
      />
      <SeasonNav
        seasons={seasonChips(h.chain, seasonLabel)}
        active={season}
        historyHref="/awards"
      />
      <StoryCard story={stories.find((x) => x.season === season)} stories={stories} />

      {champion && (
        <Card tone="accent" className="relative mb-4 overflow-hidden" data-testid="season-champion">
          <Trophy
            size={112}
            strokeWidth={1.25}
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-5 -right-4 text-accent opacity-[0.14]"
          />
          <p className="flex items-center gap-1.5 text-micro font-semibold uppercase tracking-wide text-accent-text">
            <Trophy size={14} aria-hidden="true" />
            {seasonLabel(season)} champion
          </p>
          <p className="mt-1 text-balance text-display font-bold leading-tight text-ink">{champion.name}</p>
          {champion.finalScore && (
            <p className="figure mt-2 flex items-baseline gap-2 text-ink">
              <span className="text-score font-bold">{fmtValue(champion.finalScore.winner)}</span>
              <span className="text-note text-muted">to</span>
              <span className="text-lede font-semibold text-secondary">{fmtValue(champion.finalScore.loser)}</span>
            </p>
          )}
          <p className="mt-1 max-w-[34ch] text-note text-muted">
            {champion.runnerUpName ? `Beat ${champion.runnerUpName} in the final.` : "Took the title."}
            {champion.seed ? ` ${ordinal(champion.seed)} after the regular season.` : ""}
          </p>
        </Card>
      )}

      {gridAwards.length > 0 && (
        <section
          aria-labelledby="season-awards"
          className="mb-4"
          data-testid="season-awards"
        >
          <h2
            id="season-awards"
            className="mb-2 flex items-center gap-2 text-meta font-semibold text-secondary"
          >
            <Award size={16} aria-hidden="true" />
            {seasonLabel(season)} awards
          </h2>
          <div className="grid grid-cols-2 gap-2 [&>*:last-child:nth-child(odd)]:col-span-2">
            {gridAwards.map((a) => (
              <SeasonAward key={a.id} a={a} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="final-standings" className="mb-2">
        <h2
          id="final-standings"
          className="mb-2 flex items-center gap-2 text-meta font-semibold text-secondary"
        >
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
          {
            id: "trades",
            label: "Trades",
            count: trades.length,
            content: tradesPanel,
          },
          {
            id: "picks",
            label: "Picks",
            count: picksResolved.length,
            content: picksPanel,
          },
        ]}
      />
      <Onward from="/recap" />
    </div>
  );
}

/**
 * THE ODDS BOARD, "EZ Bets" in the menu (D145, D148-D151, D163): fair lines on the season futures, this
 * season's champion, No. 1 seed, the last manager to win a title, the first to two and the rookie lottery's No. 1 pick (D197: no playoffs market; D226: the public sees all but first to two). Priced offline by scripts/odds/make-board.mjs into
 * lib/odds/board.data.js; every Monday a job re-prices it onto the data branch, and the page shows
 * the newer of the two (lib/odds/board.js, D164). D187: a Schedule section on the futures side shows who
 * each team has played and has left, and its wins against expected (components/odds/ScheduleBoard.jsx).
 */
import { Disclosure, PageHeader, Tabs } from "@/components/ui";
import { Onward } from "@/components/Onward";
import { OddsMarket } from "@/components/odds/OddsMarket";
import { OddsTicker } from "@/components/odds/OddsTicker";
import { MatchupLines } from "@/components/odds/MatchupLines";
import { ScheduleBoard, SosMethod } from "@/components/odds/ScheduleBoard";
import { sosView } from "@/lib/odds/sos";
import { loadBoard } from "@/lib/odds/board";
import { asOfText, seasonSpan } from "@/lib/odds/share";
import { readLensRosterId } from "@/lib/auth/server";
import { isFocusLocked } from "@/lib/auth/focusServer";

export const metadata = { title: "EZ Bets" };


/**
 * How the weekly lines count each roster's games (D179), with the fit's n, interval and
 * out-of-sample check, and its gaps. Says so plainly when this board does not count them.
 */
function ScheduleMethod({ schedule: s, sigma }) {
  if (!s?.used) {
    return (
      <p data-odds-schedule-method="not-counted">
        <span className="font-semibold text-ink">Games per roster.</span> These lines do not count how many games each roster plays that week{s?.reason ? ` (${s.reason})` : ""}, which matters in lock-in: more games, more chances to bank a big score, and a player with no game banks nothing.
      </p>
    );
  }
  return (
    <p data-odds-schedule-method="counted">
      <span className="font-semibold text-ink">Games per roster.</span> In lock-in a slot banks one score a week from its player&apos;s games, so more games mean more chances at a big one. Each roster&apos;s best seven are valued by the lock engine over their games that week (from Sleeper&apos;s NBA schedule; an injured player only from ESPN&apos;s return date), against the same roster&apos;s average over the weeks left; each team&apos;s weekly level moves by {s.b.toFixed(2)} points per projected point of that gap (95% {s.ci[0].toFixed(2)}-{s.ci[1].toFixed(2)}, n={s.n.toLocaleString("en-US")} team-weeks, 2022-23 to 2025-26{s.fitAvailability === "streak" ? ", fitted with play chances from each player's run of missed games, as past injury dates are not kept" : ""}). Out of sample it cut the error on a team&apos;s week from {s.rmseNone.toFixed(1)} to {s.rmseFit.toFixed(1)} points{Number.isInteger(s.seasonsTested) ? `, in ${s.seasonsHelped} of ${s.seasonsTested} past seasons` : ""}: real, but small beside the {sigma != null ? `${sigma}-point` : "usual"} spread of a team&apos;s week. The games shown under each team are those of the seven players the projection starts. Not counted: knockout games the NBA adds to the schedule after the lines are set, lineup moves during the week, and whether light weeks swing less (the weekly spread stays the same). The futures use the same shift for every week not yet started.
    </p>
  );
}

const TABS = ["games", "futures"];
// D196: weekly game lines are off for now (owner, 7 Dec 2026): the page shows the season futures only.
// The lines are still built and graded (lib/odds/matchups.js); set true to bring the tab back.
const SHOW_WEEKLY_LINES = false;
// D197: "to make the playoffs" is gone; the public sees champion, No. 1 seed and last to win a title,
// and the rest (first to two, the schedule) needs the unlocked view
const HIDDEN_MARKETS = new Set(["playoffs"]);
// D226: the rookie lottery's No. 1 pick is public too
const PUBLIC_MARKETS = new Set(["champion", "top-seed", "last-to-win", "first-pick"]);

export default async function OddsPage({ searchParams }) {
  const [sp, board, me, locked] = await Promise.all([searchParams, loadBoard(), readLensRosterId().catch(() => null), isFocusLocked().catch(() => false)]);
  const m = board.method;
  const roster = m.roster;
  const asked = Array.isArray(sp?.tab) ? sp.tab[0] : sp?.tab;
  const hasSos = !locked && sosView(board.sos) != null;
  const markets = board.markets.filter((mk) => !HIDDEN_MARKETS.has(mk.id) && (!locked || PUBLIC_MARKETS.has(mk.id)));
  const showsFirstToTwo = markets.some((mk) => mk.id === "first-to-two");
  const games = SHOW_WEEKLY_LINES ? board.matchups : null;
  const futures = (
    <div className="space-y-4">
      {/* D219: every posted line, scrolling past like an arena ribbon */}
      <OddsTicker markets={markets} />
      {markets.map((mk) => (
        <OddsMarket key={mk.id} board={board} market={mk} meRosterId={me} showChance={!locked} />
      ))}
      {/* D187: who each team has played and has left; the odds above already play that schedule */}
      {hasSos && <ScheduleBoard sos={board.sos} meRosterId={me} />}
    </div>
  );
  return (
    <div>
      <PageHeader kicker={board.league} title="EZ Bets" subtitle={`${asOfText(board)}. Re-priced every Monday.`} />
      {/* D178: this week's games and the season-long futures as two views, so the default screen is short; the open one stays in ?tab= */}
      {games ? (
        <Tabs
          label="EZ Bets markets"
          variant="segmented"
          param="tab"
          defaultId={TABS.includes(asked) ? asked : "games"}
          items={[
            { id: "games", label: `Week ${board.matchups.week} games`, content: <MatchupLines matchups={board.matchups} meRosterId={me} showChance={!locked} inTab /> },
            { id: "futures", label: "Season futures", content: futures },
          ]}
        />
      ) : (
        futures
      )}
      <Disclosure summary="How these lines are set" className="mt-4" bodyClassName="space-y-2 text-note text-secondary">
        <p>
          <span className="font-semibold text-ink">Champion.</span> {board.sims.toLocaleString("en-US")} simulated seasons. Each team&apos;s weekly score starts from its points per game over the {m.weeksPlayed} weeks played. Early gaps do not shrink measurably (slope {m.carrySlope.toFixed(2)}{m.carrySlopeCi ? `, 95% ${m.carrySlopeCi[0].toFixed(2)}-${m.carrySlopeCi[1].toFixed(2)}` : ""}, n={m.carryN} team-seasons, 2022-23 to 2025-26).
          {roster?.used && (
            <>
              {" "}It also counts each roster&apos;s projected points a week (the lock engine&apos;s player values, best seven in eligible slots), which added a little to points so far on 2022-23 to 2025-26 (×{roster.bPf} points, ×{roster.bR} roster).{" "}
              {roster.availability === "espn" ? "Injured players miss games until ESPN's estimated return date." : "ESPN's injury feed could not be read, so injured players count by their current run of missed games."}
            </>
          )}{" "}
          Each simulated season also draws each team&apos;s true level once (±{m.strengthSd} points a week), and every week adds a {m.weeklySigma}-point spread, the within-team weekly spread of {m.sigmaSeasons ? `${seasonSpan(m.sigmaSeasons[0])} to ${seasonSpan(m.sigmaSeasons.at(-1))}` : "past seasons"} pooled. The rest of the schedule is Sleeper&apos;s; standings by wins, then points; the top 8 play a fixed bracket (1 v 8, 4 v 5, 2 v 7, 3 v 6), one week a round.
        </p>
        {games && (
          <p>
            <span className="font-semibold text-ink">Week {board.matchups.week} games.</span> The same simulated seasons, read for the coming week alone (the first week not yet started, so a run mid-week posts next week&apos;s lines): the moneyline is how often each side wins, the spread is the favourite&apos;s median margin and the total the median combined score, both to the nearest half point. Each week once played is graded on the official standings, not on Sleeper&apos;s re-served past scores: the winner from the change in each team&apos;s record, so how often the favourite won and the Brier score of the chances; whether the favourite covered and the total went over only where the standings give the week&apos;s exact points, otherwise left ungraded.
          </p>
        )}
        {games && <ScheduleMethod schedule={board.matchups.schedule} sigma={m.weeklySigma} />}
        {hasSos && <SosMethod sos={board.sos} sigma={m.weeklySigma} levelSd={m.strengthSd} rosterUsed={!!roster?.used} />}
        <p>
          <span className="font-semibold text-ink">No. 1 seed.</span> The same simulated seasons: the No. 1 seed is the team with the most wins after the regular season (points break ties). Like a real book, a line is posted only when it would price between +10000 and -900 (about 1% to 90%).
        </p>
        <p>
          <span className="font-semibold text-ink">{showsFirstToTwo ? "Last to win a title, and first to two." : "Last to win a title."}</span> Each simulation plays this season as above, then season after season: a team&apos;s title chance rises with its strength, which starts as half this season&apos;s form and half its dynasty value (age-aware) and drifts year to year (persistence {m.rho}). {showsFirstToTwo ? "Both count past titles: last to win is the last manager to win a first title (the four past champions are out of it), and first to two is the first to a second (they need one more, everyone else two)." : "It counts past titles: last to win is the last manager to win a first title (the four past champions are out of it)."}
        </p>
        {markets.some((mk) => mk.id === "first-pick") && (
          <p>
            <span className="font-semibold text-ink">No. 1 pick.</span> The same simulated seasons, to the end of the regular season: the six teams outside the top 8 go into the rookie lottery, worst record first (points break ties), and the first draw is weighted 20/20/20/15/15/10 from the worst up. Each pick&apos;s chance is its team&apos;s chance of missing the playoffs in each spot times that spot&apos;s chance of the first draw. The price goes to whoever holds the pick now (Sleeper&apos;s traded picks), so a team holding several firsts carries their chances added together, and a team that traded its first away is not listed for it. The draw itself happens after week 20, outside the app.
          </p>
        )}
        <p>
          <span className="font-semibold text-ink">From chances to prices.</span> Fair prices: each price says the simulation&apos;s chance, with no house margin, rounded to the nearest usual sportsbook step. A team that never won in the simulations gets the longest step.
        </p>
        {board.pastChampions?.length > 0 && <p>Past champions: {board.pastChampions.map((c) => `${seasonSpan(c.season)} ${c.team ?? "former manager"}`).join(", ")}.</p>}
        <p className="text-muted">For fun among league-mates. No wagers are taken.</p>
      </Disclosure>
      <Onward from="/odds" />
    </div>
  );
}

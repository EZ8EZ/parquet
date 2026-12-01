/**
 * THE ODDS BOARD (D145, D148-D151): fair lines on four futures markets, this season's champion,
 * No. 1 seed, playoffs and the last manager to win a title. Priced offline by scripts/odds/make-board.mjs into
 * lib/odds/board.data.js and only rendered here, so the lines move when the owner asks for a
 * re-price, not on every visit.
 */
import { Disclosure, PageHeader } from "@/components/ui";
import { Onward } from "@/components/Onward";
import { OddsMarket } from "@/components/odds/OddsMarket";
import { ODDS_BOARD } from "@/lib/odds/board.data";
import { asOfText } from "@/lib/odds/share";
import { readLensRosterId } from "@/lib/auth/server";

export const metadata = { title: "Odds board" };


export default async function OddsPage() {
  const board = ODDS_BOARD;
  const me = await readLensRosterId().catch(() => null);
  const m = board.method;
  const roster = m.roster;
  return (
    <div>
      <PageHeader kicker={board.league} title="Odds board" subtitle={`${asOfText(board)}. Re-priced on request.`} />
      <div className="space-y-4">
        {board.markets.map((mk) => (
          <OddsMarket key={mk.id} board={board} market={mk} meRosterId={me} />
        ))}
      </div>
      <Disclosure summary="How these lines are set" className="mt-4" bodyClassName="space-y-2 text-note text-secondary">
        <p>
          <span className="font-semibold text-ink">Champion.</span> {board.sims.toLocaleString("en-US")} simulated seasons. Each team&apos;s weekly score starts from its points per game over the {m.weeksPlayed} weeks played. Early gaps do not shrink measurably (slope {m.carrySlope.toFixed(2)}{m.carrySlopeCi ? `, 95% ${m.carrySlopeCi[0].toFixed(2)}-${m.carrySlopeCi[1].toFixed(2)}` : ""}, n={m.carryN} team-seasons, 2022-2025).
          {roster?.used && (
            <>
              {" "}It also counts each roster&apos;s projected points a week (the lock engine&apos;s player values, best seven in eligible slots), which added a little to points so far on 2022-2025 (×{roster.bPf} points, ×{roster.bR} roster).{" "}
              {roster.availability === "espn" ? "Injured players miss games until ESPN's estimated return date." : "ESPN's injury feed could not be read, so injured players count by their current run of missed games."}
            </>
          )}{" "}
          Each simulated season also draws each team&apos;s true level once (±{m.strengthSd} points a week), and every week adds a {m.weeklySigma}-point spread, the within-team weekly spread of {m.sigmaSeasons ? `${m.sigmaSeasons[0]}-${m.sigmaSeasons.at(-1)}` : "past seasons"} pooled. The rest of the schedule is Sleeper&apos;s; standings by wins, then points; the top 8 play a fixed bracket (1 v 8, 4 v 5, 2 v 7, 3 v 6), one week a round.
        </p>
        <p>
          <span className="font-semibold text-ink">No. 1 seed and playoffs.</span> The same simulated seasons: the No. 1 seed is the team with the most wins after the regular season (points break ties); the playoffs are the top 8. Champion and No. 1 seed list the top 10.
        </p>
        <p>
          <span className="font-semibold text-ink">Last to win a title, and first to two.</span> Each simulation plays this season as above, then season after season: a team&apos;s title chance rises with its strength, which starts as half this season&apos;s form and half its dynasty value (age-aware) and drifts year to year (persistence {m.rho}). Last to win counts all 14 teams from this season on; the last one to win a title takes it. First to two counts past titles, so the four past champions need one more and everyone else two.
        </p>
        <p>
          <span className="font-semibold text-ink">From chances to prices.</span> Fair prices: each price says the simulation&apos;s chance, with no house margin, rounded to the nearest usual sportsbook step. A team that never won in the simulations gets the longest step.
        </p>
        {board.pastChampions?.length > 0 && <p>Past champions: {board.pastChampions.map((c) => `${c.season} ${c.team ?? "former manager"}`).join(", ")}.</p>}
        <p className="text-muted">For fun among league-mates. No wagers are taken.</p>
      </Disclosure>
      <Onward from="/odds" />
    </div>
  );
}

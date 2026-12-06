import { Check, ChevronRight, X } from "lucide-react";
import { Chip, Sheet } from "@/components/ui";
import { cn } from "@/lib/ui";
import { sosView } from "@/lib/odds/sos";

/**
 * WHO YOU'VE PLAYED, WHO'S LEFT on EZ Bets (D187): one row per team with its schedule rank so far
 * and left (#1 the hardest, by the model's level of each opponent, each game counted) and its wins
 * against expected; a row opens the team's games, results where the official standings settle
 * them, and the opponents still to come, ×2 where they meet twice. The odds already play this
 * schedule; this only shows it. Server component; the sheet is the client part.
 */
const TONE = { ahead: "text-positive", behind: "text-negative", level: "text-ink" };
const COLS = "w-12 shrink-0 text-right";

function Result({ g }) {
  if (!g.r) {
    return (
      <span className="figure text-meta text-muted">
        <span aria-hidden="true">?</span>
        <span className="sr-only">result not settled by the standings</span>
      </span>
    );
  }
  const won = g.r === "W";
  return (
    <span className="inline-flex items-center gap-2">
      {g.pf != null && (
        <span className="figure text-meta text-secondary">
          {g.pf}–{g.pa}
        </span>
      )}
      <Chip size="sm" tone={won ? "positive" : "negative"} icon={won ? Check : X}>
        {g.r}
      </Chip>
    </span>
  );
}

function TeamSheet({ row, n }) {
  const tiles = [
    { label: "Faced", value: `#${row.played.rank}`, sub: `opp. ${row.played.avg.toFixed(1)} a wk`, sr: `schedule faced rank ${row.played.rank} of ${n}` },
    { label: "Left", value: row.left.rank ? `#${row.left.rank}` : "–", sub: row.left.n ? `opp. ${row.left.avg.toFixed(1)} a wk` : "no games left", sr: row.left.rank ? `schedule left rank ${row.left.rank} of ${n}` : "no games left" },
    { label: "W vs exp", value: row.vsExpText, sub: `${row.wins} vs ${row.expWins.toFixed(1)}${row.winsSd != null ? ` ±${row.winsSd.toFixed(1)}` : ""}`, tone: TONE[row.tone], sr: `wins against expected ${row.vsExpText}` },
  ];
  return (
    <div className="space-y-4 pb-2" data-sos-sheet={row.rosterId}>
      <div className="grid grid-cols-3 gap-2">
        {tiles.map((t) => (
          <div key={t.label} className="min-w-0 rounded-control bg-surface-2 p-2.5">
            <span className="block text-meta text-secondary">{t.label}</span>
            <span className={cn("block figure text-lede font-bold", t.tone ?? "text-ink")}>
              <span className="sr-only">{t.sr}: </span>
              {t.value}
            </span>
            <span className="block text-micro text-muted">{t.sub}</span>
          </div>
        ))}
      </div>
      <div>
        <h3 className="text-note font-semibold text-ink">
          Faced <span className="font-normal text-secondary">· {row.playedGames.length} games</span>
        </h3>
        <ul className="mt-1.5 divide-y divide-border rounded-control bg-surface-2 px-3" data-sos-played="">
          {row.playedGames.map((g) => (
            <li key={g.w} className="flex items-center gap-3 py-2 text-note">
              <span className="w-7 shrink-0 figure text-meta text-muted">W{g.w}</span>
              <span className="min-w-0 flex-1">
                <span className="text-secondary">vs </span>
                <span className="font-semibold text-ink">{g.oppTeam}</span>
                {g.again.length > 0 && <span className="block text-micro text-muted">again {g.again.map((w) => `W${w}`).join(", ")}</span>}
              </span>
              <span className="shrink-0">
                <Result g={g} />
              </span>
            </li>
          ))}
        </ul>
      </div>
      {row.leftOpps.length > 0 && (
        <div>
          <h3 className="text-note font-semibold text-ink">
            Left <span className="font-normal text-secondary">· {row.left.n} games, {row.leftOpps.length} teams</span>
          </h3>
          <ul className="mt-1.5 divide-y divide-border rounded-control bg-surface-2 px-3" data-sos-left="">
            {row.leftOpps.map((o) => (
              <li key={o.opp} className="flex items-center gap-3 py-2 text-note" data-sos-twice={o.weeks.length > 1 ? "" : undefined}>
                <span className="min-w-0 flex-1">
                  <span className="font-semibold text-ink">{o.oppTeam}</span>
                  {o.weeks.length > 1 && (
                    <span className="ml-1.5 rounded-full bg-elevated px-1.5 text-micro font-semibold text-ink">
                      ×{o.weeks.length}
                      <span className="sr-only"> meetings left</span>
                    </span>
                  )}
                  <span className="block text-micro text-muted">{o.weeks.map((w) => `W${w}`).join(" · ")}</span>
                </span>
                {o.oppRank != null && (
                  <span className="shrink-0 text-right">
                    <span className="block figure text-note font-semibold text-ink">
                      <span className="sr-only">strength rank </span>#{o.oppRank}
                    </span>
                    <span className="block text-micro text-muted">strength</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ScheduleBoard({ sos, meRosterId = null }) {
  const v = sosView(sos, meRosterId);
  if (!v) return null;
  const weeksLeft = v.regEnd - v.through;
  return (
    <section className="rounded-card bg-surface p-4" aria-labelledby="odds-schedule" data-odds-sos="">
      <h2 id="odds-schedule" className="scroll-mt-20 text-lede font-bold text-ink">
        Schedule
      </h2>
      <p className="text-meta text-secondary">
        The odds already play Sleeper&apos;s real schedule for the {weeksLeft} weeks left. Ranks: #1 is the hardest, by the model&apos;s strength of each opponent. Wins vs expected is the record minus the wins the model expected against the teams faced: the luck in the record so far.
      </p>
      <div aria-hidden="true" className="mt-3 flex items-end gap-2 pb-1 pr-6 text-micro text-muted">
        <span className="min-w-0 flex-1">Team</span>
        <span className={COLS}>Faced</span>
        <span className={COLS}>Left</span>
        <span className={cn(COLS, "w-14")}>W vs exp</span>
      </div>
      <ul className="divide-y divide-border border-t border-border">
        {v.rows.map((r) => (
          <li key={r.rosterId} data-sos-row={r.rosterId} data-mine={r.mine ? "" : undefined}>
            <Sheet
              triggerHint="Show details"
              title={r.team}
              subtitle={`${r.record} · ${r.wins} ${r.wins === 1 ? "win" : "wins"}, ${r.expWins.toFixed(1)} expected · strength #${r.muRank} of ${v.n}`}
              triggerClassName={cn("-mx-2 rounded-control px-2", r.mine && "bg-accent-wash")}
              trigger={
                <span className="flex min-h-12 items-center gap-2 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="text-body font-semibold text-ink">{r.team}</span>
                    {r.mine && <> <span className="ml-0.5 text-micro font-semibold text-accent-text">you</span></>}
                    <span className="block figure text-meta text-secondary"><span className="sr-only">, </span>{r.record}</span>
                  </span>
                  <span className={cn(COLS, "figure text-note font-semibold text-ink")}>
                    <span className="sr-only">, faced </span>#{r.played.rank}
                  </span>
                  <span className={cn(COLS, "figure text-note font-semibold text-ink")}>
                    <span className="sr-only">, left </span>
                    {r.left.rank ? `#${r.left.rank}` : "–"}
                  </span>
                  <span className={cn(COLS, "w-14 figure text-body font-bold", TONE[r.tone])}>
                    <span className="sr-only">, wins vs expected </span>
                    {r.vsExpText}
                  </span>
                  <ChevronRight size={16} aria-hidden="true" className="w-4 shrink-0 text-faint" />
                </span>
              }
            >
              <TeamSheet row={r} n={v.n} />
            </Sheet>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The method note for "How these lines are set": the measure, its n, how results are read, and the caveats. */
export function SosMethod({ sos, sigma, levelSd, rosterUsed = false }) {
  const v = sosView(sos);
  if (!v) return null;
  const spans = Array.isArray(sos.spans) ? sos.spans : [];
  const games = spans.reduce((t, s) => t + s.games, 0);
  const settled = spans.reduce((t, s) => t + s.settled, 0);
  return (
    <p data-odds-sos-method="">
      <span className="font-semibold text-ink">Schedule.</span> A team&apos;s strength is the model&apos;s weekly level for it (points per game so far{rosterUsed ? ", with its roster's projected points" : ""}, as the futures use it; league average {v.leagueMean.toFixed(1)}). A schedule is the average strength of its opponents, each game counted, so a team met twice counts twice: weeks 1-{v.through} faced, weeks {v.fromWeek}-{v.regEnd} left (the week in play counts as left, as in the futures). Ranks run #1 (hardest) to #{v.n}. Expected wins add the model&apos;s chance of beating each opponent faced: each side&apos;s score a normal draw with spread {v.sd.toFixed(1)}{sigma != null && levelSd != null ? ` (the ${sigma}-point weekly spread and the ±${levelSd} uncertainty of a team's level together, as one simulated game)` : ""}; the ± beside it is the ordinary spread of wins around that, so over {v.through} games a gap of a win or so is common. Results come from the official standings, never Sleeper&apos;s re-served scores (D146, D159): consecutive standings copies bracket spans of weeks, and a game counts as settled when every way of splitting a span&apos;s wins gives it the same winner{games ? ` (${settled} of ${games} games settled; a score is shown only for a one-week span)` : ""}. Not counted: strength is today&apos;s, so an opponent who has since traded up or down is rated as they are now, and a team never meets itself, which makes a strong team&apos;s schedule read slightly easier.
    </p>
  );
}

import { TeamLogo } from "@/components/TeamLogo";
import { cn } from "@/lib/ui";
import { SLOT_STATES, fmt, slotStateKey } from "@/lib/lockin/view";
import { matchupFor } from "@/lib/lockin/matchups";
import { StateIcon } from "./StateIcon";

const COLS = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4", 5: "grid-cols-5" };

/** One game: a played one leads with his score, one to come leads with who it is against. */
function Game({ night, cell, game, matchup }) {
  const next = cell.kind === "upcoming" || cell.kind === "live";
  const slot = cell.kind === "banked";
  return (
    <li className={cn("flex min-w-0 flex-col items-center rounded-control px-1 pb-2 pt-2 text-center", next ? "bg-elevated" : "bg-surface-2", slot && "ring-1 ring-inset ring-accent")} data-week-game={cell.kind}>
      <span className={cn("text-meta", night.today ? "font-semibold text-ink" : "text-secondary")}>{night.today ? "Today" : night.day}</span>
      <span className="mt-1.5 flex h-8 items-center justify-center" aria-hidden="true">
        {next ? <TeamLogo team={cell.text} size="md" decorative /> : <span className={cn("figure text-lede font-bold leading-none", cell.kind === "banked" ? "text-ink" : "text-muted")}>{cell.text || "\u2013"}</span>}
      </span>
      <span className={cn("mt-1.5 whitespace-nowrap text-meta leading-tight", next ? "font-semibold text-ink" : "text-secondary")} aria-hidden="true">
        {game.away ? "at" : "vs"} {game.opponent ?? "?"}
      </span>
      {next && matchup && <span className="figure mt-0.5 whitespace-nowrap text-micro leading-tight text-secondary">{matchup.short}</span>}
      <span className="sr-only">{cell.sr}</span>
      {(slot || cell.kind === "live") && <span className="mt-0.5 text-micro font-semibold leading-tight text-accent-text" aria-hidden={slot}>{slot ? "in slot" : "playing"}</span>}
    </li>
  );
}

/** A player's week in one look (D267): what he has scored and who he still faces. `grid` is playerWeekGrid() output. */
export function WeekGames({ card, grid }) {
  const row = grid.rows[0];
  const key = card.lockState ? slotStateKey({ playerId: card.playerId, lockState: card.lockState.state, lockStateReason: card.lockState.reason }) : null;
  const n = grid.nights.length;
  const ahead = new Map((card.gamesAhead || []).map((g) => [g.date, g.matchup]));
  return (
    <section aria-label={`${card.name}'s games this week`} data-week-games>
      <div className="flex items-center justify-between gap-3 text-note">
        <h3 className="font-semibold text-ink">{card.gamesLeft ? `${card.gamesLeft} ${card.gamesLeft === 1 ? "game" : "games"} left` : "No games left"}</h3>
        {key && key !== "yet" && (
          <span className="inline-flex min-w-0 items-center gap-1 text-right text-secondary">
            <StateIcon state={key} /> {card.banked != null && <span className="figure font-semibold text-ink">{fmt(card.banked)}</span>} {SLOT_STATES[key].label}
          </span>
        )}
      </div>
      {n > 0 && (
        <ul className={cn("mt-2 grid gap-1.5", COLS[Math.min(5, n)])}>
          {grid.nights.map((night, i) => (
            <Game key={night.date} night={night} cell={row.cells[i]} game={card.weekGames[i]} matchup={matchupFor(ahead.get(night.date), card.forecast?.mean)} />
          ))}
        </ul>
      )}
    </section>
  );
}

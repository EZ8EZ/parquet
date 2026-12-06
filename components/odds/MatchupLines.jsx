import { cn } from "@/lib/ui";
import { matchupsView } from "@/lib/odds/matchups";

/**
 * This week's games on EZ Bets (D175): each head-to-head with a fair moneyline per side, the
 * spread and the total, and how last week's lines did. The chance column, like the futures,
 * needs the password (showChance). D179: under each team, its starter games that week and what
 * the schedule adds or takes; the caption says whether the lines count them.
 */
export function MatchupLines({ matchups, meRosterId = null, showChance = true }) {
  const v = matchupsView(matchups);
  if (!v) return null;
  return (
    <section className="rounded-card bg-surface p-4" aria-labelledby="odds-games" data-odds-games={matchups.week}>
      <h2 id="odds-games" className="text-lede font-bold text-ink">
        {v.title}
      </h2>
      <p className="text-meta text-secondary" data-odds-schedule={v.scheduleUsed ? "counted" : "not-counted"}>
        Every head-to-head this week: moneyline, spread and total, priced before the first game{v.scheduleUsed ? ", counting each roster's games." : ". Games per roster not counted."}
      </p>
      <ul className="mt-3 space-y-2">
        {v.games.map((g) => {
          const mine = g.a.rosterId === meRosterId || g.b.rosterId === meRosterId;
          return (
            <li key={`${g.a.rosterId}-${g.b.rosterId}`} data-odds-game="" className={cn("rounded-control border border-border px-3 py-2", mine && "border-accent-edge bg-accent-wash")}>
              <table className="w-full text-note">
                <caption className="sr-only">
                  {g.a.team} against {g.b.team}: moneylines{showChance ? ", the model's chance" : ""}, spread {g.spreadText}, total {g.totalText}                </caption>
                <thead className="sr-only">
                  <tr>
                    <th scope="col">Team</th>
                    {showChance && <th scope="col">Chance</th>}
                    <th scope="col">Moneyline</th>
                  </tr>
                </thead>
                <tbody>
                  {[g.a, g.b].map((s) => (
                    <tr key={s.rosterId}>
                      <td className="py-0.5 align-top">
                        <span className={cn("font-semibold", s.favourite ? "text-ink" : "text-secondary")}>{s.team}</span>
                        {s.rosterId === meRosterId && <span className="ml-1.5 text-micro font-semibold text-accent-text">you</span>}
                        {s.schedule && (
                          <span className="block text-meta text-muted" data-odds-side-games={s.games}>
                            {s.schedule.map((part, i) => (
                              <span key={part} className="whitespace-nowrap">
                                {i > 0 && " · "}
                                {part}
                              </span>
                            ))}
                          </span>
                        )}
                      </td>
                      {showChance && <td className="w-12 py-0.5 pl-2 text-right align-top figure text-muted">{s.pct}%</td>}
                      <td className={cn("w-16 py-0.5 pl-3 text-right align-top figure text-body font-bold", s.ml.startsWith("-") ? "text-accent-text" : "text-ink")}>{s.ml}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1 flex flex-wrap gap-x-3 text-micro text-muted">
                <span>
                  Spread <span className="figure font-semibold text-secondary">{g.spreadText}</span>
                </span>
                <span>
                  Total <span className="figure font-semibold text-secondary">{g.totalText}</span>
                </span>
              </p>
            </li>
          );
        })}
      </ul>
      {(v.last || v.season) && (
        <div className="mt-3 space-y-1 text-micro text-muted" data-odds-record="">
          {v.last && <p>{v.last}</p>}
          {v.season && <p>{v.season}</p>}
        </div>
      )}
    </section>
  );
}

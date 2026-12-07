/**
 * A TRADED PICK'S ODDS AT THE TRADE (D210). The draft in season S is ordered by season S-1, so a
 * pick's chances depend on when it moved:
 *  - before season S-1 began, or for a later draft: the base rate (6 of 14 teams miss the playoffs);
 *  - during season S-1's regular season: the replay after the weeks finished by then;
 *  - after it (playoffs, or the offseason before the draft): the final standings, exact.
 * Pure: reads lib/draft/lotteryOdds.data.js.
 */
import { LOTTERY_ODDS } from "./lotteryOdds.data.js";

const BASE = { lottery: 6 / 14, first: 1 / 14 };

/**
 * pick: { season, round, originalRoster }; at: { season (the league season the trade was in), week }.
 * -> { kind: "future" | "preseason" | "replay" | "final", lottery, first, weeks? } or null when the
 * season's replay is not written (a season in progress).
 */
export function pickOddsAt(pick, at, table = LOTTERY_ODDS) {
  const S = Number(pick?.season);
  const Y = Number(at?.season);
  if (!Number.isFinite(S) || !Number.isFinite(Y) || Y > S) return null;
  const O = S - 1;
  if (Y < O) return { kind: "future", ...BASE };
  if (Y === O && (Number(at.week) || 1) <= 1) return { kind: "preseason", ...BASE };
  const t = table.seasons?.[String(O)];
  if (!t) return null;
  const R = t.regularWeeks;
  const k = Y === S ? R : Math.min(R, Number(at.week) - 1);
  const row = t.weeks[k]?.find((x) => x[0] === Number(pick.originalRoster));
  if (!row) return null;
  return { kind: k >= R ? "final" : "replay", lottery: row[1], first: row[2], weeks: k };
}

const pct = (p) => (p > 0 && p < 0.005 ? "<1%" : p > 0.995 && p < 1 ? ">99%" : `${Math.round(p * 100)}%`);

/** One line for the pick's row: "At the trade: 38% lottery, 7% at 1.01 (after week 9)". */
export function pickOddsText(pick, at, table = LOTTERY_ODDS) {
  const o = pickOddsAt(pick, at, table);
  if (!o) return null;
  const top = `${pick.round}.01`;
  if (o.kind === "final") return o.lottery ? `At the trade: a lottery pick, ${pct(o.first)} at ${top}` : "At the trade: a playoff team's pick, no lottery chance";
  const when = o.kind === "replay" ? ` (after week ${o.weeks})` : o.kind === "future" ? " (base rate, a later season)" : " (base rate, before the season)";
  return `At the trade: ${pct(o.lottery)} lottery, ${pct(o.first)} at ${top}${when}`;
}

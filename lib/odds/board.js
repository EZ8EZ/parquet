/**
 * The odds board the page shows (D164): the newest board the weekly re-price job keeps on the
 * data branch, or the board bundled with the app when that one is missing, malformed or older.
 * The job (.github/workflows/reprice-odds.yml) re-simulates every Monday after the week closes,
 * so lines move without a deploy; a bad file can never reach the page, because it must pass
 * `validBoard` here as well as in the job.
 */
import { ODDS_BOARD } from "./board.data.js";
import { matchupsProblem } from "./matchups.js";
import { sosProblem } from "./sos.js";

export const MARKET_IDS = Object.freeze(["champion", "top-seed", "playoffs", "last-to-win", "first-to-two", "first-pick"]);
const BOARD_URL = process.env.PARQUET_ODDS_BOARD_URL || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/odds/board.json";

const isNum = (x) => typeof x === "number" && Number.isFinite(x);

/** Why a board is unusable, or null when it is a well-formed board. Pure. */
export function boardProblem(b) {
  if (!b || typeof b !== "object") return "not an object";
  if (!/^\d{4}$/.test(String(b.season ?? ""))) return "season";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.asOf ?? ""))) return "asOf";
  if (b.builtAt != null && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(String(b.builtAt))) return "builtAt";
  if (!Number.isInteger(b.afterWeek) || b.afterWeek < 0) return "afterWeek";
  if (!Number.isInteger(b.sims) || b.sims < 1000) return "sims";
  if (!b.method || typeof b.method !== "object") return "method";
  if (!Array.isArray(b.markets) || b.markets.map((m) => m?.id).join() !== MARKET_IDS.join()) return "markets";
  for (const m of b.markets) {
    if (typeof m.title !== "string" || !m.title) return `${m.id}: title`;
    if (!Array.isArray(m.rows) || m.rows.length < 2) return `${m.id}: rows`;
    for (const r of m.rows) {
      if (typeof r.team !== "string" || !isNum(r.rosterId)) return `${m.id}: row team`;
      if (!isNum(r.fair) || r.fair < 0 || r.fair > 1) return `${m.id}: row chance`;
      if (!/^[+-]\d+$/.test(String(r.odds ?? ""))) return `${m.id}: row odds`;
      if (typeof r.offered !== "boolean") return `${m.id}: row offered`;
      if (m.twoWay && !/^[+-]\d+$/.test(String(r.no ?? ""))) return `${m.id}: row no`;
      // D227: which picks a No. 1 pick row holds, when not just its own
      if (r.note != null && (typeof r.note !== "string" || !r.note)) return `${m.id}: row note`;
    }
  }
  // one winner each: the chances of a one-winner market add to 1
  for (const id of ["champion", "top-seed", "last-to-win", "first-to-two", "first-pick"]) {
    const sum = b.markets.find((m) => m.id === id).rows.reduce((s, r) => s + r.fair, 0);
    if (Math.abs(sum - 1) > 0.02) return `${id}: chances add to ${sum.toFixed(3)}`;
  }
  // optional sections: boards before D175 / D187 have neither
  return matchupsProblem(b.matchups) ?? sosProblem(b.sos);
}

export const validBoard = (b) => boardProblem(b) === null;

/**
 * The board to show: the kept one when it is valid and at least as new as the bundled one. Pure.
 * Two boards of the same day go by `builtAt` (D179; a board without one counts as the earlier),
 * so a board built after the morning's kept copy is not hidden behind it until the next re-price.
 */
export function pickBoard(kept, bundled = ODDS_BOARD) {
  if (!validBoard(kept)) return bundled;
  if (kept.season !== bundled.season) return kept.season > bundled.season ? kept : bundled;
  if (kept.asOf !== bundled.asOf) return kept.asOf > bundled.asOf ? kept : bundled;
  return (kept.builtAt ?? "") >= (bundled.builtAt ?? "") ? kept : bundled;
}

/** The board for the page; never throws. Cached 15 minutes. */
export async function loadBoard() {
  try {
    const res = await fetch(BOARD_URL, { signal: AbortSignal.timeout(5_000), next: { revalidate: 900 } });
    return pickBoard(res.ok ? await res.json() : null);
  } catch {
    return ODDS_BOARD;
  }
}

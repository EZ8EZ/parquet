/**
 * The Numbers tab's data (D166, beta): the newest copy the daily job keeps on the data branch
 * (numbers/latest.json), or the copy bundled with the app when that one is missing, malformed or
 * older. Same pattern as the odds board (lib/odds/board.js, D164). Never throws.
 */
import { NUMBERS } from "./numbers.data.js";

const URL_ = process.env.PARQUET_NUMBERS_URL || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/numbers/latest.json";
const isNum = (x) => typeof x === "number" && Number.isFinite(x);

/** Why a numbers file is unusable, or null when it is well formed. Pure. */
export function numbersProblem(d) {
  if (!d || typeof d !== "object") return "not an object";
  if (!/^\d{4}$/.test(String(d.season ?? ""))) return "season";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.asOf ?? ""))) return "asOf";
  if (!Array.isArray(d.weeks) || !d.weeks.length || !d.weeks.every(Number.isInteger)) return "weeks";
  if (!Array.isArray(d.teams) || d.teams.length < 2 || !d.teams.every((t) => isNum(t.rosterId) && typeof t.team === "string")) return "teams";
  if (!Array.isArray(d.players) || d.players.length < 20) return "players";
  const n = d.weeks.length;
  for (const p of d.players) {
    if (typeof p.pid !== "string" || typeof p.name !== "string" || !isNum(p.rosterId)) return "player id";
    if (!Array.isArray(p.bank) || p.bank.length !== n || !p.bank.every(isNum)) return `player bank: ${p.name}`;
    if (!Array.isArray(p.games) || p.games.length !== n) return `player games: ${p.name}`;
    if (!isNum(p.r3) || !Array.isArray(p.pos)) return `player r3: ${p.name}`;
  }
  if (!Array.isArray(d.teamWeeks) || d.teamWeeks.length !== d.teams.length || !d.teamWeeks.every((t) => Array.isArray(t.totals) && t.totals.length === n && t.totals.every(isNum))) return "teamWeeks";
  return null;
}

export const validNumbers = (d) => numbersProblem(d) === null;

/** The kept copy when it is valid and at least as new as the bundled one. Pure. */
export function pickNumbers(kept, bundled = NUMBERS) {
  if (!validNumbers(kept)) return bundled;
  if (kept.season !== bundled.season) return kept.season > bundled.season ? kept : bundled;
  return kept.asOf >= bundled.asOf ? kept : bundled;
}

/** The data for the page; cached 15 minutes; never throws. */
export async function loadNumbers() {
  try {
    const res = await fetch(URL_, { signal: AbortSignal.timeout(5_000), next: { revalidate: 900 } });
    return pickNumbers(res.ok ? await res.json() : null);
  } catch {
    return NUMBERS;
  }
}

/**
 * The trade page's daily file (D269): numbers/trade.json on the data branch, written by the Numbers job.
 * Null when it is missing, malformed, for another season or more than three days old; the page then says
 * so. Never throws.
 */
import { providerName } from "../providers/index.js";
import { fixtureShape } from "./shapeFixture.js";
import { shapeProblem } from "./shape.js";

const URL_ = process.env.PARQUET_TRADE_URL || "https://raw.githubusercontent.com/EZ8EZ/parquet/data/numbers/trade.json";

const MAX_AGE_MS = 4 * 864e5; // from the start of its day

/** @param {import('../history.js').LeagueHistory} h */
export async function loadShape(h) {
  if (providerName() === "fixture") return fixtureShape(h);
  try {
    const res = await fetch(URL_, { signal: AbortSignal.timeout(5_000), next: { revalidate: 900 } });
    const file = res.ok ? await res.json() : null;
    return shapeProblem(file) === null && file.season === String(h.currentLeague.season) && Date.now() - Date.parse(file.asOf) < MAX_AGE_MS ? file : null;
  } catch {
    return null;
  }
}

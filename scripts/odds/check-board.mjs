/**
 * The weekly re-price job's gate (D164): exits 1, publishing nothing, unless the board file is
 * well formed by the same rule the page applies (lib/odds/board.js).
 *   node scripts/odds/check-board.mjs <board.json>
 */
import fs from "node:fs";
import { boardProblem } from "../../lib/odds/board.js";

const file = process.argv[2];
const board = JSON.parse(fs.readFileSync(file, "utf8"));
const problem = boardProblem(board);
if (problem) {
  console.error(`board rejected: ${problem}`);
  process.exit(1);
}
console.log(`board ok: ${board.season} after week ${board.afterWeek}, as of ${board.asOf}, ${board.markets.map((m) => `${m.id} ${m.rows.filter((r) => r.offered).length}`).join(", ")}`);

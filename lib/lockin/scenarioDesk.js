/**
 * Live scenarios (D253), the server half: one board's figures under a list of lock-state
 * assumptions, small enough to send to the client. Always the engine's own numbers (the endpoint
 * builds the same desk the page would), so what the controls show and what the page shows after
 * "Keep" cannot disagree.
 */
import { callRows } from "./matchupView.js";
import { scenarioKey } from "./scenario.js";

const fin = (x) => typeof x === "number" && Number.isFinite(x);

/**
 * -> { key, win, mine, theirs, base: { win, mine, theirs }, calls: [{ playerId, name, slotLabel, slotIndex, x, win }] }
 * or null without a win chance. `base` is the board with no assumptions; `win` on a call is
 * winCompare's view (lock and hold, each with the rest of the plan kept).
 */
export function scenarioOf(desk, list = desk?.assumptions?.list ?? []) {
  const w = desk?.winProb;
  if (desk?.status !== "in_season" || !fin(w?.now)) return null;
  const now = { win: w.now, mine: w.mine?.mean ?? null, theirs: w.theirs?.mean ?? null };
  const b = desk.assumptions?.list?.length ? w.baseline : null;
  return {
    key: scenarioKey(list),
    ...now,
    base: b && fin(b.p) ? { win: b.p, mine: b.mine ?? null, theirs: b.theirs ?? null } : now,
    calls: callRows(desk)
      .filter((r) => r.kind !== "start" && r.win)
      .map((r) => ({ playerId: r.playerId, name: r.name, slotLabel: r.slotLabel ?? null, slotIndex: r.slotIndex ?? null, x: r.xText ?? null, win: r.win })),
  };
}

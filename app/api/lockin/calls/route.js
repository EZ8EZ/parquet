import { NextResponse } from "next/server";
import { loadLockDesk } from "@/lib/lockin/source";
import { callSnapshot } from "@/lib/lockin/callLog";

export const dynamic = "force-dynamic";

/**
 * D171: one roster's current lock calls as plain data, for the snapshot job's call log and
 * deadline alerts (scripts/lockin/calls-and-alerts.mjs). The same calls the lock board shows
 * (which sharing mode leaves open), from the same memoised board, so a read costs no extra
 * Sleeper requests when the board is warm. GET ?roster=<id>.
 */
export async function GET(req) {
  const roster = Number(new URL(req.url).searchParams.get("roster"));
  if (!Number.isInteger(roster) || roster < 1 || roster > 64) return NextResponse.json({ error: "roster must be a team number" }, { status: 400 });
  try {
    const snap = callSnapshot(await loadLockDesk({ rosterId: roster }));
    return NextResponse.json(snap ?? { at: new Date().toISOString(), calls: null }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "the board could not be built" }, { status: 503 });
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { forgetDesks, loadLockDesk } from "@/lib/lockin/source";
import { resolveReport } from "@/lib/lockin/shareLock";
import { writeSharedLock } from "@/lib/lockin/sharedLocks";
import { describeDbError } from "@/lib/db";

export const dynamic = "force-dynamic";

const Body = z.object({
  rosterId: z.coerce.number().int().min(1).max(64),
  side: z.enum(["mine", "theirs"]),
  slot: z.coerce.number().int().min(0).max(29),
  state: z.enum(["locked", "clear"]),
});

/**
 * D195: share a lock mark with every viewer. POST { rosterId (the viewer's team), side, slot,
 * state: "locked" | "clear" }. The slot is resolved against the live board, never taken from
 * the request: the player, his team and the score come from Sleeper's data, and a lock is
 * stored only for a finished score above 0. -> { shared: true } | { shared: false, reason }.
 * A mark that cannot be shared (no score yet, no database, a database error) still answers 200
 * with shared: false and the reason: the client sends it in the background and its own mark
 * already holds, so a failed share is logged here rather than raised in the viewer's console.
 */
export async function POST(req) {
  let body;
  try {
    body = Body.parse(await req.json());
  } catch {
    return NextResponse.json({ shared: false, reason: "bad_request" }, { status: 400 });
  }
  let desk;
  try {
    desk = await loadLockDesk({ rosterId: body.rosterId });
  } catch {
    return NextResponse.json({ shared: false, reason: "board_unavailable" });
  }
  const r = resolveReport(desk, body);
  if (r.error) return NextResponse.json({ shared: false, reason: r.error });
  try {
    const out = await writeSharedLock({ key: r.key, state: r.state, score: r.score, reportedBy: body.rosterId });
    if (out.shared) forgetDesks();
    return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const f = describeDbError(err);
    console.error(`[shared-locks] write failed (code=${f.code ?? "none"}): ${f.message}`);
    return NextResponse.json({ shared: false, reason: "database_error", code: f.code ?? null });
  }
}

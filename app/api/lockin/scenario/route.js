import { NextResponse } from "next/server";
import { z } from "zod";
import { loadLockDesk } from "@/lib/lockin/source";
import { scenarioOf } from "@/lib/lockin/scenarioDesk";
import { parseAssume } from "@/lib/lockin/assume";

export const dynamic = "force-dynamic";

const Query = z.object({
  roster: z.coerce.number().int().min(1).max(64),
  assume: z.string().max(240).default(""),
});

/**
 * D253: one roster's win chance, projections and open calls under a list of lock-state assumptions.
 * GET ?roster=1&assume=m3L,t5L30.5 -> scenarioOf(desk) | { error }. Read-only, and the same engine
 * and the same checks as the page's own ?assume=, so it shows nothing the lock board does not.
 */
export async function GET(req) {
  const q = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  const headers = { "Cache-Control": "no-store" };
  // D254: nothing here depends on who asks, and the client names the board it is comparing with (v),
  // so the CDN answers a repeat without running the engine
  const kept = { "Cache-Control": "public, max-age=0, s-maxage=300" };
  if (!q.success) return NextResponse.json({ error: "bad_request" }, { status: 400, headers });
  try {
    const desk = await loadLockDesk({ rosterId: q.data.roster, assumeParam: q.data.assume });
    const s = scenarioOf(desk, parseAssume(q.data.assume).list);
    return s ? NextResponse.json(s, { headers: kept }) : NextResponse.json({ error: "no_win_chance" }, { status: 404, headers });
  } catch (err) {
    console.error(`[scenario] ${err?.message ?? err}`);
    return NextResponse.json({ error: "board_unavailable" }, { status: 503, headers });
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { activeLeagueId } from "@/lib/providers";
import { readSharedLocks } from "@/lib/lockin/sharedLocks";

export const dynamic = "force-dynamic";

const Query = z.object({ season: z.coerce.string().regex(/^\d{4}$/), week: z.coerce.number().int().min(1).max(30) });

/**
 * D254: this league's shared lock reports for one week, which every viewer's board already shows.
 * For the snapshot job, which builds the owner's calls away from this server. Kept ten minutes at the CDN.
 * GET ?season=2026&week=10 -> { entries: [{ leagueId, season, week, rosterId, playerId, score, source }] }
 */
export async function GET(req) {
  const q = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return NextResponse.json({ error: "bad_request" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const entries = await readSharedLocks(activeLeagueId(), q.data.season, q.data.week);
  return NextResponse.json({ entries }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=600" } });
}

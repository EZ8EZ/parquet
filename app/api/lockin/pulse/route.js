import { NextResponse } from "next/server";
import { loadPulse } from "@/lib/lockin/source";

export const dynamic = "force-dynamic";

/**
 * D256: what has moved in the league this minute (lib/lockin/pulse.js). The same answer for everyone,
 * kept at the CDN, so open phones ask this instead of rebuilding their boards on a timer.
 * GET -> { week, games, rosters }
 */
export async function GET() {
  try {
    return NextResponse.json(await loadPulse(), { headers: { "Cache-Control": "public, max-age=0, s-maxage=50, stale-while-revalidate=10" } });
  } catch (err) {
    console.error(`[pulse] ${err?.message ?? err}`);
    // kept briefly too, so a Sleeper outage does not send every phone through to the server
    return NextResponse.json({ error: "unavailable" }, { status: 200, headers: { "Cache-Control": "public, max-age=0, s-maxage=30" } });
  }
}

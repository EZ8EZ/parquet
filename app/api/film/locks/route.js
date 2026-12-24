import { NextResponse } from "next/server";
import { z } from "zod";
import { describeDbError } from "@/lib/db";
import { filmReport } from "@/lib/reportcard/film";
import { loadReportCardForApp } from "@/lib/reportcard/source";
import { writeSharedLock } from "@/lib/lockin/sharedLocks";

export const dynamic = "force-dynamic";

const Body = z.object({
  week: z.number().int().min(1).max(30),
  rosterId: z.number().int().min(1).max(64),
  playerId: z.string().min(1).max(24),
  score: z.number().min(0).max(200).nullable(),
});

/**
 * D261: which game a manager banked in a finished week. POST { week, rosterId, playerId, score |
 * null (take it back) }. The slot and its possible scores come from the graded week, never from the
 * request, and a score that cannot fit the official total is refused. Same open trust as the board's
 * lock reports (D195). -> { saved: true } | { saved: false, reason }.
 */
export async function POST(req) {
  let body;
  try {
    body = Body.parse(await req.json());
  } catch {
    return NextResponse.json({ saved: false, reason: "bad_request" }, { status: 400 });
  }
  const no = (reason) => NextResponse.json({ saved: false, reason }, { headers: { "Cache-Control": "no-store" } });
  const data = await loadReportCardForApp(body.week).catch(() => null);
  if (data?.status !== "ok" || data.week !== body.week) return no("no_week");
  if (data.sample) return no("sample");
  const team = data.components.find((c) => c.rosterId === body.rosterId);
  if (!Number.isFinite(team?.ladder.banked)) return no("no_official");
  const slot = team.film.find((s) => s.playerId === body.playerId);
  const r = filmReport(slot, body.score);
  if (r.error) return no(r.error);
  try {
    const key = { leagueId: String(data.leagueId), season: String(data.season), week: body.week, rosterId: body.rosterId, playerId: body.playerId };
    const out = await writeSharedLock({ key, state: r.state, score: r.score, reportedBy: body.rosterId });
    return out.shared ? NextResponse.json({ saved: true }, { headers: { "Cache-Control": "no-store" } }) : no(out.reason);
  } catch (err) {
    const f = describeDbError(err);
    console.error(`[film-locks] write failed (code=${f.code ?? "none"}): ${f.message}`);
    return no("database_error");
  }
}

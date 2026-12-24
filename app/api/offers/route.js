import { NextResponse } from "next/server";
import { LENS_COOKIE, parseLens } from "@/lib/auth/entry";
import { FULL_ACCESS_COOKIE, PREVIEW_COOKIE, accessView } from "@/lib/auth/focus";
import { activeLeagueId } from "@/lib/providers";
import { AnswerBody, OfferBody, RemoveBody, answerOffer, removeOffer, saveOffer } from "@/lib/trade/offers";
export const dynamic = "force-dynamic";

const refuse = (error, status) => NextResponse.json({ error }, { status });

/** D274: offers are private, so every method needs the password's cookie, and touches only the picked team's own. */
const handler = (schema, run) => async (req) => {
  if (!(await accessView(req.cookies.get(FULL_ACCESS_COOKIE)?.value, req.cookies.get(PREVIEW_COOKIE)?.value)).full) return refuse("locked", 401);
  const rosterId = parseLens(req.cookies.get(LENS_COOKIE)?.value);
  if (rosterId == null) return refuse("pick a team first", 400);
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return refuse("invalid body", 400);
  let leagueId;
  try {
    leagueId = String(activeLeagueId());
  } catch {
    return refuse("no league", 503);
  }
  const done = await run({ leagueId, rosterId, ...body.data });
  if (done === null) return refuse("not saved", 503);
  if (done === 0) return refuse("no such offer", 404);
  return NextResponse.json(typeof done === "object" ? { offer: done } : { ok: true });
};

export const POST = handler(OfferBody, saveOffer);
export const PATCH = handler(AnswerBody, answerOffer);
export const DELETE = handler(RemoveBody, removeOffer);

import { after } from "next/server";
import { LENS_COOKIE, parseLens } from "@/lib/auth/entry";
import { activeLeagueId } from "@/lib/providers";
import { createThrottle, isBot, pageKey } from "@/lib/usage/summary";
import { recordView } from "@/lib/usage/store";
import { cleanEvent, platformOf } from "@/lib/usage/activity";
import { recordEvent } from "@/lib/usage/events";

export const dynamic = "force-dynamic";

const throttle = createThrottle({ limit: 60, windowMs: 60_000 });
const NO_CONTENT = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

/**
 * D223: count one page view. The page beacon (components/PageBeacon.jsx) posts
 * { p: pathname, s: ran-from-home-screen } as text/plain with navigator.sendBeacon. Always 204:
 * a beacon has no reader, so a dropped hit (bot, cross-site, throttled, bad body, no database)
 * is silent here and the store logs its own errors. The write runs after the response.
 * Stored: league, page, the team cookie, home-screen flag, a coarse platform (D242), time. Not
 * stored: IP, the user agent itself.
 * D242: the same beacon carries events, { e: kind, d: detail }, for the kinds in
 * lib/usage/activity.js EVENT_KINDS; anything else is dropped.
 */
export async function POST(req) {
  if (req.headers.get("sec-fetch-site") === "cross-site") return NO_CONTENT();
  if (isBot(req.headers.get("user-agent"))) return NO_CONTENT();
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip");
  if (!throttle(ip)) return NO_CONTENT();
  let body;
  try {
    const text = await req.text();
    if (text.length > 512) return NO_CONTENT();
    body = JSON.parse(text);
  } catch {
    return NO_CONTENT();
  }
  const rosterId = parseLens(req.cookies.get(LENS_COOKIE)?.value);
  let leagueId;
  try {
    leagueId = activeLeagueId();
  } catch {
    return NO_CONTENT();
  }
  if (body?.e != null) {
    const ev = cleanEvent(body.e, body.d);
    if (ev) after(() => recordEvent({ leagueId, rosterId, ...ev }));
    return NO_CONTENT();
  }
  const path = pageKey(body?.p);
  if (!path || path.startsWith("/api")) return NO_CONTENT();
  const platform = platformOf(req.headers.get("user-agent"));
  after(() => recordView({ leagueId, path, rosterId, standalone: body?.s === true, platform }));
  return NO_CONTENT();
}

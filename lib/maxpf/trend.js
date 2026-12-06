/**
 * One roster's season true max PF rank across seasons (D185), for the "You across seasons" strip on
 * /max-pf. Keyed by roster id, as the record is: a roster that changed managers stays one roster,
 * and each season says whether the manager then was the manager now (the record's `owners`).
 */
import { maxPfSeason, maxPfSeasons } from "./index.js";
import { TRUE_MAX_PF } from "./trueMaxPf.data.js";

/** 3 -> "#3" (the compact rank sign, DESIGN.md principle 5); null stays null. */
export const rankLabel = (n) => (n == null || !Number.isFinite(Number(n)) ? null : `#${Number(n)}`);

/**
 * A rank change between two seasons, as places climbed: { places, sign, label, spoken }. places > 0
 * is a climb ("▲3", "up 3 places"), < 0 a drop ("▼2"), 0 the same ("="). Null when either rank is
 * unknown.
 */
export function rankChange(from, to) {
  if (from == null || to == null) return null;
  const places = from - to;
  const n = Math.abs(places);
  if (!places) return { places, sign: "same", label: "=", spoken: "same rank" };
  return places > 0
    ? { places, sign: "up", label: `▲${n}`, spoken: `up ${n} place${n > 1 ? "s" : ""}` }
    : { places, sign: "down", label: `▼${n}`, spoken: `down ${n} place${n > 1 ? "s" : ""}` };
}

/** "2022" -> "22-23" (the strip's short season label). */
export const shortSeason = (season) => (/^\d{4}$/.test(String(season)) ? `${String(season).slice(2)}-${String((Number(season) + 1) % 100).padStart(2, "0")}` : String(season ?? ""));

/**
 * The roster's rank by regular-season true max in every season of the record, oldest first:
 * [{ season, short, rank, of, trueMax, weeks, regularWeeks, partial, team, managerChanged }].
 * The newest season is `partial` while it holds fewer weeks than its regular season. A season the
 * roster is missing from has rank null. Null when rosterId is null.
 */
export function rosterTrend(rosterId, data = TRUE_MAX_PF) {
  if (rosterId == null) return null;
  const rid = Number(rosterId);
  const seasons = maxPfSeasons(data).slice().reverse();
  const current = seasons.at(-1);
  const nowOwner = data.seasons[current]?.owners?.[rid] ?? null;
  let prevRank = null;
  return seasons.map((season) => {
    const t = maxPfSeason(season, { data });
    const row = t?.rows.find((r) => r.rosterId === rid) ?? null;
    const owner = data.seasons[season]?.owners?.[rid] ?? null;
    const rank = row?.rank ?? null;
    const change = rankChange(prevRank, rank);
    prevRank = rank;
    return {
      season,
      short: shortSeason(season),
      rank,
      change,
      of: t?.rows.length ?? 0,
      trueMax: row?.trueMax ?? null,
      weeks: t?.weeks ?? 0,
      regularWeeks: t?.regularWeeks ?? null,
      partial: season === current && t != null && t.weeks < t.regularWeeks,
      team: row?.team ?? null,
      managerChanged: owner != null && nowOwner != null && owner !== nowOwner,
    };
  });
}

/** "#9 → #7 → #4 → #3" (unknown seasons print "–"). */
export const trendLine = (trend) => (trend || []).map((s) => rankLabel(s.rank) ?? "–").join(" → ");

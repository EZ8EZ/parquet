/**
 * What the public /max-pf page shows (D182, D185), pure: season first (the season asked for, or the
 * newest, ranked by regular-season true max), the viewer's rank across seasons, then the week grid
 * and the week's rows, open when a week is asked for. The page only renders it.
 */
import { maxPfSeason, maxPfSeasons, maxPfWeek, maxPfWeeks } from "./index.js";
import { rosterTrend, trendLine } from "./trend.js";

const one = (v) => (Array.isArray(v) ? v[0] : v) ?? null;
export const maxPfHref = (season, week) => `/max-pf?season=${season}${week != null ? `&week=${week}` : ""}`;

/** "2026" -> "2026-27". */
export function seasonLabel(season) {
  const s = String(season ?? "");
  return /^\d{4}$/.test(s) ? `${s}-${String((Number(s) + 1) % 100).padStart(2, "0")}` : s;
}

/** "2026-11-30" -> "Nov 30, 2026"; null stays null. */
export function dateLabel(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso ?? ""))) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${d}, ${y}`;
}

/**
 * data: the record; sp: the page's search params ({ season, week }); lensRosterId: the viewer's
 * roster (the my-roster cookie), or null; liveActual (rosterId -> official season points through
 * the record's last week) for the season in play, or null. The viewer's row is marked by roster id
 * in every season, as the record keys it (D185), not by the person who manages it now.
 */
export function maxPfView(data, sp = {}, { lensRosterId = null, liveActual = null } = {}) {
  const seasons = maxPfSeasons(data); // newest first
  const current = seasons[0];
  const asked = String(one(sp.season) ?? "");
  const season = seasons.includes(asked) ? asked : current;
  const { regular, after } = maxPfWeeks(season, data);
  const all = [...regular, ...after];
  const askedWeek = Number(one(sp.week));
  const week = all.includes(askedWeek) ? askedWeek : (all.at(-1) ?? null);
  const totals = maxPfSeason(season, { data, liveActual: season === current ? liveActual : null, gamesPlayed: season === current && liveActual ? regular.length : null });
  const known = lensRosterId != null && data.seasons[current]?.owners?.[lensRosterId] != null;
  const meRosterId = known ? Number(lensRosterId) : null;
  const trend = rosterTrend(meRosterId, data);
  const genesis = data.genesis ?? seasons.at(-1);
  const curWeeks = data.seasons[current]?.weeks || {};
  return {
    genesis,
    genesisLabel: seasonLabel(genesis),
    n: { seasons: seasons.length, weeks: Object.values(data.seasons).reduce((t, d) => t + Object.keys(d.weeks).length, 0) },
    // weeks of the season in play whose banked values are unknown (no standings copy either side)
    unknownBanked: Object.entries(curWeeks).filter(([, rows]) => rows.some((r) => r[3] == null)).map(([w]) => Number(w)).sort((a, b) => a - b),
    currentLabel: seasonLabel(current),
    builtAt: data.builtAt,
    season,
    seasonLabel: seasonLabel(season),
    isCurrent: season === current,
    seasonPicks: seasons.map((s) => ({ label: seasonLabel(s), href: maxPfHref(s), on: s === season })),
    weekPicks: {
      regular: regular.map((w) => ({ label: String(w), href: maxPfHref(season, w), on: w === week })),
      after: after.map((w) => ({ label: String(w), href: maxPfHref(season, w), on: w === week })),
    },
    totals,
    week: week == null ? null : maxPfWeek(season, week, data),
    // the week grid sits below the season view, closed unless a week was asked for
    weeksOpen: one(sp.week) != null && all.includes(askedWeek),
    meRosterId,
    trend,
    trendLine: trend ? trendLine(trend) : null,
  };
}

/**
 * ESPN's public NBA injuries feed: every currently injured player with ESPN's status and an
 * estimated return date. Live only (no history). `parseEspnInjuries` is pure; the fetch is a
 * thin wrapper around it.
 *
 *   https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries
 *   { timestamp, injuries: [{ displayName: team, injuries: [{ status, date, athlete, details }] }] }
 *
 * status is ESPN's own word ("Out", "Day-To-Day", "Suspension", ...), not the league's report
 * status; returnDate is ESPN's estimate (YYYY-MM-DD), not an official date.
 */
import { TEAM_ABBR } from "./officialReport.js";
import { buildNameIndex } from "./names.js";

export const ESPN_INJURIES_URL = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries";

/** ESPN team abbreviations that differ from Sleeper's. */
const ESPN_ABBR = Object.freeze({ GS: "GSW", NY: "NYK", NO: "NOP", SA: "SAS", UTAH: "UTA", WSH: "WAS", PHO: "PHX", BRK: "BKN" });

function teamAbbr(team, fallbackName) {
  if (team?.displayName && TEAM_ABBR[team.displayName]) return TEAM_ABBR[team.displayName];
  if (team?.abbreviation) return ESPN_ABBR[team.abbreviation] || team.abbreviation;
  return TEAM_ABBR[fallbackName] || null;
}

const isoDay = (s) => (typeof s === "string" && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

/**
 * Normalize a feed payload. `players` (Sleeper /players/nba object) or a prebuilt `index`
 * (names.js buildNameIndex) adds sleeperId; without either, sleeperId is null.
 * Returns [{ name, team, status, returnDate, type, detail, side, updatedAt, comment,
 *            espnId, sleeperId }], in feed order.
 */
export function parseEspnInjuries(json, { players, index } = {}) {
  const idx = index || (players ? buildNameIndex(players) : null);
  const out = [];
  for (const group of json?.injuries || []) {
    for (const inj of group?.injuries || []) {
      const a = inj?.athlete || {};
      const name = a.displayName || [a.firstName, a.lastName].filter(Boolean).join(" ") || null;
      if (!name) continue;
      const team = teamAbbr(a.team, group.displayName);
      const d = inj.details || {};
      const m = idx ? idx.match(name, team) : null;
      out.push({
        name,
        team,
        status: inj.status || null,
        returnDate: isoDay(d.returnDate),
        type: d.type || null,
        detail: d.detail || null,
        side: d.side || null,
        updatedAt: inj.date || null,
        comment: inj.shortComment || null,
        espnId: inj.id != null ? String(inj.id) : null,
        sleeperId: m?.id ?? null,
      });
    }
  }
  return out;
}

/** Fetch and parse the live feed. `fetchImpl` is injectable for tests. */
export async function fetchEspnInjuries({ players, index, fetchImpl = globalThis.fetch, signal } = {}) {
  const res = await fetchImpl(ESPN_INJURIES_URL, { signal, headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`ESPN injuries: HTTP ${res.status}`);
  const json = await res.json();
  return { fetchedAt: json?.timestamp || null, injuries: parseEspnInjuries(json, { players, index }) };
}

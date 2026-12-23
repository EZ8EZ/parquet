/**
 * WHAT PEOPLE DO (D242): the pure half of the usage page's activity and trade sections. The rows come
 * from lib/usage/events.js; nothing here touches the database or the network.
 *
 * Kept: league, the team picked on the device (the lens cookie), what was done, when, and for page
 * views a coarse platform. Not kept: IP, the user agent itself, names typed anywhere.
 */

/** The event kinds the beacon accepts, with how the usage page names them. Anything else is dropped. */
export const EVENT_KINDS = Object.freeze({
  guide_open: "Opened the guide",
  guide_done: "Finished the guide",
  guide_try: "Played the practice call",
  whatif_open: "Opened What if",
  whatif_preset: "Used a What if preset",
  whatif_apply: "Applied a What if",
  lock_mark: "Marked a lock",
  board_tab: "Switched lock board tab",
  board_swipe: "Swiped between tabs",
  deck_open: "Opened a player card",
  call_open: "Unfolded a call",
  call_rail: "Jumped to a call",
  scenario_fork: "Flipped their unknown scores",
  lock_undo: "Took back a lock",
});

/** Detail is a short machine label (a tab id, a preset id); anything longer or odd is dropped. */
export function cleanEvent(e, d) {
  if (typeof e !== "string" || !Object.hasOwn(EVENT_KINDS, e)) return null;
  const detail = typeof d === "string" && /^[a-z0-9_-]{1,32}$/i.test(d) ? d : null;
  return { kind: e, detail };
}

/** A coarse platform from a user agent. The agent string itself is never stored. */
export function platformOf(ua) {
  const s = String(ua || "");
  if (/iPhone|iPod/.test(s)) return "iphone";
  if (/iPad/.test(s) || (/Macintosh/.test(s) && /Mobile\//.test(s))) return "ipad";
  if (/Android/.test(s)) return "android";
  if (/Windows|Macintosh|Linux|CrOS/.test(s)) return "desktop";
  return s ? "other" : null;
}

export const PLATFORM_LABEL = Object.freeze({ iphone: "iPhone", ipad: "iPad", android: "Android", desktop: "Desktop", other: "Other" });

/**
 * The other team in a priced package: the roster holding most of the players asked for, never the
 * asker. rosters: [{ rosterId, players: string[] }]. Null when no asked-for player is rostered.
 */
export function partnerOf(getPlayerIds, rosters, self = null) {
  const want = new Set(getPlayerIds || []);
  let best = null;
  let bestN = 0;
  for (const r of rosters || []) {
    if (r.rosterId === self) continue;
    const n = (r.players || []).filter((p) => want.has(p)).length;
    if (n > bestN) {
      best = r.rosterId;
      bestN = n;
    }
  }
  return best;
}

/** One side of an evaluation, as stored: [{ kind, label, value }] (values rounded). */
export function sideForLog(side) {
  return (side?.assets || []).slice(0, 12).map((a) => ({ kind: String(a.kind ?? ""), label: String(a.label ?? "").slice(0, 60), value: Math.round(Number(a.value) || 0) }));
}

/** Events per kind, with distinct teams, most used first. rows: [{ kind, rosterId }]. */
export function summarizeEvents(rows) {
  const by = new Map();
  for (const r of rows || []) {
    if (!Object.hasOwn(EVENT_KINDS, r.kind)) continue;
    const e = by.get(r.kind) ?? { kind: r.kind, label: EVENT_KINDS[r.kind], count: 0, teams: new Set() };
    e.count += 1;
    if (r.rosterId != null) e.teams.add(r.rosterId);
    by.set(r.kind, e);
  }
  return [...by.values()].map((e) => ({ ...e, teams: e.teams.size })).sort((a, b) => b.teams - a.teams || b.count - a.count);
}

/** Distinct teams per platform from page views. rows: [{ platform, rosterId }]. */
export function summarizePlatforms(rows) {
  const by = new Map();
  for (const r of rows || []) {
    if (!r.platform) continue;
    const s = by.get(r.platform) ?? { platform: r.platform, label: PLATFORM_LABEL[r.platform] ?? r.platform, views: 0, teams: new Set() };
    s.views += 1;
    if (r.rosterId != null) s.teams.add(r.rosterId);
    by.set(r.platform, s);
  }
  return [...by.values()].map((s) => ({ ...s, teams: s.teams.size })).sort((a, b) => b.teams - a.teams || b.views - a.views);
}

/**
 * Teams new to the app in the last 7 days (first view in the window falls inside the last week) and
 * teams that came back on 2+ different days. rows: [{ rosterId, at }].
 */
export function summarizeRetention(rows, { now = Date.now(), dayOf = (d) => new Date(d).toISOString().slice(0, 10) } = {}) {
  const first = new Map();
  const days = new Map();
  for (const r of rows || []) {
    if (r.rosterId == null) continue;
    const t = new Date(r.at).getTime();
    if (!first.has(r.rosterId) || t < first.get(r.rosterId)) first.set(r.rosterId, t);
    const s = days.get(r.rosterId) ?? new Set();
    s.add(dayOf(r.at));
    days.set(r.rosterId, s);
  }
  const weekAgo = now - 7 * 86_400_000;
  return {
    newThisWeek: [...first.values()].filter((t) => t >= weekAgo).length,
    returning: [...days.values()].filter((s) => s.size >= 2).length,
  };
}

/**
 * The trade attempts, newest first, plus who is asked about most. rows: [{ rosterId, partnerId, give,
 * get, giveTotal, getTotal, direction, at }]. Same package from the same team counts once in targets.
 */
export function summarizeTrades(rows) {
  const list = [...(rows || [])].sort((a, b) => new Date(b.at) - new Date(a.at));
  const asked = new Map();
  const seen = new Set();
  for (const r of list) {
    const key = `${r.rosterId}|${(r.give || []).map((a) => a.label).sort().join(",")}|${(r.get || []).map((a) => a.label).sort().join(",")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const a of r.get || []) {
      if (a.kind !== "player") continue;
      const t = asked.get(a.label) ?? { label: a.label, times: 0, teams: new Set() };
      t.times += 1;
      if (r.rosterId != null) t.teams.add(r.rosterId);
      asked.set(a.label, t);
    }
  }
  const targets = [...asked.values()].map((t) => ({ ...t, teams: t.teams.size })).sort((a, b) => b.teams - a.teams || b.times - a.times);
  return { attempts: list, distinct: seen.size, teams: new Set(list.map((r) => r.rosterId).filter((x) => x != null)).size, targets };
}

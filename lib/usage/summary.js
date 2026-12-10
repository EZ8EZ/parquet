/**
 * USAGE, MEASURED (D223): the pure half. Turns stored page views into the few numbers the
 * product is judged by: how many teams open the app, on which days, which pages they use,
 * and how many run it from the home screen (the precondition for push alerts, roadmap item 2).
 *
 * Privacy: a row holds the league, the page, the team picked on that device (parquet_roster),
 * whether the app ran from the home screen, and the time. No name, IP, user agent or device id
 * is stored, and nothing is set on the visitor's device. Dependency-free so the beacon route
 * and the tests share it.
 */
import { PUBLIC_PAGES } from "../publicPages.js";

const TZ = "America/New_York"; // NBA nights, so days are Eastern
const MAX_PATH = 60;
const ID_LIKE = /^(\d+|[0-9a-f]{8,}|[A-Za-z0-9_-]{16,})$/;
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|vercel-screenshot|headless|lighthouse|curl|wget|python|node-fetch|axios/i;

const ALIASES = new Map(PUBLIC_PAGES.flatMap((p) => (p.also ?? []).map((a) => [a, p.href])));

/**
 * The page a path counts as: public aliases folded into their page ("/lockin" -> "/"), ids
 * replaced by ":id" so a player or manager page is one row, and anything odd dropped (null).
 * @param {unknown} raw
 * @returns {string|null}
 */
export function pageKey(raw) {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.length > 300) return null;
  const path = raw.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (!/^[\w\-/.]*$/.test(path) || path.includes("..")) return null;
  const parts = path.split("/").filter(Boolean).slice(0, 3).map((s) => (ID_LIKE.test(s) ? ":id" : s));
  const key = parts.length ? `/${parts.join("/")}` : "/";
  if (key.length > MAX_PATH) return null;
  for (const [alias, href] of ALIASES) if (key === alias || key.startsWith(`${alias}/`)) return href;
  return key;
}

/** Whether a user agent is a crawler, link preview or script (not counted, never stored). */
export function isBot(ua) {
  return typeof ua !== "string" || ua.length === 0 || BOT.test(ua);
}

/** "2026-12-09"-style Eastern date of a timestamp. */
export function easternDay(at) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(at));
}

/**
 * A small per-instance throttle so a loop or a scripted client cannot fill the table: at most
 * `limit` hits per key per `windowMs`. The key (an IP) lives in memory only, never stored.
 */
export function createThrottle({ limit = 60, windowMs = 60_000, maxKeys = 5_000 } = {}) {
  const seen = new Map();
  return (key, now = Date.now()) => {
    const k = String(key || "?");
    const slot = seen.get(k);
    if (!slot || now - slot.start >= windowMs) {
      if (seen.size >= maxKeys) seen.clear();
      seen.set(k, { start: now, n: 1 });
      return true;
    }
    slot.n += 1;
    return slot.n <= limit;
  };
}

/**
 * @typedef {{ path: string, rosterId: number|null, standalone: boolean, at: Date|string }} ViewRow
 * @typedef {{ day: string, views: number, teams: number }} DayRow
 * @typedef {{ path: string, views: number, teams: number }} PageRow
 * @typedef {{ rosterId: number, views: number, days: number, lastDay: string, standalone: boolean }} TeamRow
 */

/**
 * The usage read over the last `days` Eastern days ending today.
 * @param {ViewRow[]} rows
 * @param {{ now?: Date|number, days?: number }} [opts]
 */
export function summarizeUsage(rows, { now = Date.now(), days = 28 } = {}) {
  const today = easternDay(now);
  const dayList = [];
  for (let i = days - 1; i >= 0; i--) dayList.push(easternDay(Number(new Date(now)) - i * 86_400_000));
  // a DST change can repeat or skip a label; keep each once, in order
  const order = [...new Set(dayList)];
  const inRange = new Set(order);
  const week = new Set(order.slice(-7));

  const byDay = new Map(order.map((d) => [d, { views: 0, teams: new Set() }]));
  const byPage = new Map();
  const byTeam = new Map();
  let anonymous = 0;
  let total = 0;
  const teams7 = new Set();

  for (const r of rows) {
    const day = easternDay(r.at);
    if (!inRange.has(day)) continue;
    total += 1;
    const id = Number.isInteger(r.rosterId) && r.rosterId > 0 ? r.rosterId : null;
    const d = byDay.get(day);
    d.views += 1;
    const p = byPage.get(r.path) ?? { views: 0, teams: new Set(), views7: 0, teams7: new Set() };
    p.views += 1;
    if (week.has(day)) p.views7 += 1;
    byPage.set(r.path, p);
    if (id == null) {
      anonymous += 1;
      continue;
    }
    d.teams.add(id);
    p.teams.add(id);
    if (week.has(day)) {
      p.teams7.add(id);
      teams7.add(id);
    }
    const t = byTeam.get(id) ?? { views: 0, days: new Set(), lastDay: day, standalone: false };
    t.views += 1;
    t.days.add(day);
    if (day > t.lastDay) t.lastDay = day;
    t.standalone ||= Boolean(r.standalone);
    byTeam.set(id, t);
  }

  /** @type {DayRow[]} */
  const perDay = order.map((day) => ({ day, views: byDay.get(day).views, teams: byDay.get(day).teams.size }));
  /** @type {PageRow[]} */
  const perPage = [...byPage]
    .map(([path, p]) => ({ path, views: p.views, teams: p.teams.size, views7: p.views7, teams7: p.teams7.size }))
    .sort((a, b) => b.teams - a.teams || b.views - a.views || a.path.localeCompare(b.path));
  /** @type {TeamRow[]} */
  const perTeam = [...byTeam]
    .map(([rosterId, t]) => ({ rosterId, views: t.views, days: t.days.size, lastDay: t.lastDay, standalone: t.standalone }))
    .sort((a, b) => b.days - a.days || b.views - a.views || a.rosterId - b.rosterId);

  const activeDays = perDay.filter((d) => d.teams > 0);
  return {
    today,
    days: order.length,
    total,
    anonymous,
    teams: perTeam.length,
    teams7: teams7.size,
    homeScreen: perTeam.filter((t) => t.standalone).length,
    teamsToday: perDay.at(-1)?.teams ?? 0,
    avgTeamsPerActiveDay: activeDays.length ? activeDays.reduce((s, d) => s + d.teams, 0) / activeDays.length : 0,
    perDay,
    perPage,
    perTeam,
  };
}

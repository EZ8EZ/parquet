/**
 * USAGE (D223), behind the password: is anyone besides the owner opening the app, on which
 * nights, and on which pages? Reads the PageView table (lib/usage/store.js) and shapes it with
 * lib/usage/summary.js; the page computes nothing itself. Team names come from the league
 * corpus; a row is a team picked on a device, not a verified person.
 */
import { BarChart3 } from "lucide-react";
import { TradeAttempts } from "@/components/usage/TradeAttempts";
import { WeeklyData } from "@/components/usage/WeeklyData";
import { BarList, EmptyState, PageHeader, SectionHeader, StatTile } from "@/components/ui";
import { getLeagueHistory } from "@/lib/history";
import { activeLeagueId } from "@/lib/providers";
import { PUBLIC_PAGES } from "@/lib/publicPages";
import { readViews } from "@/lib/usage/store";
import { summarizeUsage } from "@/lib/usage/summary";
import { loadWeeklyStatus } from "@/lib/weekly/load";
import { summarizeEvents, summarizePlatforms, summarizeRetention, summarizeTrades } from "@/lib/usage/activity";
import { readActivity } from "@/lib/usage/events";

export const dynamic = "force-dynamic";
export const metadata = { title: "Usage" };

const DAYS = 28;
const n = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

const shortDay = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const weekday = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });

function pageName(path) {
  const pub = PUBLIC_PAGES.find((p) => p.href === path);
  return pub ? pub.label : path;
}

/** The read, outside render: the clock decides the window. */
async function loadUsage() {
  const now = Date.now();
  const since = new Date(now - (DAYS + 1) * 86_400_000);
  const [{ rows, status }, h, weekly, act] = await Promise.all([
    readViews({ leagueId: activeLeagueId(), since }),
    getLeagueHistory().catch(() => null),
    loadWeeklyStatus(),
    readActivity({ leagueId: activeLeagueId(), since }),
  ]);
  return {
    status,
    h,
    weekly,
    u: summarizeUsage(rows, { now, days: DAYS }),
    events: summarizeEvents(act.events),
    platforms: summarizePlatforms(rows),
    retention: summarizeRetention(rows, { now }),
    trades: summarizeTrades(act.trades),
  };
}

export default async function UsagePage() {
  const { status, h, weekly, u, events, platforms, retention, trades } = await loadUsage();
  const nameOf = (id) => {
    const r = h?.rostersById?.get(id);
    const user = r?.ownerId ? h.usersById.get(r.ownerId) : null;
    return user?.teamName ?? user?.displayName ?? `Team ${id}`;
  };
  const leagueSize = h?.rostersById?.size ?? null;

  if (status !== "ok" || u.total === 0) {
    return (
      <div>
        <PageHeader title="Usage" />
        <EmptyState as="h2" icon={<BarChart3 size={28} aria-hidden="true" />} title={status === "ok" ? "No visits counted yet" : "Usage is unavailable"}>
          {status === "ok"
            ? "Counting started with this release. Visits show up here as people open the app."
            : status === "no_database"
              ? "This deployment has no database, so visits are not counted."
              : "The database did not answer. Visits are still counted when it does."}
        </EmptyState>
        <TradeAttempts summary={trades} nameOf={nameOf} />
        <WeeklyData status={weekly} />
      </div>
    );
  }

  const busiest = Math.max(1, ...u.perDay.map((d) => d.teams));
  return (
    <div data-usage>
      <PageHeader title="Usage" />
      <div className="grid grid-cols-2 gap-2">
        <StatTile label="Teams, last 7 days" value={`${u.teams7}${leagueSize ? ` of ${leagueSize}` : ""}`} sub={`${u.teams} in ${u.days} days`} />
        <StatTile label="Teams today" value={String(u.teamsToday)} sub={`${u.avgTeamsPerActiveDay.toFixed(1)} on an average day`} />
        <StatTile label="From the home screen" value={`${u.homeScreen} of ${u.teams}`} sub="teams, needed for alerts" />
        <StatTile label="Page views" value={String(u.total)} sub={`${u.anonymous} before picking a team`} />
        <StatTile label="New teams, 7 days" value={String(retention.newThisWeek)} sub="first visit this week" />
        <StatTile label="Came back" value={`${retention.returning} of ${u.teams}`} sub="teams on 2+ different days" />
      </div>

      <SectionHeader title="Teams by day" />
      <ol aria-label={`Teams that opened the app each day, last ${u.days} days`} className="flex h-28 items-end gap-[3px]" data-usage-days>
        {u.perDay.map((d) => (
          <li key={d.day} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${weekday(d.day)} ${shortDay(d.day)}: ${n(d.teams, "team")}, ${n(d.views, "view")}`}>
            <span className="sr-only">{`${weekday(d.day)} ${shortDay(d.day)}: ${n(d.teams, "team")}, ${n(d.views, "view")}`}</span>
            <span aria-hidden="true" className="block rounded-t-sm bg-accent" style={{ height: `${d.teams ? Math.max(6, (d.teams / busiest) * 100) : 2}%`, opacity: d.teams ? 1 : 0.25 }} />
          </li>
        ))}
      </ol>
      <div aria-hidden="true" className="mt-1 flex justify-between text-meta text-secondary">
        <span>{shortDay(u.perDay[0].day)}</span>
        <span>Today</span>
      </div>

      <SectionHeader title="Pages" />
      <BarList
        label="Teams that opened each page, last 28 days"
        items={u.perPage.slice(0, 12).map((p) => ({ key: p.path, label: pageName(p.path), value: p.teams, display: n(p.teams, "team"), sub: n(p.views, "view") }))}
      />

      {platforms.length > 0 && (
        <>
          <SectionHeader title="Devices" />
          <BarList label="Teams by device, last 28 days" items={platforms.map((p) => ({ key: p.platform, label: p.label, value: p.teams, display: n(p.teams, "team"), sub: n(p.views, "view") }))} />
        </>
      )}

      <SectionHeader title="What people do" />
      {events.length ? (
        <BarList label="Teams that did each thing, last 28 days" items={events.map((e) => ({ key: e.kind, label: e.label, value: e.teams, display: n(e.teams, "team"), sub: n(e.count, "time") }))} />
      ) : (
        <p className="text-note text-secondary">Counting started with this release: guide, What if, lock marks, tabs and player cards.</p>
      )}

      <SectionHeader title="Teams" />
      <ul className="divide-y divide-border rounded-card bg-surface" data-usage-teams>
        {u.perTeam.map((t) => (
          <li key={t.rosterId} className="flex items-baseline justify-between gap-3 px-4 py-3">
            <span className="min-w-0 text-note font-semibold text-ink">{nameOf(t.rosterId)}</span>
            <span className="shrink-0 text-meta text-secondary figure">
              {t.days} {t.days === 1 ? "day" : "days"} · last {t.lastDay === u.today ? "today" : shortDay(t.lastDay)}
              {t.standalone ? " · home screen" : ""}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-meta text-secondary">A team is the one picked on a device, not a verified person. No names or addresses are stored; a device is kept only as iPhone, Android, iPad or desktop.</p>

      <TradeAttempts summary={trades} nameOf={nameOf} />
      <WeeklyData status={weekly} />
    </div>
  );
}

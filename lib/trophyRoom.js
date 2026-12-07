/**
 * THE TROPHY ROOM (D213): /awards opens with what the league keeps score of. Titles, then the
 * record book, then each season's awards (D207), then the career superlatives. The record book is
 * figures, not verdicts (D6): who holds each record, and by how much.
 */
import { loadSeasonRecap } from "./recap.js";
import { loadMaxPf } from "./maxpf/load.js";
import { getPrincipals } from "./principals.js";
import { seasonLabel } from "./seasonStory.js";

const one = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const thousands = (n) => one(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const rec = (r) => `${r.wins}-${r.losses}${r.ties ? `-${r.ties}` : ""}`;

/** Every holder of the best `score` (a shared record names them all). */
function best(rows, score) {
  const ok = rows.filter((r) => Number.isFinite(score(r)));
  if (!ok.length) return [];
  const top = Math.max(...ok.map(score));
  return ok.filter((r) => Math.abs(score(r) - top) < 1e-9);
}

/**
 * Pure. seasons: [{ season, standings: [{ rosterId, name, manager, wins, losses, ties, fpts, banked?, trueMax? }],
 * weeks?: [{ week, rosterId, points }] }] -> [{ id, title, holders: [{ season, name, manager }], stat }]
 */
export function trophyRecords(seasons) {
  const rows = seasons.flatMap((s) =>
    s.standings.map((r) => ({ ...r, season: s.season })),
  );
  const weeks = seasons.flatMap((s) =>
    (s.weeks ?? []).map((w) => ({
      ...w,
      season: s.season,
      ...s.standings.find((r) => r.rosterId === w.rosterId),
    })),
  );
  const out = [];
  const add = (id, title, holders, stat) => {
    if (holders.length)
      out.push({
        id,
        title,
        holders: holders.map((h) => ({
          season: h.season,
          label: seasonLabel(h.season),
          name: h.name,
          manager: h.manager ?? null,
        })),
        stat: stat(holders[0]),
      });
  };
  add(
    "best-week",
    "Highest week",
    best(weeks, (w) => w.points),
    (w) => `${one(w.points)} in week ${w.week}`,
  );
  add(
    "most-wins",
    "Best regular season",
    best(rows, (r) => r.wins + 0.5 * (r.ties ?? 0)),
    (r) => rec(r),
  );
  add(
    "most-points",
    "Most points in a season",
    best(rows, (r) => r.banked ?? r.fpts),
    (r) => `${thousands(r.banked ?? r.fpts)} points`,
  );
  add(
    "true-max",
    "Closest to the true max",
    best(rows, (r) => (r.trueMax > 0 ? r.banked / r.trueMax : NaN)),
    (r) =>
      `${((r.banked / r.trueMax) * 100).toFixed(1)}% of the true max banked`,
  );
  return out;
}

export async function loadTrophyRoom(h) {
  const done = h.chain.filter((l) => l.status === "complete");
  const [maxpf, principals, recaps] = await Promise.all([
    loadMaxPf().catch(() => null),
    getPrincipals(h),
    Promise.all(done.map((l) => loadSeasonRecap(h, { season: l.season }))),
  ]);
  const seasons = [];
  for (let i = 0; i < done.length; i++) {
    const r = recaps[i];
    if (!r) continue;
    const mp =
      maxpf?.seasons?.[r.season]?.leagueId === done[i].leagueId
        ? maxpf.seasons[r.season]
        : null;
    const weeks = [];
    for (const [w, rows] of Object.entries(mp?.weeks ?? {}))
      for (const [rosterId, , , points] of rows)
        if (Number.isFinite(points))
          weeks.push({ week: Number(w), rosterId, points });
    seasons.push({ season: r.season, recap: r, standings: r.standings, weeks });
  }
  const face = (season, rid) => principals.avatarAt?.(season, rid) ?? {};
  const titles = seasons
    .filter((s) => s.recap.champion)
    .map((s) => {
      const c = s.recap.champion;
      return {
        season: s.season,
        label: seasonLabel(s.season),
        rosterId: c.rosterId,
        name: c.name,
        manager:
          s.standings.find((r) => r.rosterId === c.rosterId)?.manager ?? null,
        runnerUp: c.runnerUpName,
        finalScore: c.finalScore,
        ...face(s.season, c.rosterId),
      };
    })
    .reverse();
  return {
    titles,
    records: trophyRecords(seasons),
    seasons: seasons
      .map((s) => ({
        season: s.season,
        label: seasonLabel(s.season),
        awards: s.recap.awards
          .filter((a) => a.id !== "champion")
          .map((a) => ({
            ...a,
            manager:
              s.standings.find((r) => r.rosterId === a.rosterId)?.manager ??
              null,
          })),
      }))
      .reverse(),
  };
}

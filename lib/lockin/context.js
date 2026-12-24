/**
 * Game context as facts only. Study 7b: these facts co-occur with outliers (minutes
 * jump 61% vs 17%, a usual top-3 teammate out 44% vs 29%, OT 8% vs 4%); they are
 * context, not cause, and the copy says only what happened. Opponent history carries
 * no forecast signal (partial rho 0.026) and never enters the model.
 */
import { isPlayed } from "./model.js";

export const CONTEXT = Object.freeze({
  seriesGames: 15,
  minutesWindow: 10,
  minutesJump: 5,
  starterWindow: 10,
  starterMinStarts: 8,
  meetings: 5,
  blowout: 20,
  defenceGames: 5,
});

const round1 = (x) => Math.round(x * 10) / 10;

/** Players who started >= 8 of the team's previous 10 completed games (schedule starting fives). */
export function usualStarters(teamGames, team, beforeDate) {
  const prev = (teamGames || []).filter((g) => g.status === "complete" && g.date < beforeDate);
  const last = prev.slice(-CONTEXT.starterWindow);
  if (last.length < CONTEXT.starterWindow) return null;
  const count = new Map();
  for (const g of last) for (const id of g.starters[team] || []) count.set(id, (count.get(id) || 0) + 1);
  return [...count].filter(([, c]) => c >= CONTEXT.starterMinStarts).map(([id]) => id);
}

const PARTS = {
  scoring: /^(pts|tpm|fgm|fga|ftm|fta|fgmi|ftmi|bonus_pt_)/,
  rebounds: /reb$/,
  assists: /^(ast|bonus_ast)/,
  defence: /^(stl|blk)/,
};

/**
 * What a score was made of (D263), in league points: { scoring, rebounds, assists, defence, bonus, lost }.
 * `lost` (turnovers, fouls) is negative; the parts add up to the score. Null without a box score.
 */
export function gameMakeup(stats, scoring) {
  if (!stats || !scoring) return null;
  const out = { scoring: 0, rebounds: 0, assists: 0, defence: 0, bonus: 0, lost: 0 };
  for (const [k, w] of Object.entries(scoring)) {
    const v = (Number(stats[k]) || 0) * w;
    if (!v) continue;
    const part = v < 0 ? "lost" : (Object.keys(PARTS).find((p) => PARTS[p].test(k)) ?? "bonus");
    out[part] += v;
  }
  for (const k of Object.keys(out)) out[k] = Math.round(out[k] * 100) / 100;
  return out;
}

const boxOf = (s) => (s ? Object.fromEntries(["pts", "reb", "ast", "stl", "blk", "to", "tpm", "fgm", "fga", "ftm", "fta"].filter((k) => Number.isFinite(s[k])).map((k) => [k, s[k]])) : null);

/**
 * Team -> { allowed, rank, of }: real points allowed a game this season, rank 1 the fewest (D263).
 * Teams under five finished games are left out, and nobody is ranked until 20 teams qualify.
 */
export function teamDefence(schedule) {
  const rows = [];
  for (const [team, games] of schedule?.teamGames ?? []) {
    const given = games.filter((g) => g.status === "complete").map((g) => g.points[team === g.home ? g.away : g.home]).filter(Number.isFinite);
    if (given.length >= CONTEXT.defenceGames) rows.push({ team, allowed: given.reduce((a, b) => a + b, 0) / given.length });
  }
  if (rows.length < 20) return new Map();
  rows.sort((a, b) => a.allowed - b.allowed);
  return new Map(rows.map((r, i) => [r.team, { allowed: round1(r.allowed), rank: i + 1, of: rows.length }]));
}

/**
 * Last 15 played games with factual annotations.
 * schedule: indexSchedule() output (current season); nameOf(id) -> display name or null.
 */
export function annotatedSeries(log, { schedule, nameOf, asOf, scoring = null, defence = null, samePosition = () => false }) {
  const played = log.filter((g) => isPlayed(g) && (!asOf || g.date < asOf));
  const tail = played.slice(-CONTEXT.seriesGames);
  const offset = played.length - tail.length;
  const games = tail.map((g, i) => {
    const prior = played.slice(Math.max(0, offset + i - CONTEXT.minutesWindow), offset + i);
    const annotations = [];
    const sg = g.gameId ? schedule?.games.get(g.gameId) : null;
    if (g.ot || sg?.ot) annotations.push({ code: "overtime", text: "Overtime game" });
    const own = sg?.points?.[g.team];
    const their = sg?.points?.[g.team === sg?.home ? sg?.away : sg?.home];
    const margin = Number.isFinite(own) && Number.isFinite(their) ? own - their : null;
    if (margin != null && Math.abs(margin) >= CONTEXT.blowout) annotations.push({ code: "blowout", text: `Blowout: ${margin > 0 ? "won" : "lost"} by ${Math.abs(margin)}` });
    let minutesAvg = null;
    if (prior.length === CONTEXT.minutesWindow) {
      minutesAvg = prior.reduce((s, x) => s + x.min, 0) / prior.length;
      const diff = g.min - minutesAvg;
      if (diff >= CONTEXT.minutesJump)
        annotations.push({
          code: "minutes_jump",
          text: `${round1(g.min)} min, ${round1(diff)} above his previous-10 average of ${round1(minutesAvg)}`,
          minutes: round1(g.min),
          baseline: round1(minutesAvg),
          n: prior.length,
        });
    }
    if (sg && g.team && (sg.starters[g.team] || []).length) {
      const usual = usualStarters(schedule.teamGames.get(g.team), g.team, g.date);
      if (usual) {
        const started = new Set(sg.starters[g.team]);
        for (const id of usual) {
          if (id === g.playerId || started.has(id)) continue;
          const name = nameOf(id);
          annotations.push({ code: "usual_starter_did_not_start", playerId: id, samePosition: samePosition(id), text: `${name || `Player ${id}`} did not start` });
        }
      }
    }
    return {
      date: g.date,
      season: g.season,
      opponent: g.opp,
      away: g.away,
      fp: g.fp,
      minutes: round1(g.min),
      minutesAvgPrev10: minutesAvg == null ? null : round1(minutesAvg),
      margin,
      // this season's rank only: last season's defences are not loaded
      defence: (sg && defence?.get(g.opp)) || null,
      box: boxOf(g.stats),
      made: gameMakeup(g.stats, scoring),
      annotations,
    };
  });
  return { games, n: games.length, playedLoaded: played.length };
}

/** Up to the last 5 played games against `opponent`, before asOf. History only. */
export function opponentMeetings(log, opponent, asOf) {
  if (!opponent) return null;
  const all = log.filter((g) => isPlayed(g) && g.opp === opponent && (!asOf || g.date < asOf));
  const meetings = all.slice(-CONTEXT.meetings).map((g) => ({ date: g.date, season: g.season, fp: g.fp, minutes: round1(g.min) }));
  return { opponent, meetings, n: meetings.length, loadedSeasons: [...new Set(log.map((g) => g.season))].sort() };
}

const LISTED = /^(out|doubtful|questionable)$/i;
const DAY = 86_400_000;

/**
 * D263: what is unusual about each game he has left. Facts only; none of it enters the forecast (D194).
 * `out`: his team's usual starters listed Out, Doubtful or Questionable for that game. A starter gone
 * long enough to lose the usual tag is already in his recent games, so he is not news. `report`:
 * "official" when the league's report covers the game, "sleeper" when only Sleeper's listing does
 * (his next game), else null: nothing is known yet, which is not the same as nobody out.
 */
export function gamesAhead(p, { schedule, report, info, statusFor, nameOf, defence = null }) {
  const dates = new Set((p.weekGames || []).map((g) => g.date));
  return (p.remaining || []).map((g, i) => {
    const usual = (usualStarters(schedule?.teamGames.get(p.team), p.team, g.date) || []).filter((id) => id !== p.pid);
    const covered = !!report?.teams?.some((t) => t.teamAbbr === p.team && t.gameDate === g.date && t.submitted);
    const mine = new Set(p.who?.positions || []);
    const out = [];
    for (const id of usual) {
      const who = info?.get(id);
      const status = covered ? statusFor(report, { pid: id, team: p.team, date: g.date }) : i === 0 ? who?.injuryStatus : null;
      const name = nameOf(id);
      if (name && LISTED.test(status || "")) out.push({ playerId: id, name, status, samePosition: (who?.positions || []).some((x) => mine.has(x)) });
    }
    const rank = (o) => (/^out$/i.test(o.status) ? 0 : 2) + (o.samePosition ? 0 : 1);
    return {
      date: g.date,
      report: covered ? "official" : i === 0 ? "sleeper" : null,
      backToBack: dates.has(new Date(Date.parse(`${g.date}T12:00:00Z`) - DAY).toISOString().slice(0, 10)),
      defence: defence?.get(g.opponent) ?? null,
      out: out.sort((a, b) => rank(a) - rank(b)),
    };
  });
}

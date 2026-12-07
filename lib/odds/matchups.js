/**
 * This week's games on EZ Bets (D175): a fair moneyline, spread and total for every head-to-head
 * matchup of the coming week, from the same simulated seasons as the futures (scripts/odds/
 * make-board.mjs), and a running record of how those lines did once each week is played.
 *
 * Pure. The script hands over each game's simulated margins (A minus B) and totals; the grade
 * takes the lines and each game's result from the official standings (D190).
 */
import { fairOdds, fmtOdds } from "./price.js";

const half = (x) => Math.round(x * 2) / 2;
const r3 = (x) => Math.round(x * 1000) / 1000;

function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (!n) return null;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

/**
 * One game's lines. a, b: { rosterId, team, manager }; margins: simulated A - B; totals: simulated
 * A + B. -> { a, b, pA, mlA, mlB, fav, spread, total }: pA the chance A wins, the moneylines fair
 * (no margin), spread the favourite's median margin to the nearest half point ("fav" is "a" or "b",
 * null for a pick'em), total the median combined score to the nearest half point.
 */
export function priceGame(a, b, margins, totals) {
  const n = margins.length;
  const winsA = margins.filter((m) => m > 0).length + 0.5 * margins.filter((m) => m === 0).length;
  const pA = n ? winsA / n : 0.5;
  const med = median(margins) ?? 0;
  const spread = half(Math.abs(med));
  const fav = spread === 0 ? null : med > 0 ? "a" : "b";
  return {
    a,
    b,
    pA: r3(pA),
    mlA: fmtOdds(fairOdds(pA)),
    mlB: fmtOdds(fairOdds(1 - pA)),
    fav,
    spread,
    total: half(median(totals) ?? 0),
  };
}

/**
 * The week to post lines for: the first week from `curWeek` on whose games have not started (no
 * points anywhere in its matchups), so a run in the middle of a week posts next week's opening
 * lines rather than pricing a week half played. weeks: { [week]: matchups[] }. -> week or null.
 */
export function lineWeek(weeks, curWeek) {
  const ws = Object.keys(weeks || {}).map(Number).filter((w) => w >= curWeek).sort((x, y) => x - y);
  for (const w of ws) {
    const ms = weeks[w] || [];
    if (ms.length && ms.every((m) => !(Number(m.points) > 0))) return w;
  }
  return null;
}

/**
 * How one week's lines did, settled from the official standings (D190), never from Sleeper's
 * re-served past matchup scores (D146, D157: they picked the wrong winner in 7 of 42 games of weeks
 * 1-6). lines: priceGame results; results: lib/odds/sos.js officialResults(...).results, a Map
 * "week:rosterId" -> { r: "W" | "L" | null, pf?, pa? }.
 * - The moneyline and the Brier score use the settled winner: the official win split (`r`), or the
 *   exact week totals where the standings give them.
 * - Spread and total need exact points: only a one-week standings span carries them (pf/pa, the
 *   change in season points, fpts with its decimals). Anything else leaves both ungraded (null),
 *   never a guess.
 * - A game whose two sides disagree (W against W, or pf not the other side's pa) is ungraded.
 * -> { week, n, favWon, favDecided, covered, coverDecided, overs, totalDecided, brier, brierN,
 *    source: "standings", games: [{ a, b, scoreA, scoreB, exact, winner, favWon, covered, over }] },
 * or null while the standings do not cover the week yet (no result for a side) or settle none of
 * its games, so the weekly job tries again on its next run. favWon: the moneyline favourite won (a
 * pick'em or a tie counts as neither); covered: the spread favourite won by more than the spread;
 * brier: the mean of (pA - A won)^2 over the settled games, 0.25 for a coin flip.
 */
export function gradeWeek(week, lines, results) {
  const games = [];
  for (const g of lines || []) {
    const ra = results?.get?.(`${week}:${g.a.rosterId}`);
    const rb = results?.get?.(`${week}:${g.b.rosterId}`);
    if (!ra || !rb) return null;
    const exactPts = typeof ra.pf === "number" && typeof ra.pa === "number" && typeof rb.pf === "number" && typeof rb.pa === "number";
    const agreeR = ra.r == null || rb.r == null ? ra.r == null && rb.r == null : ra.r !== rb.r;
    const agreePts = !exactPts || (Math.abs(ra.pf - rb.pa) < 0.005 && Math.abs(ra.pa - rb.pf) < 0.005);
    // the winner from exact points where they exist; the standings' win split must not contradict it
    let aWon = null;
    let exact = false;
    if (agreeR && agreePts) {
      if (exactPts) {
        const ptsWon = ra.pf > ra.pa ? 1 : ra.pf < ra.pa ? 0 : 0.5;
        const rWon = ra.r === "W" ? 1 : ra.r === "L" ? 0 : null;
        if (rWon == null || rWon === ptsWon) {
          aWon = ptsWon;
          exact = true;
        }
      } else if (ra.r != null) {
        aWon = ra.r === "W" ? 1 : 0;
      }
    }
    const sa = exact ? ra.pf : null;
    const sb = exact ? ra.pa : null;
    const favSide = g.pA > 0.5 ? "a" : g.pA < 0.5 ? "b" : null;
    const margin = !exact ? null : g.fav === "a" ? sa - sb : g.fav === "b" ? sb - sa : null;
    const sum = exact ? Math.round((sa + sb) * 100) / 100 : null;
    games.push({
      a: g.a,
      b: g.b,
      scoreA: sa,
      scoreB: sb,
      exact,
      winner: aWon === 1 ? "a" : aWon === 0 ? "b" : null,
      favWon: favSide == null || aWon == null || aWon === 0.5 ? null : (favSide === "a") === (aWon === 1),
      covered: margin == null ? null : margin > g.spread,
      over: sum == null || sum === g.total ? null : sum > g.total,
      sq: aWon == null ? null : (g.pA - aWon) ** 2,
    });
  }
  const scored = games.filter((x) => x.sq != null);
  if (!scored.length) return null;
  const count = (k) => games.filter((x) => x[k] === true).length;
  const decided = (k) => games.filter((x) => x[k] != null).length;
  return {
    week,
    n: games.length,
    favWon: count("favWon"),
    favDecided: decided("favWon"),
    covered: count("covered"),
    coverDecided: decided("covered"),
    overs: count("over"),
    totalDecided: decided("over"),
    brier: r3(scored.reduce((t, x) => t + x.sq, 0) / scored.length),
    brierN: scored.length,
    source: "standings",
    games: games.map(({ sq: _sq, ...x }) => x),
  };
}

/**
 * The season's record: the kept record plus a newly graded week (once; a week already in it is
 * not added again). -> { weeks: [graded...], n, favWon, favDecided, brier }.
 */
export function addToRecord(record, graded) {
  const weeks = [...(record?.weeks || [])];
  if (graded && !weeks.some((w) => w.week === graded.week)) weeks.push(graded);
  weeks.sort((x, y) => x.week - y.week);
  const n = weeks.reduce((t, w) => t + w.n, 0);
  return {
    weeks,
    n,
    favWon: weeks.reduce((t, w) => t + w.favWon, 0),
    favDecided: weeks.reduce((t, w) => t + (w.favDecided ?? w.n), 0),
    // D190: a week's Brier covers its settled games (brierN; weeks graded before it, all n)
    brier: (() => {
      const bn = weeks.reduce((t, w) => t + (typeof w.brier === "number" ? (w.brierN ?? w.n) : 0), 0);
      return bn ? r3(weeks.reduce((t, w) => t + (typeof w.brier === "number" ? w.brier * (w.brierN ?? w.n) : 0), 0) / bn) : null;
    })(),
  };
}

/** A matchups section's problem, or null when it is well formed (lib/odds/board.js checks it). */
export function matchupsProblem(mx) {
  if (mx == null) return null;
  if (typeof mx !== "object" || !Number.isInteger(mx.week) || mx.week < 1) return "matchups: week";
  if (!Array.isArray(mx.games) || !mx.games.length) return "matchups: games";
  for (const g of mx.games) {
    for (const side of ["a", "b"]) {
      if (!g?.[side] || typeof g[side].team !== "string" || typeof g[side].rosterId !== "number") return "matchups: team";
      // D179, optional (boards before it have neither): starter games that week and the schedule's shift
      if (g[side].games != null && !(Number.isInteger(g[side].games) && g[side].games >= 0)) return "matchups: games";
      if (g[side].shift != null && !(typeof g[side].shift === "number" && Number.isFinite(g[side].shift))) return "matchups: schedule shift";
    }
    if (!(g.pA >= 0 && g.pA <= 1)) return "matchups: chance";
    if (!/^[+-]\d+$/.test(String(g.mlA)) || !/^[+-]\d+$/.test(String(g.mlB))) return "matchups: moneyline";
    if (!(g.spread >= 0) || !(g.total > 0) || ![null, "a", "b"].includes(g.fav)) return "matchups: spread or total";
  }
  if (mx.record != null && (typeof mx.record !== "object" || !Array.isArray(mx.record.weeks))) return "matchups: record";
  if (mx.schedule != null && (typeof mx.schedule !== "object" || typeof mx.schedule.used !== "boolean")) return "matchups: schedule";
  if (mx.schedule?.used && !(typeof mx.schedule.b === "number" && Number.isInteger(mx.schedule.n))) return "matchups: schedule fit";
  return null;
}

const signed = (x) => (x > 0 ? `+${x.toFixed(1)}` : x < 0 ? `−${Math.abs(x).toFixed(1)}` : "0.0");

/**
 * One side's schedule in words (D179): ["16 games", "schedule −8.3"] (the second only with a
 * shift), or null when the board does not carry them. Games: the games of the seven players the
 * projection starts (the page's method note says so).
 */
export function scheduleText(side) {
  if (!Number.isInteger(side?.games)) return null;
  const g = `${side.games} ${side.games === 1 ? "game" : "games"}`;
  return typeof side.shift === "number" ? [g, `schedule ${signed(side.shift)}`] : [g];
}

/**
 * Whether the lines count the week's games, in words, for the section (D179). Says so either way,
 * and why not when they do not, so the page never implies more than the model did.
 */
export function scheduleNote(mx) {
  const s = mx?.schedule;
  if (s?.used) return "These lines count each roster's games this week: its starters' games, and what that schedule adds or takes against its usual week.";
  if (s && s.used === false && s.reason) return `These lines do not count each roster's games this week (${s.reason}).`;
  return "These lines do not count how many games each roster plays this week.";
}

const one = (x) => (Number.isInteger(x) ? `${x}` : x.toFixed(1));

/**
 * The page's view of the section. -> { title, games: [{ a, b, fav, spreadText, totalText }],
 * last, season, scheduleUsed, scheduleNote } or null. A game side: { team, manager, ml, chance,
 * favourite, games, schedule } (games and schedule null on boards before D179). `last`: the most
 * recent graded week in words; `season`: the running record (from two graded weeks).
 */
export function matchupsView(mx) {
  if (!mx || matchupsProblem(mx)) return null;
  const games = mx.games.map((g) => {
    const side = (k) => ({ rosterId: g[k].rosterId, team: g[k].team, manager: g[k].manager ?? null, ml: k === "a" ? g.mlA : g.mlB, chance: k === "a" ? g.pA : 1 - g.pA, pct: k === "a" ? Math.round(g.pA * 100) : 100 - Math.round(g.pA * 100), favourite: g.fav === k, games: Number.isInteger(g[k].games) ? g[k].games : null, schedule: scheduleText(g[k]) });
    const favTeam = g.fav ? g[g.fav].team : null;
    return {
      a: side("a"),
      b: side("b"),
      fav: g.fav,
      spreadText: favTeam ? `${favTeam} −${one(g.spread)}` : "Pick'em",
      totalText: `${one(g.total)}`,
    };
  });
  const rec = mx.record;
  const lastWeek = rec?.weeks?.at(-1) ?? null;
  // D190: spread and total are graded only on exact week totals; say so rather than print "0 of 0"
  const lastText = (w) => {
    const coverN = w.coverDecided ?? w.n;
    const totalN = w.totalDecided ?? w.n;
    const parts = [`favourites won ${w.favWon} of ${w.favDecided ?? w.n}`];
    if (coverN) parts.push(`${w.covered} of ${coverN} covered`);
    if (totalN) parts.push(`${w.overs} of ${totalN} went over`);
    if (!coverN && !totalN) parts.push("spread and total ungraded (no exact week totals)");
    return `Week ${w.week}: ${parts.join(", ")}.`;
  };
  const last = lastWeek ? lastText(lastWeek) : null;
  const season =
    rec?.weeks?.length >= 2
      ? `Season: favourites ${rec.favWon} of ${rec.favDecided} over ${rec.weeks.length} weeks${typeof rec.brier === "number" ? `; Brier score ${rec.brier.toFixed(3)} (a coin flip scores 0.250, lower is better)` : ""}.`
      : null;
  return { title: `Week ${mx.week} Games`, games, last, season, scheduleUsed: !!mx.schedule?.used, scheduleNote: scheduleNote(mx) };
}

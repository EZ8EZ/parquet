/**
 * THE SEASON TAB (D271): all the season's weeks on one line, played and to come. Pure: the schedule, the
 * official finals and the lock-rule replay in, what the chart draws out.
 *
 * Two readings of the same weeks. "results": my points against my opponent's. "locks": my points
 * against the lock rule's (the Film Room's sign, plus is me ahead). A finished week uses official or
 * recorded finals only; without them it keeps its win or loss and draws no dots. Weeks ahead sit at each
 * team's projected level, drawn hollow, and only when `levels` is given.
 */
const fin = (x) => typeof x === "number" && Number.isFinite(x);
const r1 = (x) => Math.round(x * 10) / 10;
export const pts = (x) => r1(x).toFixed(1);
const signed = (x) => (Math.abs(x) < 0.05 ? "even" : `${x < 0 ? "−" : "+"}${pts(Math.abs(x))}`);

/**
 * games: [{ w, opp, r?, pf?, pa? }] my schedule; finals: { [week]: { [rosterId]: points } };
 * replay: callLog.js seasonReplay; week: the week in progress; now: { me, them } this week's projections;
 * levels: Map rosterId -> projected points a week, or null; names: { [rosterId]: name }; through: the last
 * week expWins counts.
 * -> { weeks, record, expected, played, scales: { results, locks }, start } or null without a schedule or a replay.
 */
export function seasonRun({ rosterId, games = [], finals = {}, replay = null, week, regEnd = 20, now = null, levels = null, names = {}, expWins = null, through = null }) {
  const graded = replay?.weeks ?? [];
  if (!games.length && !graded.length) return null;
  const byWeek = new Map(games.map((g) => [g.w, g]));
  const weeks = [];
  for (let w = 1; w <= regEnd; w++) {
    const g = byWeek.get(w) ?? null;
    const state = w < week ? "done" : w === week ? "now" : "ahead";
    const rep = graded.find((r) => w >= (r.from ?? r.week) && w <= r.week) ?? null;
    const alone = rep && (rep.from ?? rep.week) === rep.week;
    let me = null;
    let them = null;
    if (state === "done") {
      me = finals[w]?.[rosterId] ?? g?.pf ?? (alone ? rep.banked : null);
      them = g ? (finals[w]?.[g.opp] ?? g.pa ?? null) : null;
    } else if (state === "now") {
      me = now?.me ?? null;
      them = now?.them ?? null;
    } else if (levels && g) {
      me = levels.get(rosterId) ?? null;
      them = levels.get(g.opp) ?? null;
    }
    const both = fin(me) && fin(them);
    const result = state !== "done" ? null : both ? (me > them ? "W" : me < them ? "L" : "T") : (g?.r ?? null);
    const rule = state === "done" && alone && fin(rep.modelBanked) ? rep.modelBanked : null;
    weeks.push({ week: w, state, opp: g ? (names[g.opp] ?? `Roster ${g.opp}`) : null, oppId: g?.opp ?? null, me: fin(me) ? r1(me) : null, them: both ? r1(them) : null, rule, result, joint: rep && !alone ? { from: rep.from, to: rep.week, text: signed(-rep.diff) } : null, href: state === "done" && alone ? `/report-card?week=${w}` : state === "now" ? "/lockin?tab=next" : null });
  }
  for (const x of weeks) {
    const met = x.state === "done" || x.oppId == null ? null : weeks.findLast((y) => y.state === "done" && y.oppId === x.oppId);
    x.last = met ? (met.them != null ? `Last time ${pts(met.me)} to ${pts(met.them)}` : met.result ? `Last time ${WORD[met.result]}` : null) : null;
  }
  const count = (r) => weeks.filter((x) => x.result === r).length;
  const settled = weeks.filter((x) => x.state === "done").every((x) => x.result);
  const record = games.length ? `${count("W")}–${count("L")}${count("T") ? `–${count("T")}` : ""}` : null;
  return { weeks, record, expected: fin(expWins) && through === week - 1 && settled ? r1(expWins).toFixed(1) : null, played: Math.min(regEnd, week - 1), scales: { results: scaleOf(weeks.filter((x) => x.them != null).flatMap((x) => [x.me, x.them])), locks: scaleOf(weeks.filter((x) => x.rule != null).flatMap((x) => [x.me, x.rule])) }, start: Math.max(1, Math.min(regEnd, week - 1)), projected: !!levels };
}

/** Round ends around the scores, and three or four round lines between them. */
function scaleOf(xs) {
  const lo = Math.floor((Math.min(...(xs.length ? xs : [105])) - 5) / 10) * 10;
  const hi = Math.ceil((Math.max(...(xs.length ? xs : [245])) + 5) / 10) * 10;
  const step = hi - lo > 100 ? 50 : hi - lo > 50 ? 25 : 10;
  const ticks = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);
  return { lo, hi, ticks };
}

/** Which weeks get their number under the chart: the chosen one and every fifth not beside it. */
export const numbered = (w, sel, n) => w === sel || (n <= 10 ? true : w % 5 === 0 && Math.abs(w - sel) > 1);

const WORD = { W: "won", L: "lost", T: "tied" };

/** Where a score sits, from the top of the chart, in percent. */
export const yOf = (x, { lo, hi }) => (100 * (hi - x)) / (hi - lo);

/** What the chosen week says. -> { when, title, sub, them: "Them" | "Rule", me, other, gap, tone, projected, href } */
export function weekSays(x, view) {
  const when = `Week ${x.week}`;
  if (view === "locks") {
    if (x.state !== "done") return { when, title: x.state === "now" ? "Being played" : "Not played yet", sub: null, me: null, other: null, gap: null, tone: "even", href: null };
    if (x.rule == null) return { when, title: x.joint ? `Weeks ${x.joint.from} to ${x.joint.to} together` : "No lineup on record", sub: x.joint ? "One official total covers them" : null, me: null, other: null, gap: x.joint?.text ?? null, tone: "even", href: null };
    const d = r1(x.me - x.rule);
    return { when, title: Math.abs(d) < 0.05 ? "Level with the rule" : d > 0 ? "You beat the rule" : "The rule beat you", sub: null, me: pts(x.me), other: pts(x.rule), gap: signed(d), tone: d > 0.05 ? "up" : d < -0.05 ? "down" : "even", href: x.href };
  }
  const title = x.opp ?? "Opponent not set";
  const both = x.them != null;
  if (x.state === "done") {
    const d = both ? x.me - x.them : null;
    return { when: x.result ? `${when} · ${WORD[x.result]}` : `${when} · result pending`, title, sub: both ? null : x.result ? "Score not on record" : null, me: both ? pts(x.me) : null, other: both ? pts(x.them) : null, gap: both ? signed(d) : null, tone: x.result === "W" ? "up" : x.result === "L" ? "down" : "even", href: x.href };
  }
  return { when: `${when} · ${both ? "projected" : x.state === "now" ? "this week" : "to come"}`, title, sub: x.last, me: both ? pts(x.me) : null, other: both ? pts(x.them) : null, gap: both ? signed(x.me - x.them) : null, tone: "even", projected: both, href: x.href };
}

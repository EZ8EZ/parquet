/**
 * THE HISTORY TAB (D266): one question, "am I beating the lock rule?", answered from official totals
 * only. Every figure is you minus the rule, the Film Room's sign, so a plus is points you gained.
 *
 * `give` is how far the weekly average could move by luck alone (95%): the spread of the graded
 * weeks around it, with a joint span weighing as its weeks. A few weeks prove little, so the range is
 * shown and no verdict is given.
 */
const fin = (x) => typeof x === "number" && Number.isFinite(x);
const r1 = (x) => Math.round(x * 10) / 10 || 0;
const f1 = (x) => Math.abs(x).toFixed(1);
const signed = (x) => (Math.abs(x) < 0.05 ? "0.0" : `${x < 0 ? "−" : "+"}${f1(x)}`);
// two-sided 95% points of Student's t by degrees of freedom; past 30 the normal value is close enough
const T95 = [null, 12.71, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.2, 2.18, 2.16, 2.14, 2.13, 2.12, 2.11, 2.1, 2.09, 2.09, 2.08, 2.07, 2.07, 2.06, 2.06, 2.06, 2.05, 2.05, 2.05, 2.04];
export const RANGE_MIN_SPANS = 4;

/** spans: [{ value, weeks }] -> the half-width of the 95% range of the weekly average, or null under RANGE_MIN_SPANS. */
export function weeklyRange(spans) {
  if (spans.length < RANGE_MIN_SPANS) return null;
  const weeks = spans.reduce((t, s) => t + s.weeks, 0);
  const mean = spans.reduce((t, s) => t + s.value, 0) / weeks;
  const df = spans.length - 1;
  const variance = spans.reduce((t, s) => t + (s.value - s.weeks * mean) ** 2 / s.weeks, 0) / df;
  return (T95[df] ?? 1.96) * Math.sqrt(variance / weeks);
}

const span = (from, to) => (from < to ? `${from}-${to}` : String(to));

/** Finished weeks no graded row covers, as "Week 2" or "Weeks 1-3", or null. */
function ungraded(rows, week) {
  const out = [];
  for (let w = 1; w < week; w++) if (!rows.some((r) => w >= r.from && w <= r.week)) out.push(w);
  if (!out.length) return null;
  const runs = [];
  for (const w of out) {
    if (runs.length && runs.at(-1)[1] === w - 1) runs.at(-1)[1] = w;
    else runs.push([w, w]);
  }
  return `${out.length === 1 ? "Week" : "Weeks"} ${runs.map(([a, b]) => span(a, b)).join(", ")}`;
}

/**
 * season: callLog.js seasonReplay (its diff is the rule minus you); week: the week in progress.
 * -> { total, totalText, perWeek, perWeekText, giveText, n, missing, rows: [{ key, from, week, label,
 * value, text, side: "you"|"rule"|"even", widthPct, href }] } newest week first, or null without a week.
 */
export function seasonBook(season, week = null) {
  const weeks = (season?.weeks || []).filter((w) => fin(w.diff));
  if (!weeks.length) return null;
  const top = Math.max(1, ...weeks.map((w) => Math.abs(w.diff)));
  const rows = weeks
    .map((w) => {
      const from = w.from ?? w.week;
      const value = r1(-w.diff);
      const side = Math.abs(value) < 0.05 ? "even" : value > 0 ? "you" : "rule";
      return { key: span(from, w.week), from, week: w.week, label: `Wk ${span(from, w.week)}`, value, text: signed(value), side, widthPct: Math.round((100 * Math.abs(value)) / top), href: from === w.week ? `/report-card?week=${w.week}` : null };
    })
    .sort((a, b) => b.week - a.week);
  const n = rows.reduce((t, r) => t + r.week - r.from + 1, 0);
  const total = r1(rows.reduce((t, r) => t + r.value, 0));
  const perWeek = r1(total / n);
  const give = weeklyRange(rows.map((r) => ({ value: r.value, weeks: r.week - r.from + 1 })));
  return { total, totalText: signed(total), perWeek, perWeekText: signed(perWeek), giveText: give == null ? null : String(Math.round(give)), n, missing: week ? ungraded(rows, week) : null, rows };
}

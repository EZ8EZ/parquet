/**
 * The odds board's weekly spread (D151): the within-team standard deviation of banked points per
 * week, regular season, pooled over the given seasons. Each team-season is centred on its own mean,
 * so the spread is week-to-week noise, not the gap between teams.
 *
 *   pooled sd = sqrt( sum over team-seasons of sum (x - team mean)^2 / sum (weeks - 1) )
 *
 * `data` is lib/maxpf/trueMaxPf.data.js's TRUE_MAX_PF (rows [rosterId, trueMax, startersMax, banked]).
 * -> { sigma, df, bySeason: { [season]: { sd, df } } }
 */
export function weeklySigma(data, seasons) {
  let ss = 0;
  let df = 0;
  const bySeason = {};
  for (const yr of seasons) {
    const d = data.seasons[yr];
    if (!d) continue;
    const by = {};
    for (const [w, rows] of Object.entries(d.weeks)) {
      if (Number(w) > d.regularWeeks) continue;
      for (const r of rows) if (r[3] != null) (by[r[0]] ||= []).push(r[3]);
    }
    let s2 = 0;
    let n = 0;
    for (const xs of Object.values(by)) {
      if (xs.length < 2) continue;
      const m = xs.reduce((a, b) => a + b, 0) / xs.length;
      s2 += xs.reduce((a, x) => a + (x - m) ** 2, 0);
      n += xs.length - 1;
    }
    if (!n) continue;
    bySeason[yr] = { sd: Math.round(Math.sqrt(s2 / n) * 10) / 10, df: n };
    ss += s2;
    df += n;
  }
  return { sigma: df ? Math.sqrt(ss / df) : NaN, df, bySeason };
}

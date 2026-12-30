/**
 * Lock or use the spot: the one-player-per-spot lock rule (policy.js chooseLocks) against the plan in
 * lib/lockin/reuse.js, on every finished team-week of the league 2022-2026. Both play the same lineup
 * logic, see the same forecasts (made before each game) and the same availability, and act at every
 * listed start. No network; needs the opponent study's cache (opponent_fetch_data / _fetch_old).
 *
 *   node scripts/lockin/reuse_backtest.mjs 2025 [2026 ...]   -> reuse_rows_<season>.json in the cache
 *   node scripts/lockin/reuse_backtest.mjs --report          -> the table from those files
 */
import fs from "node:fs";
import path from "node:path";
import { WT, loadAll } from "./opponent_data2.mjs";
import { STUDY } from "./data.mjs";
import { playWeek } from "./reuse_week.mjs";
import { boardRule, newRule, oldRule } from "./reuse_rules.mjs";
const { REUSE } = await import(`${WT}/lib/lockin/reuse.js`);
const { playerModel } = await import(`${WT}/lib/lockin/model.js`);
const { playProbabilities } = await import(`${WT}/lib/lockin/availability.js`);
// `board` is what ships, `own` never uses the spot before its player's own next game; b30_l10: a player counts from a
// 30% chance to top the score this week and 10% to score something worth locking next game
const { minAdd, minCost, minBeat, minLock } = REUSE;
const at = (a, c) => ({ minAdd: a, minCost: c, minBeat, minLock });
const floor = (b, l) => [`b${b}_l${l}`, { minAdd, minCost, minBeat: b / 100, minLock: l / 100 }];
const CUTS = [["board", at(minAdd, minCost)], ["loose", at(0.25, 0.1)], ["tight", at(1, 0.5)], ["tighter", at(2, 1)], ["own", at(Infinity, Infinity)], ...[[0, 0], [20, 5], [20, 10], [30, 5], [30, 10], [40, 10], [30, 15], [40, 15], [40, 20], [50, 25]].map(([b, l]) => floor(b, l))];
const file = (s) => path.join(STUDY, `reuse_rows_${s}.json`);
const args = process.argv.slice(2);

if (args[0] !== "--report") {
  const D = loadAll();
  for (const season of args) run(D, season);
} else report();

function run(D, season) {
  const S = D.seasons[season];
  const last = season === "2026" ? 3 : 23;
  const started = new Map();
  for (const w in S.matchups) for (const m of S.matchups[w]) for (const pid of m.starters || []) if (pid !== "0") (started.get(m.roster_id) ?? started.set(m.roster_id, new Set()).get(m.roster_id)).add(pid);
  const teamGames = new Map();
  for (const g of S.sched.games.values()) if (g.status === "complete") for (const t of [g.home, g.away]) (teamGames.get(`${g.week}|${t}`) ?? teamGames.set(`${g.week}|${t}`, []).get(`${g.week}|${t}`)).push(g);
  const mc = new Map();
  const modelAt = (pid, date) => {
    const k = `${pid}|${date}`;
    if (!mc.has(k)) mc.set(k, playerModel(D.logOf(pid), date));
    return mc.get(k);
  };
  const rows = [];
  let noTip = 0;
  for (let w = 1; w <= last; w++) {
    for (const m of S.matchups[w]) {
      const players = [];
      for (const id of m.players || []) {
        if (!started.get(m.roster_id)?.has(id)) continue;
        const log = D.logOf(id).filter((g) => g.season === season && g.week === w);
        if (!log.length) continue;
        const by = new Map(log.map((g) => [g.gameId, g]));
        const games = [];
        for (const g of teamGames.get(`${w}|${log.at(-1).team}`) || []) {
          const t = S.tips.get(g.gameId);
          if (t == null) {
            noTip++;
            continue;
          }
          const row = by.get(g.gameId);
          games.push({ t, date: g.date, plays: !!(row && row.sp > 0), fp: Math.max(0, row?.fp ?? 0) });
        }
        games.sort((a, b) => a.t - b.t);
        if (games.length) players.push({ id, positions: D.players[id]?.fantasy_positions || [], games });
      }
      if (players.length < 7) continue;
      const vc = new Map();
      const view = (p, T) => {
        const left = p.games.filter((g) => g.t >= T);
        const date = left[0]?.date ?? p.games.at(-1).date;
        const k = `${p.id}|${date}|${left.length}`;
        if (!vc.has(k)) {
          const model = modelAt(p.id, date);
          vc.set(k, { sample: model.dist.sample, model, p: left.length ? playProbabilities({ log: D.logOf(p.id), asOf: date, q: model.q.value, dates: left.map((g) => g.date) }) : [] });
        }
        return vc.get(k);
      };
      const r = { s: season, w, roster: m.roster_id, actual: m.points, old: playWeek({ players, view, rule: oldRule }), plan: playWeek({ players, view, rule: newRule }) };
      for (const [c, cuts] of CUTS) {
        const counts = { decisions: 0, uses: 0 };
        r[c] = playWeek({ players, view, rule: boardRule(cuts, counts) });
        r[`n${c}`] = counts;
      }
      rows.push(r);
    }
  }
  fs.writeFileSync(file(season), JSON.stringify(rows));
  console.log(season, rows.length, "team-weeks; games without a listed start skipped:", noTip);
}

function report() {
  const rows = ["2022", "2023", "2024", "2025", "2026"].filter((s) => fs.existsSync(file(s))).flatMap((s) => JSON.parse(fs.readFileSync(file(s), "utf8")));
  const mean = (a) => a.reduce((t, x) => t + x, 0) / a.length;
  // standard error clustered by team-season
  const cl = (R, d) => {
    const m = mean(d);
    const g = new Map();
    R.forEach((r, i) => g.set(`${r.s}|${r.roster}`, (g.get(`${r.s}|${r.roster}`) ?? 0) + d[i] - m));
    return Math.sqrt([...g.values()].reduce((t, x) => t + x * x, 0) * (g.size / (g.size - 1))) / d.length;
  };
  const line = (R, a, b) => {
    const d = R.map((r) => r[a] - r[b]);
    return `${a} - ${b}: ${mean(d).toFixed(2)} (se ${cl(R, d).toFixed(2)}), differs in ${d.filter((x) => Math.abs(x) > 0.01).length}`;
  };
  const fit = rows.filter((r) => ["2022", "2023", "2024"].includes(r.s));
  for (const [name, R] of [["2022-2024", fit], ["all", rows], ...["2022", "2023", "2024", "2025", "2026"].map((s) => [s, rows.filter((r) => r.s === s)])]) {
    if (!R.length) continue;
    console.log(`\n${name}: n=${R.length}; old ${mean(R.map((r) => r.old)).toFixed(1)}`);
    console.log(" ", line(R, "plan", "old"));
    for (const [c] of name === "2026" ? CUTS.slice(0, 1) : CUTS) console.log(" ", line(R, c, "old"), "|", line(R, c, "plan"), "| early deadlines a week", mean(R.map((r) => r[`n${c}`].decisions)).toFixed(2), "used", mean(R.map((r) => r[`n${c}`].uses)).toFixed(2));
  }
}

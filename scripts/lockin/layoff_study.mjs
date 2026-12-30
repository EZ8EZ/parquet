/**
 * How far below forecast a player lands after an absence (D284, MODEL.layoff). Shares fitted on
 * 2022-2024, tested on 2025-2026. No network; needs the opponent study's cache (README steps 1 and 2).
 *   node scripts/lockin/layoff_study.mjs
 */
import { loadAll } from "./opponent_data2.mjs";
import { MODEL, playerModel } from "../../lib/lockin/model.js";

const D = loadAll();
const OFF = { ...MODEL, layoff: [] };
const DAYS = MODEL.layoff.map((l) => l.days);
const ids = new Set(Object.values(D.seasons).flatMap((s) => Object.values(s.matchups).flat().flatMap((m) => m.players || [])));
const rows = [];
for (const id of ids) {
  const log = [...(D.logOf(id) || [])].sort((a, b) => (a.date < b.date ? -1 : 1));
  const pl = log.filter((g) => g.complete && g.sp > 0);
  for (let i = 10; i < pl.length; i++) {
    let hit = null;
    for (let j = 0; j < 3 && !hit; j++) {
      if (pl[i - j].season !== pl[i - j - 1].season) break;
      const gap = (Date.parse(pl[i - j].date) - Date.parse(pl[i - j - 1].date)) / 86400000;
      const days = DAYS.find((d) => gap >= d);
      if (days) hit = { days, back: j + 1 };
    }
    if (!hit) continue;
    const next = pl.slice(i, i + 3).filter((g) => g.season === pl[i].season);
    rows.push({ ...hit, season: Number(pl[i].season), was: playerModel(log, pl[i].date, OFF).dist.mean, now: playerModel(log, pl[i].date).dist.mean, fp: pl[i].fp, next: next.reduce((t, g) => t + g.fp, 0) / next.length });
  }
}
const sum = (a, f) => a.reduce((t, r) => t + f(r), 0);
const rmse = (a, f) => Math.sqrt(sum(a, (r) => f(r) ** 2) / a.length).toFixed(2);
for (const [name, R] of [["fit 2022-2024", rows.filter((r) => r.season <= 2024)], ["test 2025-2026", rows.filter((r) => r.season >= 2025)]]) {
  console.log(`\n${name}`);
  for (const d of DAYS) for (const b of [1, 2, 3]) {
    const a = R.filter((r) => r.days === d && r.back === b);
    console.log(`${d}+ days, game ${b}: n=${a.length}, scored ${(sum(a, (r) => r.fp) / sum(a, (r) => r.was)).toFixed(2)} of forecast`);
  }
  for (const [what, key] of [["next game", "fp"], ["next three", "next"]])
    console.log(`${what}: RMSE ${rmse(R, (r) => r[key] - r.was)} -> ${rmse(R, (r) => r[key] - r.now)}, bias ${(sum(R, (r) => r[key] - r.was) / R.length).toFixed(2)} -> ${(sum(R, (r) => r[key] - r.now) / R.length).toFixed(2)}, n=${R.length}`);
}

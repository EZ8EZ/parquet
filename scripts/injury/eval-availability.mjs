#!/usr/bin/env node
/**
 * Do the official NBA injury report's statuses improve the lock engine's next-game play
 * forecast? (D151) For every team game of every rostered player, 2022-23 to 2026-27:
 *   base   - PLAY_MODEL as the app runs it (lib/lockin/availability.js playProbabilities), from
 *            his log before that date only
 *   status - the 5 PM ET official report's status for that game (Out, Doubtful, Questionable,
 *            Probable, Available) or not listed
 * Models: base alone; base with the listing overriding it at the measured share played by status
 * (fitted on training seasons); and a logistic on logit(base) plus status indicators. Fitted on
 * 2022-23 to 2024-25, tested on 2025-26 and 2026-27 (box scores and reports only: stable data).
 *
 *   node scripts/injury/eval-availability.mjs        (needs scripts/lockin/cache, incl. injury/reports.jsonl)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadAll, WT } from "../lockin/opponent_data2.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { playProbabilities } = await import(`${WT}/lib/lockin/availability.js`);
const { playProbability } = await import(`${WT}/lib/lockin/model.js`);
const { seasons, logOf } = loadAll();
const STATUSES = ["Out", "Doubtful", "Questionable", "Probable", "Available"];

// same-day listings: sleeperId|gameDate -> status
const listed = new Map();
for (const line of fs.readFileSync(path.join(ROOT, "scripts/lockin/cache/injury/reports.jsonl"), "utf8").split("\n")) {
  if (!line) continue;
  const r = JSON.parse(line);
  if (!r.sleeperId || r.gameDate !== r.reportDate || !STATUSES.includes(r.status)) continue;
  if (/g league|two-way|suspension/i.test(r.reason || "") || r.category === "g-league") continue;
  listed.set(`${r.sleeperId}|${r.gameDate}`, r.status);
}
const rows = [];
for (const season of ["2022", "2023", "2024", "2025", "2026"]) {
  const ids = new Set();
  for (const w of Object.values(seasons[season].matchups)) for (const m of w) for (const p of m.players || []) ids.add(p);
  for (const pid of ids) {
    const log = logOf(pid);
    const games = log.filter((g) => g.season === season && g.complete);
    for (const g of games) {
      const prev = log.filter((x) => x.complete && x.date < g.date);
      if (prev.length < 10) continue;
      const q = playProbability(log, g.date).value;
      const [p0] = playProbabilities({ log, asOf: g.date, q, dates: [g.date] });
      rows.push({ season, p0, status: listed.get(`${pid}|${g.date}`) ?? "none", y: g.sp > 0 ? 1 : 0 });
    }
  }
}
const train = rows.filter((r) => ["2022", "2023", "2024"].includes(r.season));
const tests = { "2025-26": rows.filter((r) => r.season === "2025"), "2026-27": rows.filter((r) => r.season === "2026") };
const clip = (p) => Math.min(0.999, Math.max(0.001, p));
const lg = (p) => Math.log(clip(p) / (1 - clip(p)));
const brier = (rs, f) => rs.reduce((s, r) => s + (f(r) - r.y) ** 2, 0) / rs.length;
const logloss = (rs, f) => -rs.reduce((s, r) => s + (r.y ? Math.log(clip(f(r))) : Math.log(1 - clip(f(r)))), 0) / rs.length;

// override: listed -> share played by status in training
const rate = Object.fromEntries(STATUSES.map((s) => {
  const t = train.filter((r) => r.status === s);
  return [s, { value: t.reduce((a, r) => a + r.y, 0) / t.length, n: t.length }];
}));
const override = (r) => (r.status === "none" ? r.p0 : Math.min(0.995, Math.max(0.005, rate[r.status].value)));

// logistic: [1, logit p0, Doubtful, Questionable, Probable, Available, Out] by Newton's method
const feats = (r) => [1, lg(r.p0), ...STATUSES.map((s) => (r.status === s ? 1 : 0))];
function fitLogit(rs) {
  const p = feats(rs[0]).length;
  let b = new Array(p).fill(0);
  b[1] = 1;
  for (let it = 0; it < 25; it++) {
    const g = new Array(p).fill(0), H = Array.from({ length: p }, () => new Array(p).fill(0));
    for (const r of rs) {
      const x = feats(r), z = x.reduce((s, v, i) => s + v * b[i], 0), m = 1 / (1 + Math.exp(-z)), w = m * (1 - m);
      for (let i = 0; i < p; i++) { g[i] += (r.y - m) * x[i]; for (let j = 0; j < p; j++) H[i][j] += w * x[i] * x[j]; }
    }
    for (let i = 0; i < p; i++) H[i][i] += 1e-3; // ridge, for the near-separable Out column
    // solve H d = g
    const A = H.map((row, i) => [...row, g[i]]);
    for (let i = 0; i < p; i++) {
      let piv = i; for (let r = i + 1; r < p; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
      [A[i], A[piv]] = [A[piv], A[i]];
      for (let r = 0; r < p; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c <= p; c++) A[r][c] -= f * A[i][c]; }
    }
    b = b.map((v, i) => v + A[i][p] / A[i][i]);
  }
  return b;
}
const beta = fitLogit(train);
const logistic = (r) => 1 / (1 + Math.exp(-feats(r).reduce((s, v, i) => s + v * beta[i], 0)));
// hybrid: a listed player gets his listing's measured share; an unlisted one the logistic's not-listed term
const hybrid = (r) => (r.status === "none" ? logistic(r) : override(r));

const out = { builtAt: new Date().toISOString().slice(0, 10), trainN: train.length, rate, beta: beta.map((v) => Math.round(v * 1000) / 1000), test: {} };
console.log(`train n=${train.length}; share played by listing (train):`, Object.entries(rate).map(([s, v]) => `${s} ${(v.value * 100).toFixed(1)}% (n=${v.n})`).join(", "));
for (const [name, rs] of Object.entries(tests)) {
  const listedN = rs.filter((r) => r.status !== "none").length;
  const res = {};
  for (const [m, f] of Object.entries({ base: (r) => r.p0, override, logistic, hybrid })) res[m] = { brier: Math.round(brier(rs, f) * 10000) / 10000, logloss: Math.round(logloss(rs, f) * 10000) / 10000 };
  const listedRs = rs.filter((r) => r.status !== "none");
  res.listedOnly = Object.fromEntries(Object.entries({ base: (r) => r.p0, override, logistic }).map(([m, f]) => [m, Math.round(brier(listedRs, f) * 10000) / 10000]));
  out.test[name] = { n: rs.length, listed: listedN, ...res };
  console.log(`${name}: n=${rs.length} (listed ${listedN}). Brier base ${res.base.brier}, override ${res.override.brier}, logistic ${res.logistic.brier}, hybrid ${res.hybrid.brier}; log loss ${res.base.logloss} / ${res.override.logloss} / ${res.logistic.logloss} / ${res.hybrid.logloss}; listed games only: ${JSON.stringify(res.listedOnly)}`);
}
fs.writeFileSync(path.join(ROOT, "scripts/injury/eval-availability.out.json"), JSON.stringify(out, null, 1));

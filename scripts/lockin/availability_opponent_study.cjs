// Out-of-sample study (D194): do teammate availability (A) and opponent strength (B) improve the
// next-game fantasy-point forecast beyond the production EWMA? Fit on 2025 target games, test on 2026.
//   LOCKIN_CACHE_DIR=/path/to/scripts/lockin/cache node scripts/lockin/availability_opponent_study.cjs
// No network: reads the cached public Sleeper responses only. Seeded bootstrap; re-runnable.
// Pre-declared before any 2026 number was read (see docs/LOCKIN_CONTEXT_STUDY.md):
//   primary A  = shift b*(o_t - xbar), o_t = number of the top-3-minutes teammates OUT tonight (DNP; oracle / tip-time information)
//   primary A' = the same with position-overlapping teammates only
//   primary B  = shift b*x, x = opponent's shrunken rolling "points allowed over expectation"
//   ship rule  = 2026 RMSE improvement with the player-clustered 95% CI above 0 AND >= 0.03 points.
// Added AFTER the first 2026 numbers were seen, so exploratory (they cannot carry a ship decision alone): usual-starter and
// pre-tip (same-day official report) variants, fresh/ongoing and returner splits, the same-season and cap-at-2 variants, controls.
const path = require('path');
const { load } = require('./load.cjs');
const S = require('./stats.cjs');

// ---------- config (all declared up front) ----------
const CFG = {
  halfLife: 5, priorSeasonWeight: 0.5, ewmaMax: 200, shapeN: 30, widen: 1.12, minShape: 10,   // production, lib/lockin/model.js
  minPrior: 10,                // target rule, same as model_study.cjs
  topK: 3, usualMinPlayed: 8, usualWindow: 10, usualRecencyDays: 40,
  returnWindow: 5, returnMinMissed: 2,
  oppWindowGames: 15, oppShrinkK: 60, oppMinPriorForResid: 5,
  B: 2000, seed: 20261207,
};
const log = (...a) => console.log(...a);
const fmt = (x, d = 3) => (x == null || Number.isNaN(x) ? 'NA' : x.toFixed(d));
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rng = mulberry32(CFG.seed);
const seasonOf = (date) => { const y = +date.slice(0, 4); return +date.slice(5, 7) >= 8 ? y : y - 1; };

const D = load();
// Official NBA injury report listings already cached by scripts/injury (no new fetch): the SAME-DAY report (reportDate = gameDate,
// the ~5 PM ET report) is the pre-tip information. covered = dates that have a same-day report; listedOut = 'pid|date' with status Out.
const fs = require('fs');
const listedOut = new Set(), covered = new Set();
{ const f = path.join(require('./fetch.cjs').DIR, 'injury', 'reports.jsonl');
  if (fs.existsSync(f)) for (const ln of fs.readFileSync(f, 'utf8').split('\n')) { if (!ln) continue; const r = JSON.parse(ln); if (r.reportDate !== r.gameDate || r.gameDate < '2025-10-01') continue; covered.add(r.gameDate); if (r.status === 'Out' && r.sleeperId) listedOut.add(r.sleeperId + '|' + r.gameDate); } }
const rost = new Set(D.uni.rostered);
const GRP = { PG: 'G', SG: 'G', G: 'G', SF: 'F', PF: 'F', F: 'F', C: 'C' };
const grpsOf = (pid) => { const p = D.players[pid]; const set = new Set(((p && p.fantasy_positions) || (p && p.position ? [p.position] : [])).map(t => GRP[t]).filter(Boolean)); return set; };
const primGrp = (pid) => { const p = D.players[pid]; return (p && GRP[p.position]) || null; };
const grpCache = {}; const gOf = (pid) => grpCache[pid] || (grpCache[pid] = grpsOf(pid));
const overlap = (a, b) => { for (const x of gOf(a)) if (gOf(b).has(x)) return true; return false; };

// ---------- flatten rows, per-player annotations ----------
const rows = []; // all rows of players in logs
for (const pid in D.logs) D.logs[pid].forEach((g, i) => { g._i = i; rows.push(g); });
for (const pid in D.logs) {
  const L = D.logs[pid]; const playedMin = []; let lastPlayedDate = null; let pc = 0;
  const a = Math.pow(0.5, 1 / CFG.halfLife);
  const pg = []; // played games so far (for mu)
  for (const g of L) {
    // annotations BEFORE this game
    g.pc = pc; g.avgMin10 = pc ? S.mean(playedMin.slice(-CFG.usualWindow)) : null; g.lastPlayedDate = lastPlayedDate;
    // production-mirror mu: strictly before this game's date (played games before date)
    const prior = []; for (let k = pg.length - 1; k >= 0; k--) { if (pg[k].date >= g.date) continue; prior.push(pg[k]); if (prior.length >= CFG.ewmaMax) break; }
    // prior is newest-first
    if (prior.length) {
      const tgt = seasonOf(g.date); let w = 0, t = 0;
      for (let k = 0; k < prior.length; k++) { const ww = Math.pow(a, k) * (seasonOf(prior[k].date) === tgt ? 1 : CFG.priorSeasonWeight); w += ww; t += ww * prior[k].fp; }
      g.mu = t / w; g.nPrior = prior.length; g._prior = null;
      const shape = prior.slice(0, CFG.shapeN).map(x => x.fp);
      g._shape = shape; // newest-first, last 30 played
    } else { g.mu = null; g.nPrior = 0; }
    if (g.sp > 0) { pc++; playedMin.push(g.min); lastPlayedDate = g.date; pg.push(g); }
  }
}
// production parity check against lib/lockin/model.js
async function parity() {
  const M = await import(path.join(__dirname, '../../lib/lockin/model.js'));
  let maxd = 0, n = 0; const pids = D.uni.rostered.slice(0, 60);
  for (const pid of pids) { const L = D.logs[pid]; const lg = L.map(g => ({ date: g.date, fp: g.fp, sp: g.sp, complete: true, min: g.min }));
    const tg = L.filter(g => g.sp > 0 && g.season >= '2025' && g.mu != null).slice(5, 400).filter((_, i) => i % 7 === 0);
    for (const g of tg) { const d = M.nextGameDistribution(lg, g.date); maxd = Math.max(maxd, Math.abs(d.mean - g.mu)); n++; } }
  log(`parity: script mu vs lib/lockin/model.js nextGameDistribution on ${n} games, max |diff| = ${maxd.toExponential(2)}`);
  return maxd;
}

// ---------- team-game structure ----------
const tg = new Map(); // gameId|team -> rows
for (const g of rows) { if (g.season < '2025') continue; const k = g.gameId + '|' + g.team; if (!tg.has(k)) tg.set(k, []); tg.get(k).push(g); }
const teamGames = {}; // team -> [{key,date,gameId}] sorted
for (const [k, rs] of tg) { const r0 = rs[0]; (teamGames[r0.team] = teamGames[r0.team] || []).push({ key: k, date: r0.date, gameId: r0.gameId }); }
for (const t in teamGames) { teamGames[t].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); teamGames[t].forEach((x, i) => { x.idx = i; }); }
const tgIndex = new Map(); for (const t in teamGames) for (const x of teamGames[t]) tgIndex.set(x.key, x);
const rowOf = new Map(); for (const [k, rs] of tg) { const m = new Map(); for (const r of rs) m.set(r.pid, r); rowOf.set(k, m); }
const daysBetween = (a, b) => (new Date(b) - new Date(a)) / 864e5;
// usual candidates per team-game, ranked by average minutes of last 10 played games (top-minutes definition)
const usualTop = new Map(); // key -> array of rows (sorted desc by avgMin10), at most topK+1
for (const [k, rs] of tg) {
  const c = rs.filter(r => r.pc >= CFG.usualMinPlayed && r.lastPlayedDate && daysBetween(r.lastPlayedDate, r.date) <= CFG.usualRecencyDays);
  c.sort((a, b) => b.avgMin10 - a.avgMin10); usualTop.set(k, c.slice(0, CFG.topK + 1));
}
// usual starters per team-game (schedule starters, started >= 8 of previous 10 completed team games; D133/context.js)
const sgTeam = {}; for (const g of Object.values(D.games)) { if (g.status !== 'complete') continue; for (const s of ['home', 'away']) (sgTeam[g[s].team] = sgTeam[g[s].team] || []).push({ id: g.game_id, date: g.date, starters: g[s].starters || [] }); }
for (const t in sgTeam) sgTeam[t].sort((a, b) => a.date < b.date ? -1 : 1);
const usualStarterSet = new Map(); // key -> Set(pid)
const usualStarterSame = new Map(); // key -> true when all 10 previous team games are from the same season (what production's current-season schedule can see)
for (const t in sgTeam) { const L = sgTeam[t]; for (let i = 10; i < L.length; i++) { const cnt = new Map(); for (const g of L.slice(i - 10, i)) for (const id of g.starters) cnt.set(id, (cnt.get(id) || 0) + 1); usualStarterSame.set(L[i].id + '|' + t, L.slice(i - 10, i + 1).every(g => seasonOf(g.date) === seasonOf(L[i].date))); usualStarterSet.set(L[i].id + '|' + t, new Set([...cnt].filter(([, c]) => c >= 8).map(([id]) => id))); } }

// teammate-availability features for a row (works for any played row, tonight or historical)
function avail(r) {
  const k = r.gameId + '|' + r.team; const top = (usualTop.get(k) || []).filter(x => x.pid !== r.pid).slice(0, CFG.topK);
  if (top.length < CFG.topK) return null;
  const out = top.filter(x => x.sp === 0);
  const f = { n: out.length, nOv: out.filter(x => overlap(r.pid, x.pid)).length, nNov: out.filter(x => !overlap(r.pid, x.pid)).length };
  // fresh = the teammate played his previous team game; ongoing = he also missed it
  f.nFresh = out.filter(x => { const prev = x._i > 0 ? D.logs[x.pid][x._i - 1] : null; return prev && prev.sp > 0; }).length; f.nOngo = f.n - f.nFresh;
  const st = usualStarterSet.get(k);
  f.nSt = st ? [...st].filter(id => id !== r.pid && rowOf.get(k).get(id) && rowOf.get(k).get(id).sp === 0).length : null;
  // pre-tip: the same-day official report lists him Out (only where a same-day report exists for the date)
  const cov = covered.has(r.date);
  f.nOutPre = cov ? top.filter(x => listedOut.has(x.pid + '|' + r.date)).length : null;
  f.nStPre = cov && st ? [...st].filter(id => id !== r.pid && listedOut.has(id + '|' + r.date)).length : null;
  f.nStPreOv = cov && st ? [...st].filter(id => id !== r.pid && listedOut.has(id + '|' + r.date) && overlap(r.pid, id)).length : null;
  f.nStPreSS = f.nStPre != null && usualStarterSame.get(k) ? f.nStPre : null;
  f.nStDnpSS = st && usualStarterSame.get(k) ? f.nSt : null;
  f.nStFresh = st ? [...st].filter(id => { if (id === r.pid) return false; const rr = rowOf.get(k).get(id); if (!rr || rr.sp !== 0) return false; const prev = rr._i > 0 ? D.logs[id][rr._i - 1] : null; return prev && prev.sp > 0; }).length : null;
  // returners: top-3 teammate who plays tonight but missed >= 2 of this team's last 5 games
  const ti = tgIndex.get(k); let ret = 0;
  if (ti) { const prev = teamGames[r.team].slice(Math.max(0, ti.idx - CFG.returnWindow), ti.idx);
    for (const x of top) { if (x.sp <= 0) continue; const miss = prev.filter(p => { const rr = rowOf.get(p.key).get(x.pid); return rr && rr.sp === 0; }).length; if (miss >= CFG.returnMinMissed) ret++; } }
  f.nRet = ret;
  return f;
}
// feature per row cache
for (const r of rows) { if (r.season >= '2025' && r.sp > 0) r.av = avail(r); }

// ---------- opponent features ----------
// every played row with mu (>=5 prior) yields: resid (y-mu), raw fp, by opponent team
const oppRows = {}; // opp -> array of {date,gameId,resid,fp,grp}
for (const r of rows) { if (r.season < '2025' || r.sp <= 0 || r.mu == null || r.nPrior < CFG.oppMinPriorForResid) continue; (oppRows[r.opp] = oppRows[r.opp] || []).push({ date: r.date, gameId: r.gameId, resid: r.fp - r.mu, fp: r.fp, grp: primGrp(r.pid), season: r.season, pid: r.pid }); }
for (const o in oppRows) oppRows[o].sort((a, b) => a.date < b.date ? -1 : 1);
// league mean fp (played rows, season-to-date strictly before date) for the "raw relative to league" variant
const leagueByDate = (() => { const all = rows.filter(r => r.season >= '2025' && r.sp > 0).sort((a, b) => a.date < b.date ? -1 : 1); const dates = []; let s = 0, n = 0; let i = 0; const out = new Map();
  const ud = [...new Set(all.map(r => r.date))]; for (const d of ud) { out.set(d, n ? s / n : 15); while (i < all.length && all[i].date === d) { s += all[i].fp; n++; i++; } } return out; })();
function oppFeat(r) {
  const L = oppRows[r.opp] || []; const season = r.season;
  // rows of the opponent's most recent oppWindowGames games before this date, same season
  const before = L.filter(x => x.date < r.date && x.season === season);
  const gids = []; for (let i = before.length - 1; i >= 0 && gids.length < CFG.oppWindowGames; i--) if (!gids.includes(before[i].gameId)) gids.push(before[i].gameId);
  const win = before.filter(x => gids.includes(x.gameId)); const n = win.length;
  const sR = win.reduce((s, x) => s + x.resid, 0), sF = win.reduce((s, x) => s + x.fp, 0);
  const g = primGrp(r.pid); const wp = win.filter(x => x.grp && x.grp === g); const nP = wp.length; const sP = wp.reduce((s, x) => s + x.resid, 0);
  const lm = leagueByDate.get(r.date) ?? 15;
  return { oppN: n, oppResid: sR / (n + CFG.oppShrinkK), oppRaw: n ? (sF / n - lm) * n / (n + CFG.oppShrinkK) : 0, oppPos: sP / (nP + CFG.oppShrinkK / 3), oppPosN: nP, games: gids.length };
}

// ---------- target set ----------
const targets = [];
for (const pid of rost) { const L = D.logs[pid] || []; const played = L.filter(g => g.sp > 0);
  for (let i = 0; i < played.length; i++) { const g = played[i]; if (g.season !== '2025' && g.season !== '2026') continue; if (i < CFG.minPrior) continue; targets.push(g); } }
log('target games', targets.length, '2025:', targets.filter(g => g.season === '2025').length, '2026:', targets.filter(g => g.season === '2026').length, 'players', new Set(targets.map(g => g.pid)).size);

// EWMA-weighted mean of a per-row feature over the games feeding mu (same weights); only games whose feature is defined
function ewmaFeat(g, fn, fallback) {
  const L = D.logs[g.pid]; const a = Math.pow(0.5, 1 / CFG.halfLife); const tgt = seasonOf(g.date);
  let w = 0, t = 0, wAll = 0, k = 0;
  for (let i = g._i - 1; i >= 0 && k < CFG.ewmaMax; i--) { const x = L[i]; if (x.sp <= 0 || x.date >= g.date) continue; const ww = Math.pow(a, k) * (seasonOf(x.date) === tgt ? 1 : CFG.priorSeasonWeight); wAll += ww; const v = fn(x); if (v != null) { w += ww; t += ww * v; } k++; }
  return { val: w > 0 && w / wAll >= 0.5 ? t / w : fallback, cover: wAll ? w / wAll : 0 };
}
const T = [];
for (const g of targets) {
  const e0 = g.fp - g.mu; const f = g.av; const of = oppFeat(g);
  const t = { pid: g.pid, season: g.season, date: g.date, y: g.fp, mu: g.mu, e: e0, n: g.nPrior, av: f, ...of, shape: g._shape, min: g.min, min10: g.avgMin10 };
  T.push(t);
}
// league-average o over the training rows -> fallback for the window feature
const o25 = T.filter(t => t.season === '2025' && t.av).map(t => t.av.n);
const oMean = S.mean(o25); const ovMean = S.mean(T.filter(t => t.season === '2025' && t.av).map(t => t.av.nOv));
for (const t of T) { const g = D.logs[t.pid].find(x => x.date === t.date && x.sp > 0); t._g = g;
  const w = ewmaFeat(g, x => (x.av ? x.av.n : null), oMean); const wv = ewmaFeat(g, x => (x.av ? x.av.nOv : null), ovMean);
  t.oBar = w.val; t.oBarCover = w.cover; t.ovBar = wv.val; }

// ---------- helpers ----------
const byPlayer = (arr) => { const m = new Map(); for (const r of arr) { if (!m.has(r.pid)) m.set(r.pid, []); m.get(r.pid).push(r); } return [...m.values()]; };
function ols(arr, xf, ef = r => r.e) { // e = a + b x ; returns {b, a, n, xbar}
  const n = arr.length; let sx = 0, se = 0, sxx = 0, sxe = 0; for (const r of arr) { const x = xf(r), e = ef(r); sx += x; se += e; sxx += x * x; sxe += x * e; }
  const vx = sxx - sx * sx / n; const b = vx > 1e-12 ? (sxe - sx * se / n) / vx : 0; return { b, a: se / n - b * sx / n, n, xbar: sx / n };
}
function bootB(arr, xf, B = CFG.B) { // player-clustered bootstrap CI of the slope (refit each draw)
  const G = byPlayer(arr).map(rs => { let n = rs.length, sx = 0, se = 0, sxx = 0, sxe = 0; for (const r of rs) { const x = xf(r); sx += x; se += r.e; sxx += x * x; sxe += x * r.e; } return { n, sx, se, sxx, sxe }; });
  const out = []; for (let b = 0; b < B; b++) { let n = 0, sx = 0, se = 0, sxx = 0, sxe = 0; for (let i = 0; i < G.length; i++) { const g = G[Math.floor(rng() * G.length)]; n += g.n; sx += g.sx; se += g.se; sxx += g.sxx; sxe += g.sxe; } const vx = sxx - sx * sx / n; out.push(vx > 1e-12 ? (sxe - sx * se / n) / vx : 0); }
  return [S.quant(out, .025), S.quant(out, .975)];
}
const rmse = (a, f) => Math.sqrt(S.mean(a.map(r => (r.e - f(r)) ** 2))); const mae = (a, f) => S.mean(a.map(r => Math.abs(r.e - f(r))));
// evaluate: shift(r) is the additive forecast shift (0 for baseline). Returns metrics + clustered bootstrap CI of (base - aug) differences
function evalShift(test, shift, label) {
  const G = byPlayer(test).map(rs => ({ n: rs.length, sb: rs.reduce((s, r) => s + r.e ** 2, 0), sa: rs.reduce((s, r) => s + (r.e - shift(r)) ** 2, 0), ab: rs.reduce((s, r) => s + Math.abs(r.e), 0), aa: rs.reduce((s, r) => s + Math.abs(r.e - shift(r)), 0) }));
  const tot = G.reduce((a, g) => ({ n: a.n + g.n, sb: a.sb + g.sb, sa: a.sa + g.sa, ab: a.ab + g.ab, aa: a.aa + g.aa }), { n: 0, sb: 0, sa: 0, ab: 0, aa: 0 });
  const dR = [], dM = []; for (let b = 0; b < CFG.B; b++) { let n = 0, sb = 0, sa = 0, ab = 0, aa = 0; for (let i = 0; i < G.length; i++) { const g = G[Math.floor(rng() * G.length)]; n += g.n; sb += g.sb; sa += g.sa; ab += g.ab; aa += g.aa; } dR.push(Math.sqrt(sb / n) - Math.sqrt(sa / n)); dM.push(ab / n - aa / n); }
  const res = { label, n: tot.n, rmseBase: Math.sqrt(tot.sb / tot.n), rmseAug: Math.sqrt(tot.sa / tot.n), maeBase: tot.ab / tot.n, maeAug: tot.aa / tot.n };
  res.dRmse = res.rmseBase - res.rmseAug; res.dRmseCI = [S.quant(dR, .025), S.quant(dR, .975)]; res.dMae = res.maeBase - res.maeAug; res.dMaeCI = [S.quant(dM, .025), S.quant(dM, .975)];
  return res;
}
function showEval(r) { log(`  ${r.label}: n=${r.n}  RMSE ${fmt(r.rmseBase)} -> ${fmt(r.rmseAug)}  gain ${fmt(r.dRmse, 4)} [${fmt(r.dRmseCI[0], 4)}, ${fmt(r.dRmseCI[1], 4)}]  MAE ${fmt(r.maeBase)} -> ${fmt(r.maeAug)}  gain ${fmt(r.dMae, 4)} [${fmt(r.dMaeCI[0], 4)}, ${fmt(r.dMaeCI[1], 4)}]`); }
function meanCI(arr, f) { const G = byPlayer(arr).map(rs => ({ n: rs.length, s: rs.reduce((a, r) => a + f(r), 0) })); const out = []; for (let b = 0; b < CFG.B; b++) { let n = 0, s = 0; for (let i = 0; i < G.length; i++) { const g = G[Math.floor(rng() * G.length)]; n += g.n; s += g.s; } out.push(s / n); } const n = arr.length; return { m: arr.reduce((a, r) => a + f(r), 0) / n, ci: [S.quant(out, .025), S.quant(out, .975)], n }; }
const showM = (label, x) => log(`  ${label}: n=${x.n} mean ${fmt(x.m, 2)} [${fmt(x.ci[0], 2)}, ${fmt(x.ci[1], 2)}]`);

// ---------- main ----------
(async () => {
  await parity();
  const tr = T.filter(t => t.season === '2025'), te = T.filter(t => t.season === '2026');
  const trA = tr.filter(t => t.av), teA = te.filter(t => t.av);
  log(`\nBASELINE (production EWMA). train 2025 n=${tr.length}, test 2026 n=${te.length}`);
  log(`  RMSE train ${fmt(rmse(tr, () => 0))} test ${fmt(rmse(te, () => 0))}; MAE train ${fmt(mae(tr, () => 0))} test ${fmt(mae(te, () => 0))}; mean residual train ${fmt(S.mean(tr.map(r => r.e)), 3)} test ${fmt(S.mean(te.map(r => r.e)), 3)}`);
  log(`  rows with a defined teammate feature (>=3 usual teammates): train ${trA.length}/${tr.length}, test ${teA.length}/${te.length}`);
  log(`  window-feature coverage (share of EWMA weight with the feature defined) median train ${fmt(S.quant(trA.map(t => t.oBarCover), .5), 2)} test ${fmt(S.quant(teA.map(t => t.oBarCover), .5), 2)}; fallback used (<0.5) train ${trA.filter(t => t.oBarCover < .5).length}, test ${teA.filter(t => t.oBarCover < .5).length}`);

  // ===== Signal A =====
  log('\n=== SIGNAL A: teammate availability (top-3-minutes teammates, out = DNP tonight; oracle/tip-time information) ===');
  const dist = (arr, f) => { const m = {}; for (const r of arr) m[f(r)] = (m[f(r)] || 0) + 1; return JSON.stringify(m); };
  log('  distribution of #top-3 teammates out tonight: train', dist(trA, r => r.av.n), 'test', dist(teA, r => r.av.n));
  log('  residual (y - mu) by #out, 2025 train:'); for (const k of [0, 1, 2, 3]) { const s = trA.filter(r => r.av.n === k); if (s.length) showM('   out=' + k, meanCI(s, r => r.e)); }
  log('  residual by #out, 2026 test:'); for (const k of [0, 1, 2, 3]) { const s = teA.filter(r => r.av.n === k); if (s.length) showM('   out=' + k, meanCI(s, r => r.e)); }
  const specs = [
    ['A  tonight-out count (any position), shift b*(o_t - xbar)', r => r.av.n],
    ['A-ov tonight-out, position-overlapping teammates only', r => r.av.nOv],
    ['A-nov tonight-out, non-overlapping teammates only', r => r.av.nNov],
    ['A-fresh tonight-out, fresh absences (played previous team game)', r => r.av.nFresh],
    ['A-ongo tonight-out, ongoing absences (also missed previous team game)', r => r.av.nOngo],
    ['A-start tonight-out, usual STARTERS (>=8 of last 10 starts)', r => r.av.nSt],
    ['A-start-fresh usual starters DNP, fresh absences only', r => r.av.nStFresh],
    ['A-pre  top-3-minutes teammates listed OUT on the same-day official report (pre-tip)', r => r.av.nOutPre],
    ['A-start-pre usual STARTERS listed OUT on the same-day official report (pre-tip)', r => r.av.nStPre],
    ['A-start-pre-cap2 SHIP CANDIDATE (cap chosen on 2025 only): usual starters listed OUT pre-tip, count capped at 2', r => (r.av.nStPre == null ? null : Math.min(2, r.av.nStPre))],
    ['A-start-pre-ss  same-season subset of A-start-pre (what a current-season schedule alone can see)', r => r.av.nStPreSS],
    ['A-start-dnp-ss  same subset, oracle DNP', r => r.av.nStDnpSS],
    ['A-start-pre-ov usual starters listed OUT pre-tip, position-overlapping only', r => r.av.nStPreOv],
    ['A-ret  returners (top-3 teammate plays tonight, missed >=2 of last 5)', r => r.av.nRet],
    ['A-dev  deviation form o_t - EWMA-weighted o in the games feeding mu', r => r.av.n - r.oBar],
    ['A-dev-ov deviation form, overlapping teammates only', r => r.av.nOv - r.ovBar],
    ['A-hist EWMA-weighted o in the window alone (return-from-absence exposure)', r => r.oBar],
  ];
  const fits = {};
  for (const [label, xf] of specs) {
    const trS = trA.filter(r => xf(r) != null), teS = teA.filter(r => xf(r) != null);
    const f = ols(trS, xf); const ci = bootB(trS, xf); fits[label] = { f, xf };
    log(`\n  [${label}]`);
    log(`   fit 2025: n=${f.n}  b = ${fmt(f.b, 3)} [${fmt(ci[0], 3)}, ${fmt(ci[1], 3)}] pts per unit; xbar=${fmt(f.xbar, 3)}`);
    showEval(evalShift(teS, r => f.b * (xf(r) - f.xbar), 'test 2026 (shift applied to all test games with the feature)'));
    showEval(evalShift(trS, r => f.b * (xf(r) - f.xbar), 'train 2025 in-sample, for reference'));
  }
  // joint model: tonight out + window exposure, both free
  { const lab = 'A-joint  e = a + b1*o_t + b2*oBar'; const xs = r => [r.av.n, r.oBar];
    // 2-variable OLS via normal equations
    const solve = (arr) => { const X = arr.map(r => [1, ...xs(r)]), y = arr.map(r => r.e); const k = 3; const A = Array.from({ length: k }, () => new Array(k).fill(0)), b = new Array(k).fill(0); X.forEach((x, i) => { for (let a = 0; a < k; a++) { b[a] += x[a] * y[i]; for (let c = 0; c < k; c++) A[a][c] += x[a] * x[c]; } });
      for (let i = 0; i < k; i++) { let p = i; for (let j = i + 1; j < k; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; for (let j = i + 1; j < k; j++) { const f = A[j][i] / A[i][i]; for (let c = i; c < k; c++) A[j][c] -= f * A[i][c]; b[j] -= f * b[i]; } }
      const beta = new Array(k).fill(0); for (let i = k - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < k; c++) s -= A[i][c] * beta[c]; beta[i] = s / A[i][i]; } return beta; };
    const beta = solve(trA); const G = byPlayer(trA); const bs = []; for (let b = 0; b < 400; b++) { const s = []; for (let i = 0; i < G.length; i++) s.push(...G[Math.floor(rng() * G.length)]); bs.push(solve(s)); }
    const ci = j => [S.quant(bs.map(x => x[j]), .025), S.quant(bs.map(x => x[j]), .975)];
    log(`\n  [${lab}] fit 2025 n=${trA.length}: b1(o_t)=${fmt(beta[1], 3)} [${ci(1).map(x => fmt(x, 3))}]  b2(oBar)=${fmt(beta[2], 3)} [${ci(2).map(x => fmt(x, 3))}]  (400 draws)`);
    const m1 = trA.reduce((s, r) => s + r.av.n, 0) / trA.length, m2 = trA.reduce((s, r) => s + r.oBar, 0) / trA.length;
    showEval(evalShift(teA, r => beta[1] * (r.av.n - m1) + beta[2] * (r.oBar - m2), 'test 2026'));
    fits.joint = { beta, m1, m2 }; }

  // indicator version of the primary and the effect inside affected games
  log('\n  -- effect within affected games (2026 test; 2025 shown for reference) for primary A, b fitted on 2025 --');
  const fA = fits[specs[0][0]].f;
  for (const [nm, arr] of [['2026', teA], ['2025', trA]]) {
    const out1 = arr.filter(r => r.av.n >= 1), out0 = arr.filter(r => r.av.n === 0);
    showM(`${nm} >=1 top-3 teammate out: residual before`, meanCI(out1, r => r.e));
    showM(`${nm} >=1 out: residual after  (e - b*(o-xbar))`, meanCI(out1, r => r.e - fA.b * (r.av.n - fA.xbar)));
    showM(`${nm} no top-3 teammate out: residual before`, meanCI(out0, r => r.e));
    showM(`${nm} no one out: residual after`, meanCI(out0, r => r.e - fA.b * (r.av.n - fA.xbar)));
  }
  // returners
  log('\n  -- return from absence (A-ret) --');
  for (const [nm, arr] of [['2025', trA], ['2026', teA]]) { const rr = arr.filter(r => r.av.nRet >= 1 && r.av.n === 0); showM(`${nm} returner tonight (>=1) and nobody out: residual`, meanCI(rr, r => r.e)); const rr2 = arr.filter(r => r.av.nRet >= 1 && r.av.n === 0 && r.oBar - 0 >= 0.6); showM(`${nm}   ... and window out-exposure oBar>=0.6`, rr2.length ? meanCI(rr2, r => r.e) : { n: 0, m: NaN, ci: [NaN, NaN] }); }
  // later-season robustness: restrict to after 2025-11-15 (candidates' histories are complete)
  { const late = r => r.date >= '2025-11-15'; const trL = trA.filter(late), teL = teA; const f = ols(trL, r => r.av.n); const ci = bootB(trL, r => r.av.n);
    log(`\n  robustness (train restricted to dates >= 2025-11-15): n=${trL.length} b=${fmt(f.b, 3)} [${fmt(ci[0], 3)}, ${fmt(ci[1], 3)}]`); showEval(evalShift(teL, r => f.b * (r.av.n - f.xbar), 'test 2026')); }
  // reverse split: fit on 2026-first-half would be leakage; instead 2025 split-half stability
  { const h1 = trA.filter(r => r.date < '2026-02-01'), h2 = trA.filter(r => r.date >= '2026-02-01'); const a = ols(h1, r => r.av.n), b = ols(h2, r => r.av.n); log(`  stability within 2025 season: b before 2026-02-01 ${fmt(a.b, 3)} (n=${h1.length}), after ${fmt(b.b, 3)} (n=${h2.length})`); }

  // calibration on affected games
  log('\n  -- calibration of the forecast distribution on affected games (2026 test) --');
  const quantSample = (r) => { const m = S.mean(r.shape); const sample = r.shape.map(x => r.mu + CFG.widen * (x - m)); return sample; };
  const calib = (arr, shiftf) => { let z = [], inb = 0, low = 0, hi = 0, sds = []; for (const r of arr) { if (!r.shape || r.shape.length < CFG.minShape) continue; const s = quantSample(r).map(x => x + shiftf(r)); const sd = Math.sqrt(S.mean(s.map(x => (x - (r.mu + shiftf(r))) ** 2))); const p10 = S.quant(s, .1), p90 = S.quant(s, .9); z.push((r.y - (r.mu + shiftf(r))) / sd); sds.push(sd); if (r.y < p10) low++; else if (r.y > p90) hi++; else inb++; } const n = z.length; return { n, zsd: S.sd(z), zmean: S.mean(z), below10: low / n, above90: hi / n, inside: inb / n, meanSd: S.mean(sds) }; };
  const pc = (c) => `n=${c.n} z-mean ${fmt(c.zmean, 2)} z-sd ${fmt(c.zsd, 3)} (1 = calibrated) below-p10 ${fmt(c.below10, 3)} above-p90 ${fmt(c.above90, 3)} (0.10 each) mean forecast sd ${fmt(c.meanSd, 2)}`;
  const aff = teA.filter(r => r.av.n >= 1), non = teA.filter(r => r.av.n === 0);
  log('   affected, baseline:        ', pc(calib(aff, () => 0))); log('   affected, shifted:         ', pc(calib(aff, r => fA.b * (r.av.n - fA.xbar))));
  log('   unaffected, baseline:      ', pc(calib(non, () => 0))); log('   unaffected, shifted:       ', pc(calib(non, r => fA.b * (r.av.n - fA.xbar))));
  const affTr = trA.filter(r => r.av.n >= 1); log('   affected 2025 train, baseline: ', pc(calib(affTr, () => 0)));


  // ===== ship-candidate report: effects inside affected games, calibration, by count =====
  { const cap = r => (r.av.nStPre == null ? null : Math.min(2, r.av.nStPre)); const xf = cap; const trS = trA.filter(r => xf(r) != null), teS = teA.filter(r => xf(r) != null); const f = ols(trS, xf); const sh = r => f.b * (xf(r) - f.xbar);
    log(`\n  -- SHIP CANDIDATE (usual starters listed Out pre-tip, count capped at 2): train n=${trS.length}, test n=${teS.length}; b=${fmt(f.b, 3)} xbar=${fmt(f.xbar, 3)} --`);
    log('   distribution of count: train', dist(trS, xf), 'test', dist(teS, xf));
    for (const [nm, arr] of [['2026', teS], ['2025', trS]]) { for (const k of [0, 1, 2]) { const g = arr.filter(r => (k === 2 ? xf(r) >= 2 : xf(r) === k)); if (!g.length) continue; showM(`${nm} count${k === 2 ? '>=2' : '=' + k}: residual before`, meanCI(g, r => r.e)); showM(`${nm} count${k === 2 ? '>=2' : '=' + k}: residual after`, meanCI(g, r => r.e - sh(r))); } }
    const aff2 = teS.filter(r => xf(r) >= 1), non2 = teS.filter(r => xf(r) === 0);
    log('   calibration (2026):'); log('    affected, baseline:  ', pc(calib(aff2, () => 0))); log('    affected, shifted:   ', pc(calib(aff2, sh))); log('    unaffected, baseline:', pc(calib(non2, () => 0))); log('    unaffected, shifted: ', pc(calib(non2, sh)));
    // residual SD by group after the shift vs forecast sd
    log(`    residual SD after shift: affected ${fmt(S.sd(aff2.map(r => r.e - sh(r))), 2)} (n=${aff2.length}), unaffected ${fmt(S.sd(non2.map(r => r.e - sh(r))), 2)} (n=${non2.length})`);
    { const ss = teS.filter(r => r.av.nStPreSS != null), cx = teS.filter(r => r.av.nStPreSS == null);
      log(`   split of the 2026 test by what a current-season-only schedule can see (b, xbar from the 2025 fit above):`);
      showEval(evalShift(ss, sh, `      same-season usual starters available (n=${ss.length})`)); showEval(evalShift(cx, sh, `      first ~10 team games, history reaches into last season (n=${cx.length})`)); }
    // by-player-role: does the shift help starters and bench alike? split by player's own minutes
    for (const [nm, g] of [['own avg minutes >= 28', r => r.min10 >= 28], ['own avg minutes < 28', r => r.min10 < 28]]) { const sub = teS.filter(g); const ff = ols(trS.filter(g), xf); log(`    ${nm}: n test ${sub.length}, b(2025 same split) ${fmt(ff.b, 2)}`); showEval(evalShift(sub, r => ff.b * (xf(r) - ff.xbar), '      test 2026')); }
  }

  // ===== controls =====
  log('\n=== CONTROLS ===');
  // (1) is the gain a mean-level artefact? 2026 baseline residual mean is negative; give BOTH forecasts the oracle test-mean correction
  const recentre = (arr, xf, f, lab) => { const sh = r => f.b * (xf(r) - f.xbar); const mb = S.mean(arr.map(r => r.e)), ma = S.mean(arr.map(r => r.e - sh(r)));
    const tmp = arr.map(r => ({ ...r, e: r.e - mb })); const tmpA = arr.map(r => ({ ...r, e: r.e })); showEval(evalShift(arr.map(r => ({ ...r, e: r.e - mb })), r => sh(r) - (mb - ma) * 0 - (ma - mb) + 0 * 1, lab)); void tmpA; void tmp; };
  // simpler and exact: compare RMSE of (e - mean(e)) vs RMSE of (e - shift - mean(e - shift)) = within-sample dispersion only
  const within = (arr, sh) => { const m0 = S.mean(arr.map(r => r.e)), m1 = S.mean(arr.map(r => r.e - sh(r))); return [Math.sqrt(S.mean(arr.map(r => (r.e - m0) ** 2))), Math.sqrt(S.mean(arr.map(r => (r.e - sh(r) - m1) ** 2)))]; };
  for (const [lab, xf] of [['A (top-3-minutes, DNP)', r => r.av.n], ['A-start (usual starters, DNP)', r => r.av.nSt], ['A-start-pre (listed Out)', r => r.av.nStPre]]) {
    const trS = trA.filter(r => xf(r) != null), teS = teA.filter(r => xf(r) != null); const f = ols(trS, xf); const [b0, b1] = within(teS, r => f.b * (xf(r) - f.xbar));
    // bootstrap CI of the within-sample (level-removed) RMSE gain, player-clustered
    const G = byPlayer(teS); const d = []; for (let b = 0; b < 1000; b++) { const rs = []; for (let i = 0; i < G.length; i++) rs.push(...G[Math.floor(rng() * G.length)]); const [x0, x1] = within(rs, r => f.b * (xf(r) - f.xbar)); d.push(x0 - x1); }
    log(`  level removed (each forecast's own 2026 mean error subtracted; oracle): ${lab}: n=${teS.length} RMSE ${fmt(b0)} -> ${fmt(b1)} gain ${fmt(b0 - b1, 4)} [${fmt(S.quant(d, .025), 4)}, ${fmt(S.quant(d, .975), 4)}]`);
  }
  // (2) incremental value of the return/window term over tonight-out alone (paired player-clustered bootstrap, 2026)
  { const a = fits[specs[0][0]].f, jt = fits.joint; const sh1 = r => a.b * (r.av.n - a.xbar), sh2 = r => jt.beta[1] * (r.av.n - jt.m1) + jt.beta[2] * (r.oBar - jt.m2);
    const G = byPlayer(teA).map(rs => ({ n: rs.length, s1: rs.reduce((s, r) => s + (r.e - sh1(r)) ** 2, 0), s2: rs.reduce((s, r) => s + (r.e - sh2(r)) ** 2, 0) })); const d = [];
    for (let b = 0; b < CFG.B; b++) { let n = 0, s1 = 0, s2 = 0; for (let i = 0; i < G.length; i++) { const g = G[Math.floor(rng() * G.length)]; n += g.n; s1 += g.s1; s2 += g.s2; } d.push(Math.sqrt(s1 / n) - Math.sqrt(s2 / n)); }
    const tot = G.reduce((a2, g) => ({ n: a2.n + g.n, s1: a2.s1 + g.s1, s2: a2.s2 + g.s2 }), { n: 0, s1: 0, s2: 0 });
    log(`  incremental RMSE gain of adding the window-exposure (return) term to tonight-out alone, 2026 n=${tot.n}: ${fmt(Math.sqrt(tot.s1 / tot.n) - Math.sqrt(tot.s2 / tot.n), 4)} [${fmt(S.quant(d, .025), 4)}, ${fmt(S.quant(d, .975), 4)}]`); }
  // (3) returners vs non-returners among games where nobody usual is out tonight
  for (const [nm, arr] of [['2025', trA], ['2026', teA]]) { const r1 = arr.filter(r => r.av.n === 0 && r.av.nRet >= 1), r0 = arr.filter(r => r.av.n === 0 && r.av.nRet === 0);
    const G1 = byPlayer(arr.filter(r => r.av.n === 0)); const d = []; for (let b = 0; b < CFG.B; b++) { let s1 = 0, n1 = 0, s0 = 0, n0 = 0; for (let i = 0; i < G1.length; i++) for (const r of G1[Math.floor(rng() * G1.length)]) { if (r.av.nRet >= 1) { s1 += r.e; n1++; } else { s0 += r.e; n0++; } } d.push(s1 / n1 - s0 / n0); }
    log(`  ${nm} nobody out tonight: returner games n=${r1.length} mean resid ${fmt(S.mean(r1.map(r => r.e)), 2)} vs non-returner n=${r0.length} ${fmt(S.mean(r0.map(r => r.e)), 2)}; difference ${fmt(S.mean(r1.map(r => r.e)) - S.mean(r0.map(r => r.e)), 2)} [${fmt(S.quant(d, .025), 2)}, ${fmt(S.quant(d, .975), 2)}]`); }
  // (4) time-split inside 2025: fit before 2026-01-01, test after (does the shift generalise within a season?)
  { const a = trA.filter(r => r.date < '2026-01-01'), b2 = trA.filter(r => r.date >= '2026-01-01'); const f = ols(a, r => r.av.n);
    showEval(evalShift(b2, r => f.b * (r.av.n - f.xbar), `A, fit 2025 pre-2026-01-01 (n=${a.length}, b=${fmt(f.b, 3)}), test 2025 rest`));
    const a2 = tr.filter(r => r.date < '2026-01-01'), b3 = tr.filter(r => r.date >= '2026-01-01'); const fb = ols(a2, r => r.oppResid); showEval(evalShift(b3, r => fb.b * (r.oppResid - fb.xbar), `B, fit 2025 pre-2026-01-01 (n=${a2.length}, b=${fmt(fb.b, 3)}), test 2025 rest`)); }
  { const fb = ols(tr, r => r.oppResid); for (const [nm, g] of [['2025 dates < 2025-11-25 (comparable to the 2026 test window)', r => r.date < '2025-11-25'], ['2025 dates 2025-11-25 .. 2025-12-31', r => r.date >= '2025-11-25' && r.date < '2026-01-01'], ['2025 dates >= 2026-01-01', r => r.date >= '2026-01-01']]) { const sub = tr.filter(g); showEval(evalShift(sub, r => fb.b * (r.oppResid - fb.xbar), `B in-sample b=${fmt(fb.b, 2)}, ${nm}`)); log(`     sd of x in that slice ${fmt(S.sd(sub.map(r => r.oppResid)), 3)}, median opponent rows ${S.quant(sub.map(r => r.oppN), .5)}`); }
    log(`     2026 test slice: sd of x ${fmt(S.sd(te.map(r => r.oppResid)), 3)}, median opponent rows ${S.quant(te.map(r => r.oppN), .5)}`); }
  // (5) pre-tip coverage
  log(`  same-day official report coverage of target games: train ${trA.filter(r => r.av.nOutPre != null).length}/${trA.length}, test ${teA.filter(r => r.av.nOutPre != null).length}/${teA.length}`);
  log('  listed-OUT pre-tip vs DNP, usual starters (excl. self): agreement. 2026 test games n with feature:', teA.filter(r => r.av.nStPre != null && r.av.nSt != null).length, ' mean count DNP', fmt(S.mean(teA.filter(r => r.av.nStPre != null && r.av.nSt != null).map(r => r.av.nSt)), 3), ' mean count listed-out', fmt(S.mean(teA.filter(r => r.av.nStPre != null && r.av.nSt != null).map(r => r.av.nStPre)), 3));

  // ===== Signal B =====
  log('\n=== SIGNAL B: opponent strength (rolling, same-season, strictly before the game date) ===');
  log(`  opponent window: last ${CFG.oppWindowGames} opponent games, shrink k=${CFG.oppShrinkK} rows (position k=${CFG.oppShrinkK / 3}); rows contributing need >=${CFG.oppMinPriorForResid} prior games`);
  log('  feature availability: median opponent rows in window train', S.quant(tr.map(r => r.oppN), .5), 'test', S.quant(te.map(r => r.oppN), .5), '; games with 0 opp rows: train', tr.filter(r => r.oppN === 0).length, 'test', te.filter(r => r.oppN === 0).length);
  const bspecs = [
    ['B  opponent points allowed OVER EXPECTATION (mean residual of opposing players), shrunk', r => r.oppResid],
    ['B-raw opponent raw fantasy points allowed per opposing player-game minus league mean, shrunk', r => r.oppRaw],
    ['B-pos opponent points-over-expectation allowed to the player\'s position group, shrunk', r => r.oppPos],
  ];
  const bf = {};
  for (const [label, xf] of bspecs) {
    const f = ols(tr, xf); const ci = bootB(tr, xf); bf[label] = f;
    log(`\n  [${label}]`);
    log(`   x (2025) sd ${fmt(S.sd(tr.map(xf)), 3)}; spearman(x, e) 2025 ${fmt(S.spearman(tr.map(xf), tr.map(r => r.e)), 3)}, 2026 ${fmt(S.spearman(te.map(xf), te.map(r => r.e)), 3)}`);
    log(`   fit 2025: n=${f.n}  b = ${fmt(f.b, 3)} [${fmt(ci[0], 3)}, ${fmt(ci[1], 3)}]`);
    showEval(evalShift(te, r => f.b * (xf(r) - f.xbar), 'test 2026'));
    // effect inside extreme-opponent games (top / bottom decile of x in test)
    const xs = te.map(xf).sort((a, b) => a - b); const lo = xs[Math.floor(xs.length * .1)], hi = xs[Math.floor(xs.length * .9)];
    showM('   2026 games vs weakest-defence decile (x high) residual', meanCI(te.filter(r => xf(r) >= hi), r => r.e)); showM('   2026 games vs strongest-defence decile (x low) residual', meanCI(te.filter(r => xf(r) <= lo), r => r.e));
  }

  // ===== combined A + B (only reported; B has no standing unless it passes alone) =====
  { const lab = 'A + B'; const xa = r => r.av.n, xb = r => r.oppResid; const trC = trA, teC = teA;
    const a = ols(trC, xa), b = ols(trC, xb); log(`\n  [${lab}] (each coefficient fitted separately on 2025)`); showEval(evalShift(teC, r => a.b * (xa(r) - a.xbar) + b.b * (xb(r) - b.xbar), 'test 2026')); }
  log('\ndone. B =', CFG.B, 'bootstrap draws (player-clustered), seed', CFG.seed);
})();

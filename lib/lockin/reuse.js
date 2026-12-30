/**
 * "Lock it, or use the spot": what an unlocked score is worth against giving it up and using
 * the spot again. A spot banks one score a week and can be tried night after night, so its value
 * is an optimal-stopping problem with several candidates and no going back: walking the tips
 * backwards, v = max(leave it, E[max(score, v after the game)]), each game weighted by the
 * player's chance of playing. Two games that overlap cannot share a spot.
 *
 * The team's plan gives every player to one spot only (a score counts once): the best player for
 * each spot, then each spare player where they add the most. Every choice of which held scores to
 * keep is priced that way, so a bench player wanted in another spot is never counted twice.
 * Pure: no clock, no network, no lock state of its own.
 */
import { maxWeightAssign } from "./assign.js";
import { eligible } from "./policy.js";
import { recalibrateBeat } from "./recalibrate.js";
import { pBeatAny } from "./rivals.js";

export const REUSE = Object.freeze({
  /** Minutes from a listed start until that spot can be used again (sequence.js finalAfterMinutes). */
  finalAfterMinutes: 150,
  /**
   * Points a bench player must add to be worth starting early, and points passing a start must cost
   * to set the deadline. From the 2022-2026 replay (scripts/lockin/reuse_backtest.mjs): about five
   * such deadlines a week, for most of what acting on every small gain would bank.
   */
  minAdd: 0.5,
  minCost: 0.25,
  /**
   * A real shot: a bench player is named only with at least these chances of topping the score this
   * week and of a next game worth locking. Picked on 2022-2024, where every floor up to this one banks
   * the same within noise (0.62 a week over the old rule, 0.76 with none) and 15% drops to 0.26; on
   * 2025, not used to pick it, 1.42 against 1.13 (reuse_backtest.mjs).
   */
  minBeat: 0.3,
  minLock: 0.1,
  /** A lock closer than this many of the player's SDs is marginal: only then does somebody else's start matter. */
  marginal: 0.25,
  /** Up to this many held scores every keep / give-up combination is priced; above it, one change at a time. */
  maxExact: 4,
});

const MIN = 60000;
const ms = (d) => Date.parse(`${d}T12:00:00Z`);

/** Sorted sample with suffix sums, so E[max(Y, v)] is a binary search. */
export function distOf(sample) {
  const y = Float64Array.from(sample).sort();
  const n = y.length;
  const suf = new Float64Array(n + 1);
  for (let i = n - 1; i >= 0; i--) suf[i] = suf[i + 1] + y[i];
  return { y, suf, n };
}
/** Index of the first value at or above v. */
function lower(d, v) {
  let lo = 0;
  let hi = d.n;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (d.y[m] < v) lo = m + 1;
    else hi = m;
  }
  return lo;
}
const eMax = (d, v) => {
  const i = lower(d, v);
  return (i * v + d.suf[i]) / d.n;
};
const shareAtLeast = (d, v) => (d.n - lower(d, v)) / d.n;

/**
 * A player's games as spot uses: { pid, t (order), end, date, at (ms or null), p, d }. A game with no
 * listed start counts as filling its whole date, so it never shares a spot with another that day.
 */
export function usesOf(p) {
  return p.games.map((g) => {
    const known = Number.isFinite(g.at);
    const t = known ? g.at : ms(g.date);
    return { pid: p.id, t, end: known ? t + REUSE.finalAfterMinutes * MIN : t + 20 * 60 * MIN, date: g.date, at: known ? g.at : null, p: g.p, d: p.d, live: false };
  });
}

/** Backward walk over a spot's games (sorted by t): v[i] is the spot's value from game i on. */
export function walkSpot(uses) {
  const n = uses.length;
  const v = new Float64Array(n + 1);
  const after = new Float64Array(n);
  const next = new Int32Array(n);
  const take = new Uint8Array(n);
  for (let i = n - 1; i >= 0; i--) {
    const g = uses[i];
    let j = i + 1;
    while (j < n && uses[j].t < g.end) j++;
    after[i] = v[j];
    next[i] = j;
    const use = g.p * eMax(g.d, v[j]) + (1 - g.p) * v[i + 1];
    take[i] = g.live || use > v[i + 1] + 1e-9 ? 1 : 0;
    v[i] = take[i] ? use : v[i + 1];
  }
  return { value: v[0], after, take, next };
}
/** The games the walk really starts, one after another, while no score is kept. */
function startsOf(uses) {
  const { take, next } = walkSpot(uses);
  const out = [];
  for (let i = 0; i < uses.length; i = take[i] ? next[i] : i + 1) if (take[i]) out.push(uses[i]);
  return out;
}
const merge = (a, b) => [...a, ...b].sort((x, y) => x.t - y.t);

/**
 * The best plan for a set of open spots. open: [{ index, label, live? (uses of a game that is on),
 * next? (the use its starter is in the lineup for) }];
 * pool: prepared players; allow(player, spotIndex, use) -> false bars one game from one spot.
 * Returns { value, chains: Map index -> { uses, value, first } }.
 */
export function planSpots(open, pool, allow = null) {
  if (!open.length) return { value: 0, chains: new Map() };
  // a starter's next game is theirs in that spot: nobody else is started over it
  const clear = (p, s, u) => !s.next || s.next.pid === p.id || u.end <= s.next.t || u.t >= s.next.end;
  const usesFor = (p, s) => (allow || s.next ? p.uses.filter((u) => clear(p, s, u) && (!allow || allow(p, s.index, u))) : p.uses);
  const base = open.map((s) => s.live ?? []);
  const baseV = base.map((u) => (u.length ? walkSpot(u).value : 0));
  // a player whose game is on stays in that spot; everyone else is weighed for every spot
  const W = open.map((s, i) =>
    pool.map((p) => {
      if (p.pin != null && p.pin !== s.index) return -Infinity;
      if (!eligible(p.positions, s.label)) return -Infinity;
      if (!allow && !s.next && !base[i].length) return p.solo > 0 ? p.solo : -Infinity;
      const u = usesFor(p, s);
      const g = u.length ? walkSpot(base[i].length ? merge(base[i], u) : u).value - baseV[i] : 0;
      return g > 0 ? g : -Infinity;
    }),
  );
  const A = maxWeightAssign(W);
  const taken = new Set();
  const chains = open.map((s, i) => {
    const j = A.assign[i];
    if (j < 0) return { uses: base[i], value: baseV[i], first: null };
    taken.add(j);
    const uses = merge(base[i], usesFor(pool[j], s));
    return { uses, value: walkSpot(uses).value, first: pool[j] };
  });
  // which spots a spare player can reach by moving the others along (path over eligibility)
  const n = open.length;
  const step = open.map((_, a) => open.map((s, b) => a === b || (!open[a].live && (chains[a].first ? eligible(chains[a].first.positions, s.label) : true))));
  for (let k = 0; k < n; k++) for (let a = 0; a < n; a++) if (step[a][k]) for (let b = 0; b < n; b++) if (step[k][b]) step[a][b] = true;
  const spare = pool.filter((p, j) => !taken.has(j)).sort((a, b) => b.solo - a.solo);
  for (const p of spare) {
    let best = null;
    for (let i = 0; i < n; i++) {
      if (p.pin != null && p.pin !== open[i].index) continue;
      if (!open.some((s, a) => step[a][i] && eligible(p.positions, s.label))) continue;
      const u = usesFor(p, open[i]);
      if (!u.length) continue;
      const uses = merge(chains[i].uses, u);
      const value = walkSpot(uses).value;
      const gain = value - chains[i].value;
      if (gain > 1e-9 && (!best || gain > best.gain)) best = { i, uses, value, gain };
    }
    if (best) chains[best.i] = { ...chains[best.i], uses: best.uses, value: best.value };
  }
  return { value: chains.reduce((t, c) => t + c.value, 0), chains: new Map(open.map((s, i) => [s.index, chains[i]])) };
}

/** Shortest chain of spot changes that lets `positions` into spot `to`; null when there is none. */
export function movesInto(positions, to, spots) {
  const byIndex = new Map(spots.map((s) => [s.index, s]));
  const prev = new Map([[to, null]]);
  const queue = [to];
  while (queue.length) {
    const i = queue.shift();
    if (eligible(positions, byIndex.get(i).label)) {
      const out = [];
      for (let k = i; prev.get(k) != null; k = prev.get(k)) if (byIndex.get(k).playerId) out.push({ playerId: byIndex.get(k).playerId, from: byIndex.get(k).label, to: byIndex.get(prev.get(k)).label });
      return out;
    }
    for (const s of spots) if (!prev.has(s.index) && s.movable && eligible(s.positions || [], byIndex.get(i).label)) (prev.set(s.index, i), queue.push(s.index));
  }
  return null;
}

/**
 * spots: my unlocked spots, [{ index, label, playerId, x (a score that stands unless given up, else
 *   null), positions, live ({ sample, end } when the game is on), sd (of the player's games), since
 *   (ms, when that score was final) }];
 * players: everyone who can still play this week, [{ id, name, positions, sample, status, starter,
 *   games: [{ date, at (ms|null), p }] }], games not started yet, soonest first.

 * gone: bench games already started this week, [{ positions, sample, p, at, end }];
 * taken: Map id -> ms, players the board starts in another spot, and when.
 * Returns { value, keep: Set of ids to keep, held: Map playerId -> row, starts: [{ playerId, index, at, date }] }.
 * row: { index, x, lock, ifLock, ifReuse (points of the whole lineup), value, gain (this spot's), ownAt,
 *   ownDate, returns, takers, passed, by, deadlineAt } - see spotFacts.
 */
export function planReuse({ spots, players, minAdd = REUSE.minAdd, minCost = REUSE.minCost, minBeat = REUSE.minBeat, minLock = REUSE.minLock, gone = [], taken = new Map(), facts = true }) {
  const pool = preparePool(players, spots);
  const byId = new Map(pool.map((p) => [p.id, p]));
  const openAt = spots.map((s) => (s.live ? { index: s.index, label: s.label, live: [{ pid: s.playerId, t: -Infinity, end: s.live.end, date: null, at: null, p: 1, d: distOf(s.live.sample), live: true }] } : { index: s.index, label: s.label, next: s.x == null ? byId.get(s.playerId)?.uses[0] : undefined }));
  const held = spots.filter((s) => s.x != null);
  const n = held.length;
  const bitOf = new Map(held.map((s, b) => [s.index, b]));
  const memo = new Map(); // mask bit set: that held score is kept
  const openOf = (mask) => openAt.filter((o) => !bitOf.has(o.index) || !((mask >> bitOf.get(o.index)) & 1));
  const poolOf = (mask) => {
    const kept = new Set(held.filter((_, b) => (mask >> b) & 1).map((s) => s.playerId));
    return kept.size ? pool.filter((p) => !kept.has(p.id)) : pool;
  };
  const kept = (mask) => held.reduce((t, s, b) => t + ((mask >> b) & 1 ? s.x : 0), 0);
  const total = (mask) => {
    if (!memo.has(mask)) memo.set(mask, kept(mask) + planSpots(openOf(mask), poolOf(mask)).value);
    return memo.get(mask);
  };
  let best = (1 << n) - 1;
  if (n <= REUSE.maxExact) {
    for (let m = 0; m < 1 << n; m++) if (total(m) > total(best) + 1e-9) best = m;
  } else {
    for (let moved = true, guard = 0; moved && guard < 2 * n; guard++) {
      moved = false;
      let to = best;
      for (let b = 0; b < n; b++) if (total(best ^ (1 << b)) > total(to) + 1e-9) to = best ^ (1 << b);
      if (to !== best) ((best = to), (moved = true));
    }
    for (let b = 0; b < n; b++) total(best ^ (1 << b));
  }
  const keepSet = (mask) => new Set(held.filter((_, b) => (mask >> b) & 1).map((s) => s.playerId));
  if (!facts) return { value: total(best), keep: keepSet(best) };

  const bestWith = (b, keep) => [...memo.keys()].filter((m) => ((m >> b) & 1) === keep).reduce((a, m) => (a == null || memo.get(m) > memo.get(a) ? m : a), null);
  const rows = held.map((s, b) => {
    const own = byId.get(s.playerId)?.games[0] ?? null;
    const useMask = bestWith(b, 0);
    const ifLock = memo.get(bestWith(b, 1));
    const ifReuse = memo.get(useMask);
    return { s, useMask, own, index: s.index, x: s.x, ifLock, ifReuse, lock: ifLock >= ifReuse, value: ifReuse - ifLock + s.x, gain: ifReuse - ifLock, ownAt: Number.isFinite(own?.at) ? own.at : null, ownDate: own?.date ?? null, returns: !!byId.get(s.playerId)?.uses.length, takers: [], passed: [], by: null, deadlineAt: null };
  });
  // Spots being used are settled one after another on one lineup: a taker claimed by one is needed
  // there for the next, and the next one's moves start from the changed lineup.
  const lineup = spots.map((x) => ({ index: x.index, label: x.label, playerId: x.playerId, positions: x.positions, movable: !x.live && !(x.x > 0) }));
  const starts = [];
  const direct = (r) => pool.filter((p) => !p.starter && isEarly(p.games[0], r.own) && eligible(p.positions, r.s.label)).reduce((t, p) => Math.max(t, p.solo), 0);
  const using = rows.filter((r) => !r.lock).sort((a, b) => direct(b) - direct(a));
  const waiting = new Map(using.map((r) => [r.index, r]));
  const claimed = new Set();
  const settle = (r) => spotFacts(r, { open: openOf(r.useMask), pool: poolOf(r.useMask), lineup, waiting, claimed, taken, minAdd, minCost, minBeat, minLock });
  for (const r of using) {
    waiting.delete(r.index);
    settle(r);
    if (!r.by) continue;
    claimed.add(r.by.playerId);
    starts.push({ playerId: r.by.playerId, index: r.index, at: r.by.at, date: r.by.date });
    applyMoves(lineup, r.index, r.by);
  }
  // A locked spot claims nobody. A clear lock can wait for its player's own next game; a marginal one
  // names who could use the spot instead, until the first such start has gone (never a weaker one after it).
  for (const r of rows.filter((x) => x.lock)) {
    const later = settle(r);
    const near = r.s.sd > 0 && -r.gain / r.s.sd < REUSE.marginal;
    if (!near || firstStartGone(r, { gone, later, lineup, minAdd, minBeat, minLock })) Object.assign(r, { takers: [], by: null, deadlineAt: null });
  }
  // one spot each: a player started in one spot is needed there on every other card
  for (const r of using)
    for (const t of r.takers.filter((x) => x !== r.by && claimed.has(x.playerId))) {
      r.takers = r.takers.filter((x) => x !== t);
      r.passed.unshift({ playerId: t.playerId, name: t.name, at: t.at, date: t.date, add: t.add, reason: "needed" });
    }
  const publish = ({ s: _s, useMask: _m, own: _o, ...r }) => r;
  return { value: total(best), keep: keepSet(best), starts, held: new Map(rows.map((r) => [r.s.playerId, publish(r)])) };
}

/** Players ready for the plan: a distribution, their uses, and what each is worth alone. */
export function preparePool(players, spots = []) {
  // whoever is in a spot without a score to keep stays there (the lineup as set, like the rest of the board)
  const stays = new Map(spots.filter((s) => s.live || (s.x == null && s.playerId)).map((s) => [s.playerId, s.index]));
  return players
    .filter((p) => p.games.length && p.sample?.length)
    .map((p) => {
      const q = { ...p, d: distOf(p.sample) };
      if (stays.has(p.id)) q.pin = stays.get(p.id);
      q.uses = usesOf(q).filter((u) => u.p > 0);
      q.solo = q.uses.length ? walkSpot(q.uses).value : 0;
      return q;
    });
}

/** Does game g start before the holder's own next one? No own game left: any game this week does. */
function isEarly(g, own) {
  if (!own) return true;
  return Number.isFinite(g.at) && Number.isFinite(own.at) ? g.at < own.at : g.date < own.date;
}

/** The lineup once `by` is in spot `index`, the others moved along. */
function applyMoves(lineup, index, by) {
  let hole = lineup.find((l) => l.index === index);
  for (const m of [...by.moves].reverse()) {
    const from = lineup.find((l) => l.playerId === m.playerId);
    Object.assign(hole, { playerId: from.playerId, positions: from.positions, movable: true });
    hole = from;
  }
  Object.assign(hole, { playerId: by.playerId, positions: by.positions ?? [], movable: true });
}

/** Most added first; those within `level` points of the most are level, so the better chance of a score to keep leads. */
function bestFirst(takers, level) {
  const top = Math.max(...takers.map((t) => t.add));
  const near = (t) => (top - t.add < level ? 1 : 0);
  return [...takers].sort((a, b) => near(b) - near(a) || (near(a) ? b.pLock - a.pLock : 0) || b.add - a.add);
}

/**
 * Who could use one held spot before its player's own next game (writes takers, passed, by and
 * deadlineAt onto the row). Waiting past a start and giving the score up later is the same plan with
 * this spot shut until then, so a player adds the plan with the spot open early to them alone minus
 * the plan with it shut, and a start costs the plan open now minus the plan shut through it.
 * by / deadlineAt: the first start whose passing costs at least minCost, and the best taker at it.
 */
function spotFacts(r, { open, pool, lineup, waiting, claimed, taken, minAdd, minCost, minBeat, minLock }) {
  const { s, own } = r;
  const bench = pool.filter((p) => !p.starter && Number.isFinite(p.games[0].at) && isEarly(p.games[0], own));
  if (!bench.length) return [];
  // a spot settled later in the pass is still shut until its own player's next game
  const shutElsewhere = (i, u) => waiting.has(i) && isEarly(u, waiting.get(i).own);
  const openTo = (who, from = -Infinity, players = pool) => planSpots(open, players, (p, i, u) => !shutElsewhere(i, u) && (i !== s.index || !isEarly(u, own) || (who.has(p.id) && u.t > from)));
  const shut = openTo(new Set());
  const later = shut.chains.get(s.index).uses;
  // The plan ties a player to one spot. A bench player tried here for one game is free again unless that
  // score is kept: the game's gain here, less what they add elsewhere times the chance it is kept.
  const started = new Set([...shut.chains.values()].flatMap((c) => startsOf(c.uses)));
  const tryOut = (p) => {
    const [u] = p.uses;
    const elsewhere = [...shut.chains].find(([i, c]) => i !== s.index && c.uses.some((x) => x.pid === p.id))?.[1];
    if (!u || (elsewhere && started.has(u))) return 0;
    const here = merge(later.filter((x) => x.pid !== p.id || elsewhere), [u]);
    const w = walkSpot(here);
    const keep = u.p * shareAtLeast(p.d, w.after[here.indexOf(u)]);
    const lost = elsewhere ? Math.max(0, shut.value - openTo(new Set(), -Infinity, pool.filter((x) => x !== p)).value) : 0;
    return w.value - walkSpot(here.filter((x) => x !== u)).value - keep * lost;
  };
  const takers = [];
  for (const p of bench) {
    const g = p.games[0];
    const row = { playerId: p.id, name: p.name, at: g.at, date: g.date };
    const moves = movesInto(p.positions, s.index, lineup);
    if (!moves) continue;
    if (!(g.p > 0)) {
      r.passed.push({ ...row, reason: "out" });
      continue;
    }
    // on the spot by itself, before asking whether they are wanted elsewhere
    const others = later.filter((u) => u.pid !== p.id);
    const all = merge(others, p.uses);
    const walk = walkSpot(all);
    const alone = walk.value - walkSpot(others).value;
    const line = walk.after[all.findIndex((u) => u.pid === p.id)];
    const { pBeat, pLock } = shot(p.d, p.games, s.x, line);
    if (alone < minAdd || pBeat < minBeat || pLock < minLock) {
      r.passed.push({ ...row, add: alone, reason: "low" });
      continue;
    }
    const add = claimed.has(p.id) || taken.get(p.id) <= g.at ? 0 : Math.max(openTo(new Set([p.id])).value - shut.value, tryOut(p));
    if (add < minAdd) {
      r.passed.push({ ...row, add, reason: "needed" });
      continue;
    }
    takers.push({ ...row, positions: p.positions, add, gamesLeft: p.uses.length, line, pBeat, pLock, status: p.status ?? null, moves });
  }
  r.passed.sort((a, b) => (b.add ?? -1) - (a.add ?? -1));
  if (!takers.length) return later;
  r.takers = bestFirst(takers, minAdd);
  const ids = new Set(takers.map((t) => t.playerId));
  const best = (from) => Math.max(openTo(ids, from).value, shut.value + takers.reduce((t, x) => (x.at > from ? Math.max(t, x.add) : t), 0));
  const now = best(-Infinity);
  const tips = [...new Set(takers.map((t) => t.at))].sort((a, b) => a - b);
  for (const at of tips) {
    const left = at === tips.at(-1) ? shut.value : best(at);
    if (now - left < minCost && at !== tips.at(-1)) continue;
    r.by = bestFirst(takers.filter((t) => t.at === at), minAdd)[0];
    r.deadlineAt = at;
    break;
  }
  return later;
}

/** Chances that a player's games top x at least once, and that the next one reaches `line` (worth locking). */
function shot(d, games, x, line) {
  return { pBeat: recalibrateBeat(pBeatAny(games.map((g) => ({ pPlay: g.p })), shareAtLeast(d, x))), pLock: games[0].p * shareAtLeast(d, line) };
}

/**
 * Did a start that was worth this spot already go by since the score was final? Read from the week's
 * games, so it needs no memory of what the board said before. later: the spot's games still to come.
 */
function firstStartGone(r, { gone, later, lineup, minAdd, minBeat, minLock }) {
  if (!Number.isFinite(r.s.since)) return false;
  return gone.some((g) => {
    if (!(g.at >= r.s.since) || !isEarly(g, r.own) || !movesInto(g.positions, r.index, lineup)) return false;
    const d = distOf(g.sample);
    const uses = [{ pid: null, t: g.at, end: g.at + REUSE.finalAfterMinutes * MIN, p: g.p, d }, ...later];
    const walk = walkSpot(uses);
    const { pBeat, pLock } = shot(d, [g], r.s.x, walk.after[0]);
    return walk.value - walkSpot(later).value >= minAdd && pBeat >= minBeat && pLock >= minLock;
  });
}

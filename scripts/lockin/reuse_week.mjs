/**
 * One team's lock-in week played out tip by tip, for the lock-or-use-the-spot backtest
 * (reuse_backtest.mjs) and its simulation check. At every listed start the policy sees finished
 * scores, tonight's availability at that start and nothing later. The lineup is the plan's; only
 * the lock rule differs between runs.
 */
import { fileURLToPath } from "node:url";
const WT = fileURLToPath(new URL("../../", import.meta.url));
const { planSpots, usesOf, distOf, walkSpot } = await import(`${WT}lib/lockin/reuse.js`);
const { eligible } = await import(`${WT}lib/lockin/policy.js`);
const { maxWeightAssign } = await import(`${WT}lib/lockin/assign.js`);
const FINAL = 150 * 60000;
export const LABELS = ["PG", "SG", "SF", "PF", "C", "UTIL", "UTIL"];

/**
 * players: [{ id, positions, games: [{ t, date, plays, fp }] }] with outcomes; view(p, T) ->
 * { sample, model, p: [chance per game left] } as known at T; rule(ctx) -> Set of held player ids to keep.
 * start: optional { slots: [{ playerId, x }], T0 } to begin mid-week.
 */
export function playWeek({ players, view, rule, start = null, onDecision = null }) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const slots = LABELS.map((label, index) => ({ index, label, pid: start?.slots[index]?.playerId ?? null, x: start?.slots[index]?.x ?? null, locked: false, liveEnd: null, fp: null }));
  const T0 = start?.T0 ?? -Infinity;
  const times = [...new Set(players.flatMap((p) => p.games.map((g) => g.t)))].filter((t) => t >= T0).sort((a, b) => a - b);
  for (const T of times) {
    for (const s of slots) if (s.liveEnd != null && s.liveEnd <= T) Object.assign(s, { x: s.fp, liveEnd: null, fp: null });
    const done = new Set(slots.filter((s) => s.locked).map((s) => s.pid));
    // what is known now: this start's availability; later games by chance
    const pool = [];
    for (const p of players) {
      if (done.has(p.id)) continue;
      const g = p.games.filter((x) => x.t >= T);
      if (!g.length) continue;
      const v = view(p, T);
      const q = { id: p.id, positions: p.positions, sample: v.sample, model: v.model, games: g.map((x, i) => ({ t: x.t, at: x.t, date: x.date, p: x.t === T ? (x.plays ? 1 : 0) : v.p[i] })) };
      q.starter = slots.some((s) => s.pid === p.id && (s.liveEnd != null || s.x > 0));
      q.d = distOf(q.sample);
      q.uses = usesOf(q).filter((u) => u.p > 0);
      q.solo = q.uses.length ? walkSpot(q.uses).value : 0;
      const live = slots.find((s) => s.pid === p.id && s.liveEnd != null);
      if (live) q.pin = live.index;
      pool.push(q);
    }
    const open = slots.filter((s) => !s.locked);
    // a live game counts at its forecast (the in-game projection is not in the cache)
    const spots = open.map((s) => ({ index: s.index, label: s.label, playerId: s.pid, positions: byId.get(s.pid)?.positions ?? [], x: s.liveEnd == null ? s.x : null, live: s.liveEnd != null ? { sample: view(byId.get(s.pid), T).sample, end: s.liveEnd } : null }));
    const keep = rule({ T, spots, pool, slots, byId });
    const heldNow = open.filter((s) => s.liveEnd == null && s.x != null && s.x > 0);
    if (onDecision) onDecision({ T, spots, pool, keep });
    const keepSlots = new Set(heldNow.filter((s) => keep.has(s.pid)).map((s) => s.index));
    const keepIds = new Set(heldNow.filter((s) => keep.has(s.pid)).map((s) => s.pid));
    // a score that waits: its spot is shut for this start only, and the plan knows it opens later
    const waitIds = keep.wait ?? new Set();
    // keep.shut: spots the caller holds to a named lineup at this start
    const shutNow = new Set([...heldNow.filter((s) => waitIds.has(s.pid)).map((s) => s.index), ...(keep.shut ?? [])]);
    const named = keep.starts ?? [];
    const namedIds = new Set(named.map((x) => x.playerId));
    const plan = planSpots(
      spots.filter((s) => !keepSlots.has(s.index) && !named.some((x) => x.index === s.index)).map((s) => ({ index: s.index, label: s.label, live: s.live ? [{ pid: s.playerId, t: -Infinity, end: s.live.end, p: 1, d: distOf(s.live.sample), live: true }] : undefined })),
      pool.filter((p) => !keepIds.has(p.id) && !namedIds.has(p.id)),
      shutNow.size ? (p, i, u) => !(shutNow.has(i) && u.t === T) : null,
    );
    for (const id of waitIds) keepIds.add(id);
    const starters = named.map((x) => ({ pid: x.playerId, gain: 50 }));
    for (const [idx, c] of plan.chains) {
      if (slots[idx].liveEnd != null) continue;
      const now = c.uses.filter((u) => u.t === T);
      if (!now.length) continue;
      const rest = walkSpot(c.uses.filter((u) => u.t !== T)).value;
      const top = now.map((u) => ({ pid: u.pid, gain: walkSpot(c.uses.filter((w) => w.t !== T || w === u)).value - rest })).sort((a, b) => b.gain - a.gain)[0];
      if (top.gain > 1e-9) starters.push(top);
    }
    // seat them: kept scores first, then tonight's starters, then scores nobody has displaced yet
    const free = open.filter((s) => s.liveEnd == null);
    const cand = [];
    for (const s of heldNow) {
      const own = byId.get(s.pid).games.some((g) => g.t === T);
      if (keepIds.has(s.pid)) cand.push({ pid: s.pid, w: 1e5 + s.x, x: s.x, lock: own });
      else if (!own) cand.push({ pid: s.pid, w: s.x / 1000, x: s.x });
    }
    for (const g of starters) if (!cand.some((c) => c.pid === g.pid)) cand.push({ pid: g.pid, w: 100 + g.gain, start: true });
    const A = cand.length ? maxWeightAssign(free.map((s) => cand.map((c) => (eligible(byId.get(c.pid).positions, s.label) ? c.w + (s.label === "UTIL" ? 0 : 1e-3) + (s.pid === c.pid ? 1e-4 : 0) : -Infinity)))) : { assign: free.map(() => -1) };
    free.forEach((s, i) => {
      const c = A.assign[i] >= 0 ? cand[A.assign[i]] : null;
      if (!c) Object.assign(s, { pid: null, x: null });
      else if (c.start) {
        const g = byId.get(c.pid).games.find((x) => x.t === T);
        if (g.plays) Object.assign(s, { pid: c.pid, x: null, fp: g.fp, liveEnd: T + FINAL });
        else Object.assign(s, { pid: c.pid, x: null });
      } else Object.assign(s, { pid: c.pid, x: c.x, locked: !!c.lock });
    });
  }
  return slots.reduce((t, s) => t + (s.liveEnd != null ? s.fp : (s.x ?? 0)), 0);
}

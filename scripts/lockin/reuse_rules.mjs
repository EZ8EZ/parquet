/** The two lock rules under test, given the state playWeek builds. */
import { fileURLToPath } from "node:url";
const WT = fileURLToPath(new URL("../../", import.meta.url));
const { planReuse } = await import(`${WT}lib/lockin/reuse.js`);
const { chooseLocks, holderHoldValue } = await import(`${WT}lib/lockin/policy.js`);
const heldOf = (spots) => spots.filter((s) => s.x != null && s.x > 0 && !s.live);

/** D131 / D137 as index.js feeds it: next game taken as played unless ruled out, one player a spot. */
export function oldRule({ spots, pool }) {
  const held = heldOf(spots);
  if (!held.length) return new Set();
  const byId = new Map(pool.map((p) => [p.id, p]));
  const modelAt = (id) => byId.get(id).model;
  const view = (p) => ({ id: p.id, positions: p.positions, games: p.games.map((g, i) => ({ date: g.date, plays: i === 0 ? g.p > 0 : null, ...(i === 0 ? { p: g.p } : {}) })), x: null, inSlot: false, done: false });
  const withGames = held.filter((s) => byId.has(s.playerId));
  // a final score that stands is the plan's business under both rules (planReuse)
  const keep = new Set([...newRule({ spots, pool })].filter((id) => !byId.has(id)));
  if (withGames.length) {
    const holders = withGames.map((s) => {
      const v = { ...view(byId.get(s.playerId)), x: s.x, inSlot: true };
      v.holdW = holderHoldValue(v, 0, modelAt);
      return v;
    });
    const skip = new Set([...withGames.map((s) => s.playerId), ...spots.filter((s) => s.live).map((s) => s.playerId)]);
    const others = pool.filter((p) => !skip.has(p.id)).map(view);
    const dn = pool.map((p) => p.games[0].date).sort()[0];
    for (const h of chooseLocks({ openLabels: spots.map((s) => s.label), holders, others, dn, modelAt }).perHolder) if (h.locks) keep.add(h.id);
  }
  return keep;
}

// the backtest's manager may rearrange unplayed spots freely, so nobody is tied to one
const planInput = ({ spots, pool }) => ({ spots: spots.map((s) => (s.x > 0 || s.live ? { ...s, sd: pool.find((p) => p.id === s.playerId)?.model.dist.sd } : { ...s, x: null, playerId: null })), players: pool });

export function newRule(ctx) {
  if (!heldOf(ctx.spots).length) return new Set();
  return planReuse({ ...planInput(ctx), facts: false }).keep;
}

/**
 * The new rule as the board acts on it: a score given up is let go only at its deadline (the first
 * start whose passing costs `minCost`), or at its own player's next game (`wait` on the returned set). A
 * marginal lock is asked about once: its first such start. cuts: { minAdd, minCost, minBeat, minLock };
 * counts: { decisions, uses }.
 */
export const boardRule = (cuts, counts = null, asked = new Set()) => (ctx) => {
  const held = heldOf(ctx.spots);
  if (!held.length) return new Set();
  const plan = planReuse({ ...planInput(ctx), ...cuts });
  const keep = new Set(plan.keep);
  keep.wait = new Set();
  // the board names who to start at this deadline, and in which spot
  keep.starts = plan.starts.filter((x) => x.at === ctx.T);
  const own = new Map(ctx.pool.map((p) => [p.id, p.games[0].t]));
  for (const s of held) {
    const r = plan.held.get(s.playerId);
    const key = `${s.playerId}|${s.x}`;
    if (counts && r.deadlineAt === ctx.T && own.has(s.playerId) && !(r.lock && asked.has(key))) {
      counts.decisions += 1;
      counts.uses += r.lock ? 0 : 1;
      asked.add(key);
    }
    if (!keep.has(s.playerId) && own.has(s.playerId) && own.get(s.playerId) > ctx.T && !(r.deadlineAt != null && r.deadlineAt <= ctx.T)) keep.wait.add(s.playerId);
  }
  return keep;
};

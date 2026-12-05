/**
 * Steady banked scores (D168). Sleeper's matchups endpoint does not always agree with itself:
 * in the lineup snapshots of 3-4 Dec 2026 (one read every 10 minutes) about 7% of daytime reads
 * gave a different starters_points value for the same slot, 30 of the league's 100 slots, e.g.
 * 24 on 26 reads and 9 on 2 for one slot. A board built from a stray read showed a lock that was
 * not there (or hid one) until the next refresh. So the live week is read more than once and
 * each slot keeps the value most reads agree on.
 *
 * Pure: `reads` are parsed matchups arrays (null for a failed read), the first being the plain
 * read. A roster's slots are voted only across reads that have the same starters for it (a read
 * with another lineup votes on nothing for that roster); a tie keeps the first read's value. ->
 * { matchups, disputed: [{ rosterId, slot, values: { value: count } }] }, `matchups` being the
 * first usable read with voted values and `points` moved by the same amount.
 */
const key = (x) => (x == null ? "null" : String(Math.round(Number(x) * 100) / 100));

export function steadyMatchups(reads) {
  const ok = (reads || []).filter((r) => Array.isArray(r) && r.length);
  if (!ok.length) return { matchups: null, disputed: [] };
  const [base, ...rest] = ok;
  if (!rest.length) return { matchups: base, disputed: [] };
  const disputed = [];
  const matchups = base.map((m) => {
    const sp = m.starters_points;
    if (!Array.isArray(sp) || !Array.isArray(m.starters)) return m;
    const lineup = m.starters.join(",");
    const peers = rest.map((r) => r.find((x) => x.roster_id === m.roster_id)).filter((x) => x && Array.isArray(x.starters_points) && (x.starters || []).join(",") === lineup);
    if (!peers.length) return m;
    let changed = false;
    const voted = sp.map((v, i) => {
      const counts = new Map();
      for (const val of [v, ...peers.map((p) => p.starters_points[i])]) counts.set(key(val), (counts.get(key(val)) || 0) + 1);
      if (counts.size === 1) return v;
      disputed.push({ rosterId: m.roster_id, slot: i, values: Object.fromEntries(counts) });
      let best = key(v);
      for (const [k, c] of counts) if (c > counts.get(best)) best = k;
      if (best === key(v)) return v;
      changed = true;
      return peers.map((p) => p.starters_points[i]).find((x) => key(x) === best);
    });
    if (!changed) return m;
    const delta = voted.reduce((s, x, i) => s + (Number(x) || 0) - (Number(sp[i]) || 0), 0);
    return { ...m, starters_points: voted, ...(typeof m.points === "number" ? { points: Math.round((m.points + delta) * 100) / 100 } : {}) };
  });
  return { matchups, disputed };
}

/** Extra reads of the live week (beyond the plain one) the loader makes for the vote. */
export const STEADY_READS = 2;

/**
 * WHAT A TRADE DOES TO A LINEUP, NOW AND LATER (D269). Pure and small: it runs in the browser on every
 * tap, on the file the daily job writes (scripts/trade/make-shape.mjs). No reads, no Next imports.
 *
 * Only the best seven score, so a side is never the sum of its players: fill the seven slots before
 * and after, and take the difference.
 *   now    each player's banked points in a week he plays, and how often he plays one, over the rest of the season
 *   later  for each of the next three seasons, what the 30 past players closest to him in price and age did
 *
 * The figures are honest about size and doubt, both measured on replayed trades (docs/DECISIONS.md D269):
 * `shrink` is how much of a forecast change came true, and the spread around it grows with the change.
 */
export const LATER = Object.freeze([
  { shrink: 0.7, spread: 3.9, growth: 1.02 },
  { shrink: 0.75, spread: 4.8, growth: 0.9 },
  { shrink: 0.63, spread: 6.5, growth: 0.77 },
]);
/**
 * D275: a first is worth where it lands, and that turns on whether its first owner misses the playoffs
 * (picks 1 to 6). Next summer's draft follows this season's finish; the two after it lean back to the
 * league's own rate, by how often teams here that missed once missed again (13 of 18 a year on, 7 of 12 two on).
 */
export const FINISH_HOLDS = Object.freeze([1, 0.5, 0.25]);
const BLEND = 60;
const evenly = (list, n) => Array.from({ length: n }, (_, i) => list[Math.floor(((i + 0.5) * list.length) / n)]);
/** Early and late outcomes in one list, `chance` of it early. */
export const blendFirsts = (early, late, chance) => {
  const n = Math.round(chance * BLEND);
  return [...evenly(early, n), ...evenly(late, BLEND - n)];
};
/** This season: fewer weeks left, less time for luck to even out. */
export const nowDoubt = (weeksLeft) => ({ shrink: 0.83, spread: 7.2 - 0.164 * Math.min(16, weeksLeft), growth: 0.57 });
/** Under a point a week the direction was a coin flip in every season tested, so it reads "even". */
export const EVEN = 1;
const WEEKS = 128;
const FUTURES = 200;

const BIT = { PG: 1, SG: 2, SF: 4, PF: 8, C: 16 };
export const ANY_POSITION = 31;
export const maskOf = (positions) => (positions ?? []).reduce((m, p) => m | (BIT[p] ?? 0), 0);

// ---- packed outcomes: three characters each (points in a week he plays, share of weeks played, positions)
const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const AT = Object.fromEntries([...A].map((c, i) => [c, i]));
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const pack = (outcomes) => outcomes.map((o) => A[clamp(Math.round(o.points), 0, 63)] + A[Math.round(clamp(o.share, 0, 1) * 63)] + A[o.mask ?? 0]).join("");
export function unpack(s) {
  const out = [];
  for (let i = 0; i + 2 < s.length; i += 3) out.push({ points: AT[s[i]], share: AT[s[i + 1]] / 63, mask: AT[s[i + 2]] });
  return out;
}

// ---- steady random numbers: the same player always meets the same luck, so a trade changes only what it changes
function rng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (id) => [...String(id)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) | 0, 7);
/** n numbers in [0,1), one from each n-th of the range, shuffled. */
function spreadDraws(id, salt, n) {
  const r = rng(hash(`${id}|${salt}`));
  const u = Float32Array.from({ length: n }, (_, i) => (i + r()) / n);
  for (let i = n - 1; i > 0; i--) {
    const k = Math.floor(r() * (i + 1));
    [u[i], u[k]] = [u[k], u[i]];
  }
  return u;
}

/**
 * The best seven: PG, SG, SF, PF, C and two any-position slots. Takes players from the best down while
 * everyone taken can still be seated (exact for this shape of problem).
 */
export function bestSeven(values, masks, order = values.map((_, i) => i).sort((a, b) => values[b] - values[a])) {
  const seat = new Int16Array(7).fill(-1);
  let total = 0;
  let n = 0;
  let seen = 0;
  const place = (i) => {
    for (let s = 0; s < 7; s++) {
      if ((s < 5 && !((masks[i] >> s) & 1)) || seen & (1 << s)) continue;
      seen |= 1 << s;
      if (seat[s] < 0 || place(seat[s])) {
        seat[s] = i;
        return true;
      }
    }
    return false;
  };
  for (const i of order) {
    if (!(values[i] > 0)) break;
    seen = 0;
    if (!place(i)) continue;
    total += values[i];
    if (++n === 7) break;
  }
  return total;
}

function nowTotal(assets) {
  const v = assets.map((a) => a.points);
  const masks = assets.map((a) => a.mask);
  const order = v.map((_, i) => i).sort((a, b) => v[b] - v[a]);
  const luck = assets.map((a) => (a.weekLuck ??= spreadDraws(a.id, "week", WEEKS)));
  let t = 0;
  for (let w = 0; w < WEEKS; w++) t += bestSeven(v, masks, order.filter((i) => luck[i][w] < assets[i].share));
  return t / WEEKS;
}

function laterTotal(assets, h) {
  let total = 0;
  const live = assets.filter((a) => a.later[h].length);
  const which = live.map((a) => (a.pastLuck ??= spreadDraws(a.id, "past", FUTURES)));
  const plays = live.map((a) => (a.playLuck ??= spreadDraws(a.id, "play", FUTURES)));
  const values = new Array(live.length);
  const masks = new Array(live.length);
  for (let f = 0; f < FUTURES; f++) {
    live.forEach((a, i) => {
      const o = a.later[h][Math.floor(which[i][f] * a.later[h].length)];
      values[i] = plays[i][f] < o.share ? o.points : 0;
      masks[i] = o.mask || a.mask;
    });
    total += bestSeven(values, masks);
  }
  return total / FUTURES;
}

/** The normal curve's area below z. */
export function normalCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const p = 0.3989423 * Math.exp((-z * z) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

/**
 * One season's change as shown, from the forecast change: the points, how likely the direction is, and
 * where 8 in 10 trades like it land. "same" when no lineup changes at all.
 */
export function reading(raw, { shrink, spread, growth }) {
  const points = shrink * raw;
  const sd = Math.hypot(spread, growth * raw);
  const way = Math.abs(raw) < 0.05 ? "same" : Math.abs(points) < EVEN ? "even" : points > 0 ? "up" : "down";
  return { points, way, chance: normalCdf(Math.abs(points) / sd), low: points - 1.28 * sd, high: points + 1.28 * sd };
}

/** Straight line between the grid's points, flat past its ends. */
export function onCurve(grid, ys, x) {
  if (x <= grid[0]) return ys[0];
  for (let i = 1; i < grid.length; i++) if (x <= grid[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - grid[i - 1])) / (grid[i] - grid[i - 1]);
  return ys.at(-1);
}

/** Reads the daily file once: assets are built on first use and kept. */
export function shapeReader(file) {
  const cache = new Map();
  const base = new Map();
  const player = (id) => {
    if (!cache.has(id)) {
      const p = file.players[id];
      cache.set(id, p ? { id, mask: p.m, points: p.b, share: p.a, later: p.f.map(unpack) } : null);
    }
    return cache.get(id);
  };
  /** The chance a first lands in picks 1 to 6; null for other rounds and unknown firsts. Ids are season-round-first owner. */
  const topSix = (id) => {
    const [draft, round, owner] = String(id).split("-");
    return round === "1" ? (file.firsts?.chance[owner]?.[Number(draft) - Number(file.season) - 1] ?? null) : null;
  };
  // a pick plays from the season after its draft, as the players taken in that round have; before it, nobody
  const pick = (p) => {
    const key = `pick:${p.id}`;
    if (!cache.has(key)) {
      const chance = p.round === 1 ? topSix(p.id) : null;
      const rounds = chance == null ? file.picks[p.round] : [0, 1, 2].map((t) => pack(blendFirsts(unpack(file.firsts.early[t]), unpack(file.firsts.late[t]), chance)));
      const later = [1, 2, 3].map((h) => {
        const years = Number(file.season) + h - Number(p.season);
        return years < 0 || !rounds ? [] : unpack(rounds[Math.min(years, rounds.length - 1)]);
      });
      cache.set(key, rounds ? { id: key, mask: ANY_POSITION, points: 0, share: 0, later } : null);
    }
    return cache.get(key);
  };
  const totals = (rosterId, assets) => ({ now: nowTotal(assets), later: [0, 1, 2].map((h) => laterTotal(assets, h)) });

  /**
   * One team's change. `roster`, `out` and `into` are player ids; the picks are { id, season, round }.
   * Null when a piece is not in the file, or is not where the deal says it is: a number would be wrong.
   */
  function side({ rosterId, roster, out, into, picksOut = [], picksIn = [] }) {
    const curve = file.curves[rosterId];
    const inn = [...into.map(player), ...picksIn.map(pick)];
    const gone = [...out.map(player), ...picksOut.map(pick)];
    if (!curve || [...inn, ...gone].some((a) => !a) || out.some((id) => !roster.includes(id)) || into.some((id) => roster.includes(id))) return null;
    const sent = new Set(out);
    const stay = roster.filter((id) => !sent.has(id)).map(player).filter(Boolean);
    const plain = picksOut.length === 0;
    const key = `${rosterId}|${roster.join()}`;
    if (plain && !base.has(key)) base.set(key, totals(rosterId, roster.map(player).filter(Boolean)));
    const before = plain ? base.get(key) : totals(rosterId, [...stay, ...gone]);
    const after = totals(rosterId, [...stay, ...inn]);
    const doubt = nowDoubt(file.weeksLeft);
    const now = reading(after.now - before.now, doubt);
    // under a point the odds would be moving on a coin flip
    const moved = now.way === "up" || now.way === "down" ? now.points : 0;
    const odds = (ys) => ({ from: onCurve(file.grid, ys, 0), to: onCurve(file.grid, ys, moved) });
    const alone = (list) => list.reduce((s, a) => s + a.points * a.share, 0);
    return {
      now: { ...now, paper: doubt.shrink * (alone(inn) - alone(gone)), title: odds(curve[0]), playoffs: odds(curve[1]) },
      later: LATER.map((d, h) => reading(after.later[h] - before.later[h], d)),
    };
  }

  // D272: the finder's quick look at this season. One best seven of each player's average week, no luck drawn.
  const quick = (roster) => {
    const all = roster.map(player).filter(Boolean);
    const total = (list) => bestSeven(list.map((a) => a.points * a.share), list.map((a) => a.mask));
    const before = total(all);
    const { shrink } = nowDoubt(file.weeksLeft);
    return (out, into) => shrink * (total([...all.filter((a) => !out.includes(a.id)), ...into.map(player)]) - before);
  };
  return { side, quick, topSix, weekPoints: (id) => file.players[id]?.b ?? null, weeksLeft: file.weeksLeft };
}

const isNum = (x) => typeof x === "number" && Number.isFinite(x);
/** Why the daily file is unusable, or null. */
export function shapeProblem(f) {
  if (!f || typeof f !== "object") return "not an object";
  if (!/^\d{4}$/.test(String(f.season ?? ""))) return "season";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(f.asOf ?? ""))) return "asOf";
  if (!Number.isInteger(f.weeksLeft) || f.weeksLeft < 0) return "weeksLeft";
  if (!Array.isArray(f.grid) || f.grid.length < 3 || !f.grid.every((x, i) => isNum(x) && (i === 0 || x > f.grid[i - 1]))) return "grid";
  const curves = Object.entries(f.curves ?? {});
  if (curves.length < 2) return "curves";
  for (const [id, c] of curves) {
    if (!Array.isArray(c) || c.length !== 2 || !c.every((ys) => Array.isArray(ys) && ys.length === f.grid.length && ys.every((y) => isNum(y) && y >= 0 && y <= 1))) return `curve ${id}`;
  }
  const players = Object.entries(f.players ?? {});
  if (players.length < 20) return "players";
  for (const [id, p] of players) {
    if (!Number.isInteger(p.m) || !isNum(p.b) || !isNum(p.a) || p.a < 0 || p.a > 1) return `player ${id}`;
    if (!Array.isArray(p.f) || p.f.length !== 3 || !p.f.every((s) => typeof s === "string" && s.length >= 3 && s.length % 3 === 0)) return `player seasons ${id}`;
  }
  for (const r of [1, 2, 3]) if (!Array.isArray(f.picks?.[r]) || !f.picks[r].length || !f.picks[r].every((s) => typeof s === "string" && s.length >= 3)) return `picks ${r}`;
  if (f.firsts) {
    const packed = (l) => Array.isArray(l) && l.length === 3 && l.every((s) => typeof s === "string" && s.length >= 3 && s.length % 3 === 0);
    if (!packed(f.firsts.early) || !packed(f.firsts.late)) return "firsts";
    const chances = Object.values(f.firsts.chance ?? {});
    if (chances.length !== curves.length || !chances.every((c) => Array.isArray(c) && c.length === 3 && c.every((x) => isNum(x) && x >= 0 && x <= 1))) return "firsts chance";
  }
  return null;
}

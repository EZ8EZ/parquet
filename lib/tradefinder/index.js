/**
 * The package search behind the Plan page's trade moves (lib/gameplan/packages.js): what each side would pay
 * for an asset, and the packages that clear for both. The deal finder is lib/trade/find.js (D272).
 */
import { STAR_THRESHOLD } from "../gameplan/index.js";
import { valueAtRank } from "../valuation/index.js";
import { stanceOf } from "../metrics/axes.js";
import { tradeHref } from "../trade/url.js";
/**
 * @typedef {import('../history.js').LeagueHistory} LeagueHistory
 * @typedef {import('../trade/index.js').TradeAsset} TradeAsset
 * @typedef {import('../trade/index.js').TradeInput} TradeInput
 */
/**
 * A leaguemate's read against the finder's shared appetite model — what a roster
 * wants, derived once per (roster, ranking) pair and reused across every package
 * evaluated for it.
 * @typedef {Object} Appetite
 * @property {number} rosterId
 * @property {string} name
 * @property {"contend"|"ascend"|"rebuild"|"retool"} stance
 * @property {boolean} viewer
 * @property {boolean} wantsNow
 * @property {boolean} wantsFuture
 * @property {boolean} wantsPicks
 * @property {boolean} wantsStars
 * @property {boolean} picksAreAmmo
 * @property {string[]} weakPositions
 * @property {string[]} strongPositions
 * @property {boolean} paysForAge
 * @property {boolean} hoardsPicks
 * @property {boolean} buildsYouth
 * @property {boolean} reluctant
 * @property {string[]} tags
 */
/**
 * @typedef {Object} PerceiveReason
 * @property {string} text
 * @property {1|-1} sign
 */
/**
 * @typedef {Object} Perceived
 * @property {number} value the asset's value as THIS side perceives it (fit-adjusted)
 * @property {PerceiveReason[]} reasons
 */
/**
 * A priced asset — one side's raw and perceived-by-both-parties view of it.
 * @typedef {Object} PricedAsset
 * @property {TradeAsset & { pick?: { round: number, season: string, originalRosterId: number } }} asset
 * @property {Perceived} holder how the CURRENT owner perceives it
 * @property {Perceived} taker how the OTHER side perceives it
 * @property {number} gap taker.value - holder.value
 */
/**
 * @typedef {Object} TradePackageCandidate
 * @property {PricedAsset[]} give
 * @property {PricedAsset[]} get
 * @property {number} giveTotal
 * @property {number} getTotal
 * @property {number} delta getTotal - giveTotal
 * @property {number} yourGain
 * @property {number} theirGain
 * @property {number} mutual
 * @property {number} score
 */
// -------------------------------------------------------------------- constants
/**
 * Fit weights. Every number that moves a suggestion lives here rather than inline, so
 * the surface can be retuned (and argued with) without reading the search.
 */
export const FIT = {
  POS_NEED: 0.12,
  POS_SURPLUS: -0.1,
  NOW_VET: 0.1,
  NOW_YOUTH: -0.12,
  NOW_PICK: -0.18,
  FUTURE_YOUTH: 0.12,
  FUTURE_VET: -0.14,
  LATE_VET: -0.08,
  FUTURE_PICK: 0.15,
  AMMO_PICK: 0.1,
  NAME_CHASER_VET: 0.18,
  YOUTH_BUILDER: 0.12,
  STAR_PREMIUM: 0.08,
};
/** No appetite may move an asset's perceived worth more than this. */
export const FIT_CLAMP = 0.4;
/**
 * The headline-asset threshold: what this module treats as the piece a package is
 * really about, used to decide whether a package is a consolidation and whether a
 * "wants stars" appetite is being served.
 *
 * DELIBERATELY NOT A TIER BOUNDARY, and this docstring used to claim the opposite. It
 * said the threshold was "aligned with the trade evaluator's own consolidation note so
 * both surfaces call the same player a star" - which stopped being true when the
 * evaluator moved to `leagueTierLabel` (lib/trade/index.js) and started reading tier
 * names off the live distribution instead of a shared literal. There is no shared 3000
 * anywhere any more, and 3,000 does not even land inside a tier on the current
 * distribution: it falls in the gap between High-End Rotation and Starter. A docstring
 * asserting an alignment that no longer exists is worse than no docstring, because the
 * next person tunes the wrong end.
 *
 * WHY IT STAYS AN ABSOLUTE ANYWAY. A tier boundary moves every time the model is
 * recalibrated, and this constant is not naming a rank - it is naming "big enough that
 * a package is about this asset", which is a property of the package's shape. Tying it
 * to a boundary would make the finder's notion of a headline asset lurch whenever the
 * distribution shifted, for no gain. What it IS is a literal on a rescalable scale
 * (see SHELVED S5, `tierOf`), so it carries the same expiry risk and the same duty:
 * RE-CHECK IT AT EVERY RECALIBRATION by counting how many assets clear it. On the
 * current distribution 40 do, which is roughly the top 2% of the priced pool and the
 * band this was tuned for. If a recalibration leaves single digits or several hundred
 * clearing it, this number is wrong and the finder is quietly mis-shaping packages.
 *
 * Distinct from /plan's `STAR_THRESHOLD` (cornerstone-or-better), which counts a
 * roster's difference-makers and is imported rather than restated.
 */
/** D116: the 58th asset's base value (3,021 on the exponential this was tuned on). */
export const STAR_VALUE = valueAtRank(58);
/** Ordinary trades must land inside this relative value band. */
export const FAIR_BAND = 0.12;
/** Concentrating value into one better player may pay up to this. */
export const CONSOLIDATION_PREMIUM = 0.2;
/**
 * A contender pays a premium for production in a player's prime, not for anyone old.
 * The upper bound matters: without it the finder recommended a 36-year-old as "what
 * your window needs", which is how a tool loses a user's trust in one screen.
 */
const VET_AGE = 27;
const VET_AGE_MAX = 34;
const OLD_AGE = 30;
const YOUNG_AGE = 23;
const MAX_GIVE_POOL = 10;
const MAX_GIVE_PIECES = 3;
const MAX_TARGETS = 6;
// --------------------------------------------------------------------- appetite
/**
 * Mirrors the mean-relative recipe /plan uses on the same `byPosition` array. A local
 * copy rather than a shared export because the two surfaces must agree on the
 * DEFINITION of a hole; `tradefinder.test.js` pins them together so a change to one
 * without the other fails the suite.
 */
function positionSplit(a) {
  const all = ["PG", "SG", "SF", "PF", "C"];
  const byPos = new Map(a.byPosition.map((p) => [p.pos, p.value]));
  const values = all.map((p) => byPos.get(p) ?? 0);
  const mean = values.reduce((s, v) => s + v, 0) / (values.length || 1);
  return {
    weak: all.filter((p) => (byPos.get(p) ?? 0) < mean * 0.5),
    strong: all.filter((p) => (byPos.get(p) ?? 0) > mean * 1.5),
  };
}
/*
 * `stanceOf` USED TO BE DEFINED HERE, a second copy of the four-way read /plan's
 * `diagnose` produces, with a suite test asserting the two agreed on every roster. Two
 * implementations kept in step by a test is the `tierOf` shape (SHELVED S6) with a
 * tripwire attached, and the fix for two implementations is one implementation. It now
 * lives in lib/metrics/axes.js, takes the roster's POSTURE rather than its core-age
 * band, and both engines call it. The cross-check test stays, because a shared function
 * called with different arguments can still disagree - it just cannot drift.
 */
/**
 * @param {{ rosterId: number, teamName?: string|null, ownerName?: string|null, byPosition: { pos: string, value: number }[], valued: { value: number }[], coreAge?: number|null }} a a `leagueValueRanking` row
 * @param {number} valueRank
 * @param {number} teams
 * @param {{ dossier?: { profile: { picks: { net: number }, overpaysForAge?: boolean, acquisitions: { avgAge: number|null } }, tags: string[] }, viewer?: boolean, posture?: string|null }} [opts]
 * @returns {Appetite}
 */
export function appetiteFor(a, valueRank, teams, opts = {}) {
  const { weak, strong } = positionSplit(a);
  const { stance } = stanceOf({
    posture: opts.posture ?? null,
    coreAge: a.coreAge,
    stars: a.valued.filter((v) => v.value >= STAR_THRESHOLD).length,
    valueRank,
    teams,
  });
  const p = opts.dossier?.profile;
  const hoardsPicks = p ? p.picks.net >= 3 : false;
  return {
    rosterId: a.rosterId,
    name: a.teamName ?? a.ownerName,
    stance,
    viewer: opts.viewer ?? false,
    wantsNow: stance === "contend",
    wantsFuture: stance === "rebuild",
    wantsPicks: stance === "rebuild" || hoardsPicks,
    // A retooling roster is the one place this app tells you to be willing to move
    // your best player, because the mid-pack drift is the actual problem (/plan says
    // the same thing). Everyone else is trying to concentrate value, not spread it.
    wantsStars: stance === "contend" || stance === "ascend",
    // Ahead of schedule: the classic error is spending the picks a year early, so they
    // cost more to pry loose than their raw value suggests.
    picksAreAmmo: stance === "ascend",
    weakPositions: weak,
    strongPositions: strong,
    paysForAge: p?.overpaysForAge ?? false,
    hoardsPicks,
    buildsYouth: p?.acquisitions.avgAge != null && p.acquisitions.avgAge <= 24,
    reluctant: opts.dossier
      ? opts.dossier.tags.includes("No trades on record") ||
        opts.dossier.tags.includes("Few moves of any kind") ||
        opts.dossier.tags.includes("Trades rarely")
      : false,
    tags: opts.dossier?.tags ?? [],
  };
}
/**
 * How much a side actually wants one asset, expressed as a premium or discount on its
 * league value. This is where a trade comes from: parity in league value plus a gap in
 * perceived value is a deal, and parity in both is just paperwork.
 */
/**
 * @param {TradeAsset} asset
 * @param {Appetite} ap
 * @returns {Perceived}
 */
export function perceive(asset, ap) {
  let bonus = 0;
  const reasons = [];
  const age = asset.age;
  // Pronouns, so one set of phrases serves both sides without reading as if the app
  // is describing the wrong team.
  const their = ap.viewer ? "your" : "their";
  const they = ap.viewer ? "you" : "they";
  const add = (delta, text) => {
    bonus += delta;
    reasons.push({ text, sign: delta >= 0 ? 1 : -1 });
  };
  if (asset.kind === "pick") {
    if (ap.wantsPicks)
      add(
        FIT.FUTURE_PICK,
        ap.hoardsPicks
          ? `draft capital, which ${they} collect`
          : `draft capital, which a rebuild runs on`,
      );
    // Worded to read correctly in both directions, since the same phrase has to serve
    // "this is why they want it" and "this is why it costs you to send it".
    if (ap.picksAreAmmo)
      add(FIT.AMMO_PICK, `ammunition for a window that is still opening`);
    if (ap.wantsNow)
      add(FIT.NOW_PICK, `a future pick does not help ${they} win this season`);
  } else {
    if (asset.position && ap.weakPositions.includes(asset.position))
      add(FIT.POS_NEED, `fills ${their} thinnest spot at ${asset.position}`);
    else if (asset.position && ap.strongPositions.includes(asset.position))
      add(FIT.POS_SURPLUS, `${asset.position} is already ${their} surplus`);
    if (ap.wantsNow) {
      if (age != null && age >= VET_AGE && age <= VET_AGE_MAX)
        add(
          FIT.NOW_VET,
          `${age} and in his prime, which is what ${their} window needs`,
        );
      if (age != null && age <= YOUNG_AGE)
        add(FIT.NOW_YOUTH, `at ${age} he is upside ${they} cannot wait on`);
    }
    if (ap.wantsFuture) {
      if (age != null && age <= YOUNG_AGE)
        add(FIT.FUTURE_YOUTH, `${age} years old, on ${their} timeline`);
      if (age != null && age >= OLD_AGE)
        add(
          FIT.FUTURE_VET,
          `${age} is past the window ${they} are building toward`,
        );
    }
    // Neither contending nor rebuilding, so its window is still opening: a player who
    // will be finished by the time it does is worth less here than his league value.
    if (!ap.wantsNow && !ap.wantsFuture && age != null && age >= 33)
      add(FIT.LATE_VET, `${age}, and ${their} window is still opening`);
    if (ap.wantsStars && asset.value >= STAR_VALUE)
      add(
        FIT.STAR_PREMIUM,
        `a starter of this quality is worth more than its parts`,
      );
    if (ap.paysForAge && age != null && age >= OLD_AGE)
      add(
        FIT.NAME_CHASER_VET,
        `${age}, and ${their} record shows a habit of paying up for 30+ veterans`,
      );
    if (ap.buildsYouth && age != null && age <= 24)
      add(FIT.YOUTH_BUILDER, `${age}, and ${they} consistently buy young`);
  }
  const clamped = Math.max(-FIT_CLAMP, Math.min(FIT_CLAMP, bonus));
  return { value: Math.round(asset.value * (1 + clamped)), reasons };
}
// ------------------------------------------------------------------------ pools
/**
 * @param {{ valued: { playerId: string, name: string, value: number, age: number|null, position: string|null }[], picks: { picks: { season: string, round: number, originalRoster: number, label: string, value: number }[] } }} a a `leagueValueRanking` row
 * @returns {TradeAsset[]}
 */
export function assetsOf(a) {
  /** @type {TradeAsset[]} */
  const players = a.valued.map((v) => ({
    kind: "player",
    id: v.playerId,
    label: v.name,
    value: v.value,
    age: v.age,
    position: v.position,
  }));
  /** @type {TradeAsset[]} */
  const picks = a.picks.picks.map((p) => ({
    kind: "pick",
    id: `${p.season}-${p.round}-${p.originalRoster}`,
    label: p.label,
    value: p.value,
    age: null,
    position: null,
    pick: {
      round: p.round,
      season: p.season,
      originalRosterId: p.originalRoster,
    },
  }));
  return [...players, ...picks];
}
/**
 * @param {TradeAsset[]} assets
 * @param {Appetite} holder
 * @param {Appetite} taker
 * @returns {PricedAsset[]} sorted by `gap` descending
 */
export function price(assets, holder, taker) {
  return assets
    .map((asset) => {
      const h = perceive(asset, holder);
      const t = perceive(asset, taker);
      return { asset, holder: h, taker: t, gap: t.value - h.value };
    })
    .sort((a, b) => b.gap - a.gap);
}
const topValue = (list) => Math.max(0, ...list.map((p) => p.asset.value));
/**
 * The premium is for CONCENTRATING value upward - many pieces into one better player,
 * which is worth paying for because you cannot start four of them. Trading a superstar
 * for two lesser stars is the opposite move and gets no such licence, which is why the
 * incoming headline asset has to actually be the bigger one.
 */
function withinBand(pkg) {
  const scale = Math.max(pkg.giveTotal, pkg.getTotal) || 1;
  const rel = (pkg.getTotal - pkg.giveTotal) / scale;
  const topGet = topValue(pkg.get);
  const topGive = topValue(pkg.give);
  if (rel < 0) {
    const youConsolidate =
      pkg.get.length < pkg.give.length &&
      topGet >= STAR_VALUE &&
      topGet > topGive;
    return -rel <= (youConsolidate ? CONSOLIDATION_PREMIUM : FAIR_BAND);
  }
  const theyConsolidate =
    pkg.give.length < pkg.get.length &&
    topGive >= STAR_VALUE &&
    topGive > topGet;
  return rel <= (theyConsolidate ? CONSOLIDATION_PREMIUM : FAIR_BAND);
}
/**
 * Nobody trying to win downgrades their best asset: a contending or ascending team has
 * to come out of a star trade with a BIGGER single piece, or it is just spreading value
 * thinner. A rebuilding or retooling team is exempt on purpose, because selling the
 * star for a bundle of youth and picks is the correct move from there, and refusing to
 * model it would hide the only genuinely available star in most leagues. Their guard is
 * the value band, which is what stops a bundle from being scraps.
 */
function sideRespectsStars(sent, received, side) {
  if (!side.wantsStars) return true;
  const topSent = topValue(sent);
  if (topSent < STAR_VALUE) return true;
  return topValue(received) > topSent;
}
function sum(list, pick) {
  return list.reduce((s, p) => s + pick(p), 0);
}
/** Combinations of up to `max` items, as index lists. */
function combos(n, max) {
  const out = [];
  const walk = (start, acc) => {
    if (acc.length) out.push([...acc]);
    if (acc.length === max) return;
    for (let i = start; i < n; i++) {
      acc.push(i);
      walk(i + 1, acc);
      acc.pop();
    }
  };
  walk(0, []);
  return out;
}
/**
 * The search. Bounded on purpose: the give pool is the ten assets the partner wants
 * most relative to you, packages run to three pieces, and targets to six. That is a
 * few thousand sums, which is cheap, and the cap is what keeps this from becoming a
 * knapsack solver whose output nobody can explain.
 *
 * `forceGiveId` IS THE ONE WAY IN FOR AN ASSET THE POOL WOULD NEVER PICK.
 *
 * The give pool is entirely PARTNER-DRIVEN - `price` sorts by gap, so it is the ten
 * assets this partner wants most relative to what you would take for them. That is the
 * right default and it has a structural blind spot: the asset the VIEWER most wants to
 * move is not necessarily an asset anybody is asking for, and /plan's own timeline
 * break (the roster's diagnosed odd one out) can therefore be invisible to every
 * suggestion this function will ever make. Forcing an id pins it into the pool and
 * requires it in every package, which turns "here is what they want" into "here is what
 * they would take FOR THIS," a different and sometimes more useful question.
 *
 * It never invents availability: an id that is not in `mine` at all returns no
 * packages rather than a package built around an asset the roster does not own.
 *
 * ACCEPTS ONE ID OR SEVERAL, since D114 (`/plan`'s timeline break can now name a
 * correlated PAIR rather than a single asset). A single string keeps every existing
 * caller and test byte-identical; an array requires ALL of them present in every
 * package, for the same reason a single forced id is never optional - a search that
 * honoured only one of two requested ids would silently answer a narrower question
 * than the one asked. `MAX_GIVE_PIECES` (3) leaves room for both forced slots plus one
 * more, so a two-asset force still fits inside a normal-sized package.
 */
function normalizeForceIds(v) {
  if (v == null || v === "") return [];
  return (Array.isArray(v) ? v : [v]).filter((x) => x != null && x !== "").map(String);
}
/**
 * @param {PricedAsset[]} mine
 * @param {PricedAsset[]} theirs
 * @param {Appetite} you
 * @param {Appetite} partner
 * @param {number} max
 * @param {{ forceGiveId?: string|string[]|null }} [opts]
 * @returns {TradePackageCandidate[]}
 */
export function searchPackages(mine, theirs, you, partner, max, opts = {}) {
  const forceIds = normalizeForceIds(opts.forceGiveId);
  let givePool = mine.slice(0, MAX_GIVE_POOL);
  const forced = [];
  for (const id of forceIds) {
    const already = givePool.find((p) => String(p.asset.id) === String(id));
    if (already) {
      forced.push(already);
      continue;
    }
    const found = mine.find((p) => String(p.asset.id) === String(id));
    if (!found) return [];
    // Displaces the pool's last entry rather than widening the pool, so the
    // combinatorial cost of a forced search is identical to an ordinary one, however
    // many ids are forced.
    givePool = [found, ...givePool.slice(0, MAX_GIVE_POOL - 1)];
    forced.push(found);
  }
  // Re-resolved by object identity AFTER every id has been placed, rather than
  // recorded as each one is found: an earlier id's index shifts every time a later
  // one gets prepended, and finding by reference is correct regardless of how many
  // times the pool was displaced.
  const forcedIndices = forced.map((f) => givePool.indexOf(f));
  const targetPool = theirs.slice(0, MAX_TARGETS);
  const giveSets = combos(givePool.length, MAX_GIVE_PIECES).filter(
    (si) => forcedIndices.every((fi) => si.includes(fi)),
  );
  // Get side: any single target, plus pairs among the top four. A three-for-two is
  // already reachable; a five-piece swap is not something anyone sends on a Tuesday.
  const getSets = [];
  for (let i = 0; i < targetPool.length; i++) getSets.push([i]);
  for (let i = 0; i < Math.min(4, targetPool.length); i++) {
    for (let j = i + 1; j < Math.min(4, targetPool.length); j++)
      getSets.push([i, j]);
  }
  const found = [];
  for (const gi of getSets) {
    const get = gi.map((i) => targetPool[i]);
    const getTotal = sum(get, (p) => p.asset.value);
    let best = null;
    for (const si of giveSets) {
      const give = si.map((i) => givePool[i]);
      const giveTotal = sum(give, (p) => p.asset.value);
      if (!withinBand({ give, get, giveTotal, getTotal })) continue;
      if (!sideRespectsStars(give, get, you)) continue;
      if (!sideRespectsStars(get, give, partner)) continue;
      // Fit gain per side: what you receive through your eyes minus what you send
      // through your eyes, and the mirror for them.
      const yourGain =
        sum(get, (p) => p.taker.value) - sum(give, (p) => p.holder.value);
      const theirGain =
        sum(give, (p) => p.taker.value) - sum(get, (p) => p.holder.value);
      if (yourGain <= 0 || theirGain <= 0) continue;
      const mutual = Math.min(yourGain, theirGain);
      // Tie-break toward parity so two equally mutual ideas surface the fairer one.
      const imbalance =
        Math.abs(getTotal - giveTotal) / (Math.max(getTotal, giveTotal) || 1);
      const candidate = {
        give,
        get,
        giveTotal,
        getTotal,
        delta: getTotal - giveTotal,
        yourGain,
        theirGain,
        mutual,
        score: Math.round(mutual * (1 - imbalance)),
      };
      if (!best || candidate.score > best.score) best = candidate;
    }
    if (best) found.push(best);
  }
  found.sort((a, b) => b.score - a.score);
  // One package per headline target, so the list reads as genuinely different ideas
  // rather than four spellings of the same offer.
  const seen = new Set();
  const out = [];
  for (const pkg of found) {
    const key = pkg.get[0].asset.id;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(pkg);
    if (out.length >= max) break;
  }
  return out;
}
/**
 * THE LINK THAT WAS BUILT, TESTED, AND NEVER CALLED.
 *
 * `tradeHref` (lib/trade/url.js) has existed with a test suite and zero production
 * callers: every suggested package pointed at a bare `/trade`, so "adjust this by hand"
 * meant re-picking six assets from scratch, and the module that solved exactly that
 * problem sat one import away. The id formats already agreed - `assetsOf` builds pick
 * ids as `<season>-<round>-<originalRoster>` and /trade's own pick pool builds them the
 * same way - so this is a wiring fix rather than a feature.
 *
 * @param {TradeAsset[]} give
 * @param {TradeAsset[]} get
 * @returns {string} a `/trade?...` link that opens this exact package, pre-filled
 */
export function packageBuilderHref(give, get) {
  const ids = (list, kind) =>
    list.filter((a) => a.kind === kind).map((a) => String(a.id));
  return tradeHref({
    give: ids(give, "player"),
    get: ids(get, "player"),
    givePicks: ids(give, "pick"),
    getPicks: ids(get, "pick"),
  });
}

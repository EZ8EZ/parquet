import { describe, expect, it } from "vitest";
import { buildFixtureHistory } from "../testing/fixtureHistory.js";
import { getPrincipals } from "../principals.js";
import { diagnose } from "../gameplan/index.js";
import { leagueValueRanking } from "../roster.js";
import { cachedLeagueTimelines } from "../metrics/duration.js";
import { stanceOf } from "../metrics/axes.js";
import { appetiteFor, perceive, price, searchPackages, CONSOLIDATION_PREMIUM, FAIR_BAND, FIT_CLAMP, STAR_VALUE, packageBuilderHref } from "./index.js";
import { parseTradeParams } from "../trade/url.js";
// --------------------------------------------------------------------- builders
/** @returns {import('../trade/index.js').TradeAsset} */
function player(id, value, age, position = "SF") {
  return { kind: "player", id, label: `P-${id}`, value, age, position };
}
/** @returns {import('../trade/index.js').TradeAsset} */
function pick(id, value, season = "2028", round = 1) {
  return {
    kind: "pick",
    id,
    label: `${season} R${round}`,
    value,
    age: null,
    position: null,
    pick: { round, season, originalRosterId: 9 },
  };
}
/** Minimal appetite, so each test states only the tell it is about.
 * @param {Partial<import('./index.js').Appetite>} [over]
 * @returns {import('./index.js').Appetite}
 */
function appetite(over = {}) {
  return {
    rosterId: 1,
    name: "Team 1",
    stance: "retool",
    viewer: false,
    wantsNow: false,
    wantsFuture: false,
    wantsPicks: false,
    wantsStars: false,
    picksAreAmmo: false,
    weakPositions: [],
    strongPositions: [],
    paysForAge: false,
    hoardsPicks: false,
    buildsYouth: false,
    reluctant: false,
    tags: [],
    ...over,
  };
}
/** A RosterAnalysis with only the fields the appetite read actually looks at. */
function analysis(over = {}) {
  return {
    rosterId: 1,
    ownerName: "owner",
    teamName: "Team",
    valued: [],
    totalValue: 0,
    playerValue: 0,
    picks: { picks: [], total: 0, firsts: 0, extraFirsts: 0, seasons: [] },
    coreAge: 26,
    byPosition: [],
    coreAgeBand: "mixed-age core",
    record: { wins: 0, losses: 0 },
    ...over,
  };
}
const valued = (value) => ({ value });
// -------------------------------------------------------------------- perceive
describe("perceive: what a side thinks an asset is worth", () => {
  it("prices the same prime veteran in opposite directions for a contender and a rebuilder", () => {
    const vet = player("vet", 2000, 31);
    const now = perceive(vet, appetite({ wantsNow: true }));
    const later = perceive(vet, appetite({ wantsFuture: true }));
    expect(now.value).toBeGreaterThan(vet.value);
    expect(later.value).toBeLessThan(vet.value);
    // The gap between the two views IS the trade. If it were zero there would be
    // nothing to propose.
    expect(now.value - later.value).toBeGreaterThan(0);
  });
  it("stops paying a win-now premium for players past their prime", () => {
    // The finder once described a 36-year-old as what a contender's window needed,
    // which is the kind of line that costs a tool its credibility in one screen.
    const contender = appetite({ wantsNow: true });
    expect(perceive(player("a", 1000, 33), contender).value).toBeGreaterThan(
      1000,
    );
    expect(perceive(player("b", 1000, 36), contender).value).toBe(1000);
  });
  it("prices the same young player in opposite directions", () => {
    const kid = player("kid", 2000, 21);
    expect(
      perceive(kid, appetite({ wantsFuture: true })).value,
    ).toBeGreaterThan(2000);
    expect(perceive(kid, appetite({ wantsNow: true })).value).toBeLessThan(
      2000,
    );
  });
  it("prices picks up for a hoarder, down for a contender, and up for a team ahead of schedule", () => {
    const p = pick("k", 1500);
    expect(
      perceive(p, appetite({ wantsPicks: true, hoardsPicks: true })).value,
    ).toBeGreaterThan(1500);
    expect(perceive(p, appetite({ wantsNow: true })).value).toBeLessThan(1500);
    // Ahead of schedule: the picks are ammunition, so they cost more to pry loose.
    expect(perceive(p, appetite({ picksAreAmmo: true })).value).toBeGreaterThan(
      1500,
    );
  });
  it("applies positional need as a premium and positional surplus as a discount", () => {
    const c = player("c", 1000, 26, "C");
    expect(
      perceive(c, appetite({ weakPositions: ["C"] })).value,
    ).toBeGreaterThan(1000);
    expect(
      perceive(c, appetite({ strongPositions: ["C"] })).value,
    ).toBeLessThan(1000);
    // A position the side has no opinion about moves nothing.
    expect(perceive(c, appetite({ weakPositions: ["PG"] })).value).toBe(1000);
  });
  it("fires the name-chaser tell only on genuinely old players", () => {
    const chaser = appetite({ paysForAge: true });
    expect(perceive(player("a", 1000, 31), chaser).value).toBeGreaterThan(1000);
    expect(perceive(player("b", 1000, 27), chaser).value).toBe(1000);
  });
  it("never lets stacked tells move an asset more than the clamp", () => {
    const stacked = appetite({
      wantsNow: true,
      wantsStars: true,
      weakPositions: ["SF"],
      paysForAge: true,
    });
    expect(
      perceive(player("s", 5000, 32, "SF"), stacked).value,
    ).toBeLessThanOrEqual(Math.round(5000 * (1 + FIT_CLAMP)));
    const negative = appetite({ wantsFuture: true, strongPositions: ["SF"] });
    expect(
      perceive(player("s", 5000, 34, "SF"), negative).value,
    ).toBeGreaterThanOrEqual(Math.round(5000 * (1 - FIT_CLAMP)));
  });
  it("signs every reason, so a discount can never be quoted as an argument for a trade", () => {
    const p = perceive(
      player("x", 1000, 22, "C"),
      appetite({ wantsNow: true, strongPositions: ["C"] }),
    );
    expect(p.value).toBeLessThan(1000);
    expect(p.reasons.length).toBeGreaterThan(0);
    expect(p.reasons.every((r) => r.sign === -1)).toBe(true);
  });
  it("writes the viewer's reasons in the second person and the partner's in the third", () => {
    const asset = player("v", 1000, 26, "C");
    const yours = perceive(
      asset,
      appetite({ viewer: true, weakPositions: ["C"] }),
    );
    const theirs = perceive(
      asset,
      appetite({ viewer: false, weakPositions: ["C"] }),
    );
    expect(yours.reasons[0].text).toContain("your");
    expect(theirs.reasons[0].text).toContain("their");
  });
  it("is deterministic", () => {
    const a = appetite({ wantsNow: true, weakPositions: ["SF"] });
    expect(perceive(player("d", 1234, 29, "SF"), a)).toEqual(
      perceive(player("d", 1234, 29, "SF"), a),
    );
  });
});
// -------------------------------------------------------------------- appetite
describe("stance and appetite", () => {
  it("reads an old, top-half, star-heavy roster as contending", () => {
    // Two cornerstone-tier assets, using /plan's own threshold for the word. The
    // standing override, which is the one thing that can put the stance somewhere the
    // posture does not point.
    const a = analysis({ coreAge: 27.5, valued: [valued(5000), valued(4600)] });
    expect(
      stanceOf({
        posture: "ascending",
        coreAge: 27.5,
        stars: 2,
        valueRank: 2,
        teams: 14,
      }).stance,
    ).toBe("contend");
    const ap = appetiteFor(a, 2, 14, { posture: "ascending" });
    expect(ap.wantsNow).toBe(true);
    expect(ap.wantsStars).toBe(true);
    expect(ap.wantsFuture).toBe(false);
  });
  it("reads a young top-half roster as ascending, not as a seller of youth or picks", () => {
    // The /plan `ascend` trap: ahead of schedule is not the same as rebuilding, and a
    // finder that conflated them would recommend cashing the very assets that make the
    // roster good.
    const ap = appetiteFor(analysis(), 3, 14, { posture: "rebuilding" });
    expect(ap.stance).toBe("ascend");
    expect(ap.wantsFuture).toBe(false);
    expect(ap.wantsNow).toBe(false);
    expect(ap.picksAreAmmo).toBe(true);
  });
  it("reads a young bottom-half roster as rebuilding, picks included", () => {
    const ap = appetiteFor(analysis(), 12, 14, { posture: "rebuilding" });
    expect(ap.stance).toBe("rebuild");
    expect(ap.wantsFuture).toBe(true);
    expect(ap.wantsPicks).toBe(true);
    // A rebuilder is the one team that should be willing to move its best player.
    expect(ap.wantsStars).toBe(false);
  });
  it("derives holes and surplus from byPosition, mean-relative", () => {
    const ap = appetiteFor(
      analysis({
        byPosition: [
          { pos: "PG", count: 3, value: 9000 },
          { pos: "SG", count: 1, value: 200 },
          { pos: "SF", count: 2, value: 1800 },
        ],
      }),
      7,
      14,
    );
    expect(ap.strongPositions).toContain("PG");
    expect(ap.weakPositions).toContain("SG");
    // A position nobody is rostered at is a hole too, which is correct.
    expect(ap.weakPositions).toContain("C");
  });
  /**
   * The anti-drift guard. There is now ONE `stanceOf` (lib/metrics/axes.js) and both
   * engines call it, so this can no longer catch two implementations drifting - what it
   * still catches is the two engines feeding that function different arguments, which
   * is the other way this page and /plan could print different words for one roster.
   */
  it("agrees with /plan's diagnosis on every roster in the league", async () => {
    const h = buildFixtureHistory();
    const principals = await getPrincipals(h);
    const ranking = leagueValueRanking(h);
    const postures = new Map(
      cachedLeagueTimelines(h).map((t) => [t.rosterId, t.posture]),
    );
    ranking.forEach((a, i) => {
      const ap = appetiteFor(a, i + 1, ranking.length, {
        posture: postures.get(a.rosterId) ?? null,
      });
      expect(ap.stance).toBe(diagnose(h, a.rosterId, principals).direction);
    });
  });
  /** The same guard for the definition of a positional hole. */
  it("agrees with /plan about which positions are holes", async () => {
    const h = buildFixtureHistory();
    const principals = await getPrincipals(h);
    const ranking = leagueValueRanking(h);
    for (const a of ranking.slice(0, 5)) {
      const dx = diagnose(h, a.rosterId, principals);
      const ap = appetiteFor(a, ranking.indexOf(a) + 1, ranking.length);
      expect(ap.weakPositions).toEqual(dx.weakPositions);
      expect(ap.strongPositions).toEqual(dx.strengthPositions);
    }
  });
});
// ---------------------------------------------------------------------- search
/** Price both sides and run the search, the way the entrypoints do. */
function run(mine, theirs, you, partner, max = 3, opts = {}) {
  return searchPackages(
    price(mine, you, partner),
    price(theirs, partner, you),
    you,
    partner,
    max,
    opts,
  );
}
const relative = (pkg) =>
  (pkg.getTotal - pkg.giveTotal) / (Math.max(pkg.getTotal, pkg.giveTotal) || 1);
const top = (list) => Math.max(...list.map((p) => p.asset.value));
describe("searchPackages invariants", () => {
  // A contender with surplus depth and picks, against a rebuilder holding one star.
  const contender = appetite({
    rosterId: 1,
    viewer: true,
    stance: "contend",
    wantsNow: true,
    wantsStars: true,
    weakPositions: ["C"],
  });
  const rebuilder = appetite({
    rosterId: 2,
    stance: "rebuild",
    wantsFuture: true,
    wantsPicks: true,
    hoardsPicks: true,
    weakPositions: ["PG"],
  });
  const mine = [
    player("m1", 2400, 22, "PG"),
    player("m2", 2100, 23, "SG"),
    player("m3", 1400, 24, "SF"),
    player("m4", 900, 33, "PF"),
    pick("mp1", 1600),
    pick("mp2", 1100, "2029", 1),
  ];
  const theirs = [
    player("t1", 5200, 29, "C"),
    player("t2", 1900, 31, "PF"),
    player("t3", 800, 27, "SG"),
  ];
  it("finds mutually positive packages when the two sides want different things", () => {
    const out = run(mine, theirs, contender, rebuilder);
    expect(out.length).toBeGreaterThan(0);
    for (const pkg of out) {
      expect(pkg.yourGain).toBeGreaterThan(0);
      expect(pkg.theirGain).toBeGreaterThan(0);
      expect(pkg.mutual).toBe(Math.min(pkg.yourGain, pkg.theirGain));
    }
  });
  it("keeps every package inside the fair band, or inside the upward-consolidation premium", () => {
    for (const pkg of run(mine, theirs, contender, rebuilder, 4)) {
      const rel = relative(pkg);
      const upward =
        (rel < 0 &&
          pkg.get.length < pkg.give.length &&
          top(pkg.get) >= STAR_VALUE &&
          top(pkg.get) > top(pkg.give)) ||
        (rel > 0 &&
          pkg.give.length < pkg.get.length &&
          top(pkg.give) >= STAR_VALUE &&
          top(pkg.give) > top(pkg.get));
      const cap = upward ? CONSOLIDATION_PREMIUM : FAIR_BAND;
      expect(Math.abs(rel)).toBeLessThanOrEqual(cap + 1e-9);
    }
  });
  it("never asks a team that wants to win to downgrade its best asset", () => {
    // Swapping a superstar for two lesser stars is not consolidation, it is spreading
    // value thinner, and the band's premium must not licence it.
    const withStar = [player("star", 6000, 28, "SF"), ...mine];
    for (const pkg of run(withStar, theirs, contender, rebuilder, 4)) {
      if (top(pkg.give) >= STAR_VALUE)
        expect(top(pkg.get)).toBeGreaterThan(top(pkg.give));
    }
  });
  it("does not ask a CONTENDING partner to break up their star either", () => {
    const rival = appetite({
      rosterId: 2,
      stance: "contend",
      wantsNow: true,
      wantsStars: true,
      weakPositions: ["PG"],
    });
    for (const pkg of run(mine, theirs, contender, rival, 4)) {
      if (top(pkg.get) >= STAR_VALUE)
        expect(top(pkg.give)).toBeGreaterThan(top(pkg.get));
    }
  });
  it("lets a REBUILDING side sell its star for a bundle, with the value band as the guard", () => {
    const seller = appetite({
      rosterId: 1,
      viewer: true,
      stance: "rebuild",
      wantsFuture: true,
      wantsPicks: true,
      weakPositions: ["C"],
    });
    const buyer = appetite({
      rosterId: 2,
      stance: "contend",
      wantsNow: true,
      wantsStars: true,
      weakPositions: ["SF"],
    });
    const starRoster = [
      player("star", 5000, 31, "SF"),
      player("dep", 600, 27, "PG"),
    ];
    const buyerAssets = [
      player("b1", 2600, 22, "C"),
      player("b2", 2100, 21, "PG"),
      pick("bp1", 1400),
    ];
    const out = run(starRoster, buyerAssets, seller, buyer, 3);
    expect(out.length).toBeGreaterThan(0);
    const soldTheStar = out.filter((pkg) => top(pkg.give) >= STAR_VALUE);
    expect(soldTheStar.length).toBeGreaterThan(0);
    for (const pkg of soldTheStar) {
      // The bundle's top piece is allowed to be smaller than the star - that is what
      // selling one means - but the totals still have to line up.
      expect(Math.abs(relative(pkg))).toBeLessThanOrEqual(FAIR_BAND + 1e-9);
    }
  });
  /**
   * The zero-sum property, and the strongest statement this engine makes: two sides
   * that value every asset identically cannot both gain, so there is nothing to
   * suggest. Any output here would be an invented trade.
   */
  it("finds nothing when both sides perceive value identically", () => {
    expect(
      run(
        mine,
        theirs,
        appetite({ rosterId: 1, viewer: true }),
        appetite({ rosterId: 2 }),
        4,
      ),
    ).toHaveLength(0);
  });
  it("surfaces one idea per headline target, not four spellings of one offer", () => {
    const heads = run(mine, theirs, contender, rebuilder, 4).map(
      (p) => p.get[0].asset.id,
    );
    expect(new Set(heads).size).toBe(heads.length);
  });
  it("respects the requested maximum and ranks by score descending", () => {
    const out = run(mine, theirs, contender, rebuilder, 2);
    expect(out.length).toBeLessThanOrEqual(2);
    for (let i = 1; i < out.length; i++)
      expect(out[i - 1].score).toBeGreaterThanOrEqual(out[i].score);
  });
  it("never puts the same asset on both sides of a package", () => {
    for (const pkg of run(mine, theirs, contender, rebuilder, 4)) {
      const ids = new Set(pkg.give.map((p) => p.asset.id));
      for (const g of pkg.get) expect(ids.has(g.asset.id)).toBe(false);
    }
  });
  it("keeps the reported totals consistent with the assets in the package", () => {
    for (const pkg of run(mine, theirs, contender, rebuilder, 4)) {
      const give = pkg.give.reduce((s, p) => s + p.asset.value, 0);
      const get = pkg.get.reduce((s, p) => s + p.asset.value, 0);
      expect(pkg.giveTotal).toBe(give);
      expect(pkg.getTotal).toBe(get);
      expect(pkg.delta).toBe(get - give);
    }
  });
  it("is deterministic across repeated runs", () => {
    expect(JSON.stringify(run(mine, theirs, contender, rebuilder, 4))).toBe(
      JSON.stringify(run(mine, theirs, contender, rebuilder, 4)),
    );
  });
  it("routes an aging asset toward the partner whose record says they pay for age", () => {
    // The dossier tip made executable: shop your vets where somebody overpays for
    // them. A rebuilder holding a 32-year-old, and one hole at PG.
    const seller = appetite({
      rosterId: 1,
      viewer: true,
      stance: "rebuild",
      wantsFuture: true,
      weakPositions: ["PG"],
    });
    const neutral = appetite({ rosterId: 2, weakPositions: ["SF"] });
    const chaser = appetite({
      rosterId: 2,
      weakPositions: ["SF"],
      paysForAge: true,
    });
    const pool = [
      player("old", 1800, 32, "PF"),
      player("m1", 1800, 24, "PF"),
      pick("mp1", 1700),
    ];
    const target = [player("t1", 1900, 25, "PG")];
    const usedOld = (out) =>
      out.some((p) => p.give.some((g) => g.asset.id === "old"));
    expect(usedOld(run(pool, target, seller, chaser, 1))).toBe(true);
    expect(usedOld(run(pool, target, seller, neutral, 1))).toBe(false);
  });
  it("degrades safely on empty pools", () => {
    expect(run([], theirs, contender, rebuilder)).toHaveLength(0);
    expect(run(mine, [], contender, rebuilder)).toHaveLength(0);
    expect(run([], [], contender, rebuilder)).toHaveLength(0);
  });
});
// ----------------------------------------------------------------- integration
/*
 * `move=` - THE FORCED GIVE POOL.
 *
 * The give pool is partner-driven (`price` sorts by gap), so the viewer's own diagnosed
 * problem asset can be structurally unreachable by any suggestion. These pin the three
 * things the force has to be: honoured on every package it returns, honest about owning
 * nothing, and free of side effects on an unforced search.
 */
describe("searchPackages with a forced give asset", () => {
  const you = appetite({
    rosterId: 1,
    viewer: true,
    stance: "contend",
    wantsNow: true,
    wantsStars: true,
    weakPositions: ["C"],
  });
  const them = appetite({
    rosterId: 2,
    stance: "rebuild",
    wantsFuture: true,
    wantsPicks: true,
    hoardsPicks: true,
  });
  // Twelve assets, so the default pool of ten genuinely excludes the tail and the
  // "displaced into the pool" branch is the one under test rather than a coincidence.
  const mine = [
    player("m1", 2400, 22, "PG"),
    player("m2", 2100, 23, "SG"),
    player("m3", 1400, 24, "SF"),
    player("m4", 1300, 24, "PF"),
    player("m5", 1200, 23, "C"),
    player("m6", 1100, 22, "PG"),
    player("m7", 1000, 24, "SG"),
    player("m8", 950, 23, "SF"),
    player("m9", 900, 22, "PF"),
    player("m10", 850, 24, "C"),
    player("old", 800, 34, "PF"),
    pick("mp1", 1600),
  ];
  const theirs = [
    player("t1", 5200, 29, "C"),
    player("t2", 1900, 31, "PF"),
    player("t3", 800, 27, "SG"),
  ];
  it("puts the forced asset in every package it returns", () => {
    const out = run(mine, theirs, you, them, 4, { forceGiveId: "old" });
    expect(out.length).toBeGreaterThan(0);
    for (const pkg of out)
      expect(pkg.give.some((p) => p.asset.id === "old")).toBe(true);
  });
  it("reaches an asset the unforced pool never offers", () => {
    // A 34-year-old is the last thing a rebuilder wants, so the gap sort buries him.
    const unforced = run(mine, theirs, you, them, 4);
    const buried = unforced.every(
      (pkg) => !pkg.give.some((p) => p.asset.id === "old"),
    );
    const forced = run(mine, theirs, you, them, 4, { forceGiveId: "old" });
    // Either he was already unreachable and forcing surfaced him, or the fixture
    // happens to offer him anyway - in both cases forcing must not LOSE him.
    if (buried) expect(forced.length).toBeGreaterThan(0);
    for (const pkg of forced)
      expect(pkg.give.some((p) => p.asset.id === "old")).toBe(true);
  });
  it("returns nothing at all for an asset the roster does not hold", () => {
    expect(run(mine, theirs, you, them, 4, { forceGiveId: "nobody" })).toEqual(
      [],
    );
  });
  it("leaves an unforced search byte-identical", () => {
    expect(run(mine, theirs, you, them, 3, {})).toEqual(
      run(mine, theirs, you, them, 3),
    );
    expect(run(mine, theirs, you, them, 3, { forceGiveId: null })).toEqual(
      run(mine, theirs, you, them, 3),
    );
  });
  it("never widens the give pool past its own cap", () => {
    // Forcing displaces the pool's last entry rather than adding an eleventh, so a
    // forced search cannot cost more combinations than an ordinary one.
    for (const pkg of run(mine, theirs, you, them, 4, { forceGiveId: "mp1" }))
      expect(pkg.give.length).toBeLessThanOrEqual(3);
  });
  /*
   * TWO FORCED IDS AT ONCE (D114) - /plan's timeline break can now name a correlated
   * pair rather than a single asset, and `move=` carries both.
   */
  it("accepts an array of ids and puts every one of them in every package it returns", () => {
    const out = run(mine, theirs, you, them, 4, {
      forceGiveId: ["old", "mp1"],
    });
    expect(out.length).toBeGreaterThan(0);
    for (const pkg of out) {
      expect(pkg.give.some((p) => p.asset.id === "old")).toBe(true);
      expect(pkg.give.some((p) => p.asset.id === "mp1")).toBe(true);
    }
  });
  it("returns nothing if even one of two forced ids is not on the roster", () => {
    expect(
      run(mine, theirs, you, them, 4, { forceGiveId: ["old", "nobody"] }),
    ).toEqual([]);
  });
  it("still never widens the pool past its cap with two ids forced", () => {
    // Both "old" and "mp1" sit outside the unforced top-ten pool on this fixture, so
    // this exercises two displacements in the same search, not one.
    for (const pkg of run(mine, theirs, you, them, 4, {
      forceGiveId: ["old", "mp1"],
    }))
      expect(pkg.give.length).toBeLessThanOrEqual(3);
  });
  it("gives the identical result whichever order the two forced ids are given in", () => {
    expect(
      run(mine, theirs, you, them, 4, { forceGiveId: ["old", "mp1"] }),
    ).toEqual(run(mine, theirs, you, them, 4, { forceGiveId: ["mp1", "old"] }));
  });
});
/*
 * THE ROOM BANDS. `mutual` is a fit-adjusted delta on a clamped multiplier, so it has no
 * absolute scale and its third digit is noise - hence three bands off the board's own
 * terciles rather than a printed figure. See `roomBands` for the full argument.
 */
/*
 * THE LINK `tradeHref` WAS BUILT FOR AND NEVER GIVEN. Every suggested package pointed
 * at a bare `/trade`; the codec that solved exactly this was one import away with a test
 * suite and zero production callers.
 */
describe("packageBuilderHref", () => {
  it("round-trips a package's assets through the /trade codec", () => {
    const give = [player("g1", 900, 24), pick("2028-1-9", 1600)];
    const get = [player("t1", 2400, 22)];
    const href = packageBuilderHref(give, get);
    expect(href.startsWith("/trade?")).toBe(true);
    const parsed = parseTradeParams(
      new URLSearchParams(href.slice(href.indexOf("?"))),
    );
    expect(parsed).toEqual({
      give: ["g1"],
      get: ["t1"],
      givePicks: ["2028-1-9"],
      getPicks: [],
    });
  });
});

/**
 * THE CONSENSUS, LAID OUT (D241). Everything the trade builder and /consensus print,
 * shaped here so pages and components only compose. Client-safe: no Next or network
 * imports, so the trade builder (a client component) can read the same helpers.
 *
 * Copy rules: no verdicts (D6). A gap says which side ranks a player higher, never who is
 * right or what to do. A player too few sources rank is "thin"; a player no source ranks
 * is "unknown" (D19), never given a rank.
 */

/** Source order on every surface, and the compact labels. */
export const SPREAD_ORDER = ["hb", "dd", "fp", "sl", "ours"];
export const SOURCE_SHORT = { hb: "HB", dd: "DD", fp: "FP", sl: "SL", ours: "Ours" };
export const SOURCE_LABEL = {
  hb: "Hashtag Basketball",
  dd: "Dizzle Dynasty",
  fp: "FantasyPros",
  sl: "Sleeper dynasty ADP",
  ours: "Our value score",
};

/**
 * A board row is "split" when (worst + SPLIT_OFFSET) >= SPLIT_RATIO x (best + SPLIT_OFFSET):
 * at the top a list must put him outside about the top 20 against a top-5 elsewhere, at
 * rank 50 one must say 110. A pure ratio flagged 2 vs 4 (Shai Gilgeous-Alexander) as a
 * split; the offset keeps the flag for real arguments. A plain rule a reader can check
 * against the printed ranks, rather than a model quantity.
 */
export const SPLIT_RATIO = 2;
export const SPLIT_OFFSET = 10;
/** Gaps are only listed for players someone could trade for: rostered, or inside this market rank. */
export const GAP_RELEVANT_RANK = 200;
/** And only when the two ranks differ by at least half again (|Δ| >= log 1.5 on the log scale). */
export const MIN_GAP = Math.log(1.5);

/**
 * @param {Record<string, number>} ranks observed ranks by source id
 * @returns {{ id: string, short: string, label: string, rank: number }[]}
 */
export function spreadTokens(ranks) {
  return SPREAD_ORDER.filter((id) => ranks?.[id] != null).map((id) => ({
    id,
    short: SOURCE_SHORT[id],
    label: SOURCE_LABEL[id],
    rank: ranks[id],
  }));
}

/** "Consensus 12. Hashtag Basketball 9, ..." for screen readers. */
export function spreadSentence(c) {
  if (!c) return "Consensus rank unknown.";
  const head = c.rank != null ? `Consensus rank ${c.rank}.` : "No consensus rank: too few sources rank him.";
  const parts = spreadTokens(c.ranks).map((t) => `${t.label} ${t.rank}`);
  return parts.length ? `${head} ${parts.join(", ")}.` : head;
}

/** The printed ranks' worst and best are far enough apart to call the row split. */
export function isSplit(ranks) {
  const v = Object.values(ranks ?? {});
  return v.length >= 2 && Math.max(...v) + SPLIT_OFFSET >= SPLIT_RATIO * (Math.min(...v) + SPLIT_OFFSET);
}

/**
 * Both sides of a package on the market's curve: the sum of each side's players'
 * consensus values (consensus rank through the app's base curve). Picks and players
 * without a consensus rank are counted, never valued.
 * @param {{ id: string }[]} give
 * @param {{ id: string }[]} get
 * @param {Record<string, { rank: number|null, value: number|null }>} players
 * @param {{ givePicks?: number, getPicks?: number }} [picks]
 */
export function sidesOnConsensus(give, get, players, { givePicks = 0, getPicks = 0 } = {}) {
  const side = (list, pickCount) => {
    let total = 0;
    let ranked = 0;
    let unranked = 0;
    for (const p of list) {
      const c = players?.[p.id];
      if (c?.value != null) {
        total += c.value;
        ranked++;
      } else unranked++;
    }
    return { total, ranked, unranked, picks: pickCount };
  };
  const g = side(give, givePicks);
  const t = side(get, getPicks);
  const sum = g.total + t.total;
  return { give: g, get: t, getShare: sum > 0 ? t.total / sum : null };
}

/** The one-line "consensus says", plus what it leaves out, or null when it has nothing to say. */
export function consensusLine(s, fmt = (n) => n.toLocaleString("en-US")) {
  if (!s || s.give.ranked + s.get.ranked === 0) return null;
  const pct = Math.round((s.getShare ?? 0) * 100);
  const text = `You send ${fmt(s.give.total)}, you get ${fmt(s.get.total)}: ${pct}% of the package comes your way.`;
  const left = [];
  const picks = s.give.picks + s.get.picks;
  const unranked = s.give.unranked + s.get.unranked;
  if (picks) left.push(`${picks} ${picks === 1 ? "pick" : "picks"}`);
  if (unranked) left.push(`${unranked} unranked ${unranked === 1 ? "player" : "players"}`);
  return { text, pct, leftOut: left.length ? `Left out: ${left.join(" and ")}.` : null };
}

/**
 * The /consensus page's two lists and its board.
 * @param {{ rows: any[], sources: any[] }} c a loadConsensus result
 * @param {{ players: Map<string, any>, owners: Map<string, { rosterId: number, name: string }>, me?: number|null, limit?: number, gapLimit?: number }} ctx
 */
export function consensusBoardView(c, { players, owners, me = null, limit = 100, gapLimit = 8 }) {
  const decorate = (r) => {
    const p = players.get(r.playerId);
    const owner = owners.get(r.playerId) ?? null;
    return {
      playerId: r.playerId,
      name: p?.fullName ?? "Unknown player",
      team: p?.team ?? null,
      position: p?.position ?? null,
      age: p?.age ?? null,
      rank: r.rank,
      ranks: r.ranks,
      tokens: spreadTokens(r.ranks),
      low: Math.min(...Object.values(r.ranks)),
      high: Math.max(...Object.values(r.ranks)),
      split: isSplit(r.ranks),
      marketRank: r.marketRank,
      oursRank: r.oursRank,
      gap: r.gap,
      owner: owner?.name ?? null,
      mine: me != null && owner?.rosterId === me,
    };
  };
  const ranked = c.rows.filter((r) => r.rank != null);
  const relevant = ranked.filter(
    (r) => r.gap != null && r.marketRank != null && r.oursRank != null && Math.abs(r.gap) >= MIN_GAP && (r.marketRank <= GAP_RELEVANT_RANK || owners.has(r.playerId)),
  );
  const byGap = (a, b) => Math.abs(b.gap) - Math.abs(a.gap) || a.rank - b.rank;
  const ok = c.sources.filter((s) => s.status === "ok");
  const external = c.sources.filter((s) => s.id === "hb" || s.id === "dd" || s.id === "fp");
  const printed = external.reduce((n, s) => n + s.rows, 0);
  const matched = external.reduce((n, s) => n + s.matched, 0);
  const totalWeight = ok.reduce((n, s) => n + (s.weight ?? 0), 0);
  return {
    stats: {
      sourcesOk: ok.length,
      sourcesAll: c.sources.length,
      ranked: ranked.length,
      matched,
      printed,
      matchPct: printed ? Math.round((matched / printed) * 1000) / 10 : null,
    },
    // our rank better than the market's: Δ < 0
    oursHigher: relevant.filter((r) => r.gap < 0).sort(byGap).slice(0, gapLimit).map(decorate),
    // the market's rank better than ours: Δ > 0
    marketHigher: relevant.filter((r) => r.gap > 0).sort(byGap).slice(0, gapLimit).map(decorate),
    board: ranked.slice(0, limit).map(decorate),
    boardTotal: ranked.length,
    sources: c.sources.map((s) => ({
      ...s,
      share: s.status === "ok" && totalWeight > 0 && s.weight != null ? Math.round((s.weight / totalWeight) * 100) : null,
    })),
  };
}

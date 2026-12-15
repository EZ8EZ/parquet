/**
 * THE CONSENSUS LOADER (D241). Reads public dynasty rankings at request time, matches
 * their names to Sleeper ids, adds Sleeper's dynasty ADP and our own value score, and
 * pools them with the EM model in ./consensusModel.js.
 *
 * Sources (see ./sources.js for each parser):
 *   hb   Hashtag Basketball's dynasty rankings (top 400, next 5 seasons, its default view)
 *   dd   Dizzle Dynasty's 9-cat/points dynasty rankings: the newest free rankings post on
 *        the Substack, and the public Google Sheet it links
 *   fp   FantasyPros' dynasty expert consensus (itself an average of a few experts)
 *   sl   Sleeper's dynasty ADP, already in the corpus (D116); no extra request
 *   ours our value score, as an order over the whole player pool
 *
 * NEVER THROWS, AND NOTHING IS COMMITTED. Each source has one 8-second budget for all of
 * its requests; a timeout, a non-200, a page that parses to nothing, or a parse error
 * marks that source "failed" with its reason and the consensus is built from the rest.
 * The rankings are other people's work: they are read here, never written into the repo.
 *
 * CACHING. Each source's PARSED rows are kept for a day in Next's shared cache through
 * `unstable_cache` (the documented non-fetch cache for an app not on Cache Components,
 * node_modules/next/dist/docs/01-app/02-guides/caching-without-cache-components.md). The
 * small requests also carry `next: { revalidate: 86400 }`. Hashtag Basketball's page is
 * ~3.7 MB, over the fetch cache's 2 MB per-entry limit, so its download is `no-store` and
 * only the parsed ~400 rows are cached. A failed load throws inside the cached function,
 * so a failure is never cached for a day.
 */
import { unstable_cache } from "next/cache";
import { baseAtRank, cachedValuePlayers } from "../valuation/index.js";
import { buildNameIndex, matchName } from "./nameMatch.js";
import { aggregateConsensus, isInSeason } from "./consensusModel.js";
import { SOURCE_LABEL, SOURCE_SHORT, SPREAD_ORDER } from "./consensusView.js";
import {
  DIZZLE_FALLBACK_SHEET,
  SOURCE_URLS,
  latestDizzleRankingsPost,
  parseDizzleCsv,
  parseFantasyPros,
  parseHashtag,
  sheetIdFromPost,
} from "./sources.js";

export const FETCH_TIMEOUT_MS = 8_000;
export const REVALIDATE_S = 86_400;
/** A generic client name: no personal or league detail ever goes out in a request. */
const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; dynasty-rankings-reader/1.0)", accept: "*/*" };

/** Display metadata, in board order. Labels come from the client-safe view module, so they cannot drift. */
const SOURCE_URL = { hb: SOURCE_URLS.hashtag, dd: "https://dizzledynasty.substack.com", fp: SOURCE_URLS.fantasypros, sl: null, ours: null };
export const SOURCE_META = SPREAD_ORDER.map((id) => ({ id, label: SOURCE_LABEL[id], short: SOURCE_SHORT[id], url: SOURCE_URL[id] }));

/**
 * `unstable_cache` when a Next incremental cache is reachable, else a direct call (vitest
 * and scripts have no cache; Next throws an invariant there). Same as the Sleeper provider.
 */
async function cachedOrDirect(load, keyParts) {
  const cached = unstable_cache(load, keyParts, { revalidate: REVALIDATE_S, tags: ["consensus"] });
  try {
    return await cached();
  } catch (err) {
    if (String(err?.message ?? "").includes("incrementalCache missing")) return load();
    throw err;
  }
}

async function getText(fetchImpl, url, signal, { big = false } = {}) {
  const res = await fetchImpl(url, {
    headers: HEADERS,
    signal,
    ...(big ? { cache: "no-store" } : { next: { revalidate: REVALIDATE_S } }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** Each loader returns `{ rows, asOf, note? }` or throws with a short reason. */
async function loadHashtag(fetchImpl, signal) {
  const html = await getText(fetchImpl, SOURCE_URLS.hashtag, signal, { big: true });
  const { rows, asOf, skipped } = parseHashtag(html);
  if (!rows.length) throw new Error("page parsed to 0 players");
  return { rows, asOf, note: skipped ? `${skipped} draft-pick rows left out` : null };
}
async function loadDizzle(fetchImpl, signal) {
  let sheet = null;
  let asOf = null;
  let note = null;
  try {
    const archive = JSON.parse(await getText(fetchImpl, SOURCE_URLS.dizzleArchive, signal));
    const post = latestDizzleRankingsPost(archive);
    if (post) {
      asOf = post.date;
      note = post.title;
      const body = JSON.parse(await getText(fetchImpl, SOURCE_URLS.dizzlePost(post.slug), signal));
      sheet = sheetIdFromPost(body);
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    note = "newest post not found; read the November 2026 sheet";
  }
  const csv = await getText(fetchImpl, SOURCE_URLS.dizzleSheetCsv(sheet ?? DIZZLE_FALLBACK_SHEET), signal);
  const { rows } = parseDizzleCsv(csv);
  if (!rows.length) throw new Error("sheet parsed to 0 players");
  return { rows, asOf, note };
}
async function loadFantasyPros(fetchImpl, signal) {
  const html = await getText(fetchImpl, SOURCE_URLS.fantasypros, signal);
  const { rows, asOf, experts } = parseFantasyPros(html);
  if (!rows.length) throw new Error("page parsed to 0 players");
  return { rows, asOf, note: experts ? `average of ${experts} experts` : null };
}
const LOADERS = { hb: loadHashtag, dd: loadDizzle, fp: loadFantasyPros };

/**
 * One external source, never throwing.
 * @returns {Promise<{ id: string, status: "ok"|"failed", reason: string|null, rows: any[], asOf: string|null, note: string|null }>}
 */
export async function fetchSource(id, { fetchImpl = fetch, cache = true } = {}) {
  const load = () => LOADERS[id](fetchImpl, AbortSignal.timeout(FETCH_TIMEOUT_MS));
  try {
    const out = cache ? await cachedOrDirect(load, [`consensus-${id}-v1`]) : await load();
    return { id, status: "ok", reason: null, rows: out.rows, asOf: out.asOf ?? null, note: out.note ?? null };
  } catch (err) {
    const name = err?.name;
    const reason =
      name === "TimeoutError" || name === "AbortError"
        ? `no answer in ${FETCH_TIMEOUT_MS / 1000} s`
        : String(err?.message ?? err).slice(0, 120);
    return { id, status: "failed", reason, rows: [], asOf: null, note: null };
  }
}

/** Sleeper's dynasty ADP as an ordinal over the players that carry one. */
export function sleeperAdpRanks(players) {
  const list = [...(players instanceof Map ? players.values() : players)]
    .filter((p) => typeof p.dynastyAdp === "number" && p.dynastyAdp > 0 && p.dynastyAdp < 999)
    .sort((a, b) => a.dynastyAdp - b.dynastyAdp || a.playerId.localeCompare(b.playerId));
  return new Map(list.map((p, i) => [p.playerId, i + 1]));
}
/**
 * Our value score as an ordinal over every player it prices above zero ON EVIDENCE.
 *
 * A player with no market ordinal and no production record is priced by valuePlayer's
 * placeholder rank (260) - measured 2026-12-15, 1,154 of the 1,646 players valued above
 * zero, none of them rostered here. Their values (12 to 26) sort ABOVE genuine market
 * ranks past about 290 (Jarace Walker, market rank 318, is priced 9), so ranking them
 * would hand ~1,150 unknowns our ranks 300-1,450 and push real players behind them.
 * They are left out: unknown, not ranked (D19).
 */
export function ourRanks(values) {
  const list = [...values.values()]
    .filter((v) => v.value > 0 && !(v.marketRank == null && !v.productionBacked))
    .sort((a, b) => b.value - a.value || a.playerId.localeCompare(b.playerId));
  return new Map(list.map((v, i) => [v.playerId, i + 1]));
}

/**
 * Printed rows -> playerId -> rank, keeping the best rank when two rows land on one id.
 * @returns {{ ranks: Map<string, number>, matched: number, ambiguous: string[], unmatched: string[], n: number }}
 */
export function matchRows(rows, index) {
  const ranks = new Map();
  const ambiguous = [];
  const unmatched = [];
  let matched = 0;
  for (const r of rows) {
    const m = matchName(index, r);
    if (!m.playerId) {
      (m.how === "ambiguous" ? ambiguous : unmatched).push(r.name);
      continue;
    }
    matched++;
    const prev = ranks.get(m.playerId);
    if (prev == null || r.rank < prev) ranks.set(m.playerId, r.rank);
  }
  const n = rows.reduce((mx, r) => Math.max(mx, r.rank), 0);
  return { ranks, matched, ambiguous, unmatched, n };
}

/**
 * @typedef {Object} ConsensusResult
 * @property {string} builtAt
 * @property {ReturnType<typeof aggregateConsensus>["rows"]} rows
 * @property {Map<string, any>} byId
 * @property {{ id: string, label: string, short: string, url: string|null, status: "ok"|"failed", reason: string|null, asOf: string|null, note: string|null, rows: number, matched: number, unmatched: string[], ambiguous: string[], weight: number|null, sigma: number|null, bias: number|null, ageDays: number|null }[]} sources
 * @property {number} usable how many sources made it into the model
 */

/**
 * Build the consensus. Never throws: with every public source down it still returns our
 * score and Sleeper's ADP, and every external source says why it is missing.
 * @param {any} h the league corpus (getLeagueHistory)
 * @param {{ fetchImpl?: typeof fetch, now?: Date, cache?: boolean, values?: Map<string, any> }} [opts]
 * @returns {Promise<ConsensusResult>}
 */
export async function loadConsensus(h, { fetchImpl = fetch, now = new Date(), cache = true, values } = {}) {
  const external = await Promise.all(["hb", "dd", "fp"].map((id) => fetchSource(id, { fetchImpl, cache })));
  let vals = values;
  try {
    vals = vals ?? cachedValuePlayers(h);
  } catch {
    vals = new Map();
  }
  const index = buildNameIndex(h.players ?? new Map());
  const sources = [];
  const meta = [];
  for (const ext of external) {
    const m = SOURCE_META.find((s) => s.id === ext.id);
    const matched = ext.status === "ok" ? matchRows(ext.rows, index) : null;
    if (matched && matched.ranks.size) sources.push({ id: ext.id, ranks: matched.ranks, n: matched.n, asOf: ext.asOf });
    meta.push({
      ...m,
      status: ext.status,
      reason: ext.reason,
      asOf: ext.asOf,
      note: ext.note,
      rows: ext.rows.length,
      matched: matched?.matched ?? 0,
      unmatched: matched?.unmatched ?? [],
      ambiguous: matched?.ambiguous ?? [],
    });
  }
  const today = now.toISOString().slice(0, 10);
  const sl = sleeperAdpRanks(h.players ?? new Map());
  meta.push({
    ...SOURCE_META[3],
    status: sl.size ? "ok" : "failed",
    reason: sl.size ? null : "no dynasty ADP in the player data",
    asOf: sl.size ? today : null,
    note: null,
    rows: sl.size,
    matched: sl.size,
    unmatched: [],
    ambiguous: [],
  });
  if (sl.size) sources.push({ id: "sl", ranks: sl, n: sl.size, asOf: today });
  const ours = ourRanks(vals);
  meta.push({ ...SOURCE_META[4], status: ours.size ? "ok" : "failed", reason: ours.size ? null : "no values", asOf: today, note: null, rows: ours.size, matched: ours.size, unmatched: [], ambiguous: [] });
  if (ours.size) sources.push({ id: "ours", ranks: ours, n: ours.size, asOf: today, ours: true });

  const model = sources.length ? aggregateConsensus(sources, { now, inSeason: isInSeason(now) }) : { rows: [], byId: new Map(), sources: [] };
  for (const m of meta) {
    const s = model.sources.find((x) => x.id === m.id);
    Object.assign(m, { weight: s?.weight ?? null, sigma: s?.sigma ?? null, bias: s?.bias ?? null, ageDays: s?.ageDays ?? null });
  }
  return { builtAt: now.toISOString(), rows: model.rows, byId: model.byId, sources: meta, usable: sources.length };
}

/**
 * The slice of a consensus a client component needs for a set of players: plain JSON,
 * so it can cross the server/client boundary as a resolved promise.
 * @param {ConsensusResult} c
 * @param {Iterable<string>} ids
 */
export function consensusForIds(c, ids) {
  /** @type {Record<string, { rank: number|null, thin: boolean, ranks: Record<string, number>, value: number|null, gap: number|null }>} */
  const players = {};
  for (const id of ids) {
    const r = c.byId.get(id);
    if (!r) continue;
    players[id] = {
      rank: r.rank,
      thin: r.thin,
      ranks: r.ranks,
      value: r.rank == null ? null : consensusValue(r.rank),
      gap: r.gap == null ? null : Math.round(r.gap * 100) / 100,
    };
  }
  return {
    players,
    sources: c.sources.filter((s) => s.status === "ok").map((s) => ({ id: s.id, short: s.short, label: s.label })),
    failed: c.sources.filter((s) => s.status !== "ok").map((s) => s.label),
  };
}

/**
 * A consensus rank on the app's own value curve: the same base curve every price starts
 * from (lib/valuation `baseAtRank`, D117), with none of our multipliers. So "consensus
 * says" sums both sides of a trade on one scale the market set, not on ours.
 * @param {number} rank
 */
export function consensusValue(rank) {
  return Math.round(baseAtRank(rank));
}

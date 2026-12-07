/**
 * LeagueHistory — the single corpus object every derivation engine consumes.
 *
 * READS ARE DB-FREE. The corpus (chain, rosters, players, transactions) is read
 * live from the provider so the app runs on serverless/Vercel with no database
 * (Sleeper fetches are cached by Next's data cache). The DB is used ONLY to persist
 * user annotations, and even that is best-effort: if it's unavailable, reads still
 * work and the fixture demo seeds its own annotation in code.
 * The engines (strategy, dossier, gameplan, superlatives) are pure functions over
 * this object.
 */
import {
  activeLeagueId,
  defaultUsername,
  getLeagueProvider,
  providerName,
} from "./providers/index.js";
import {
  assembleChain,
  collectTradedPicks,
  collectTransactions,
} from "./ingest.js";
import { coalesceCommissionerTrades } from "./derive/coalesce.js";
import { applyManualTrades } from "./derive/manualTrades.js";
import { readSeat, viewAuthorId } from "./auth/server.js";
import { entryRedirectTarget, isOpen, LENS_COOKIE, parseLens, PATH_HEADER } from "./auth/entry.js";
import { timed } from "./timing.js";
import { createMemo } from "./util/memo.js";
import { auxGapList, gapFrom } from "./util/gaps.js";
/**
 * @typedef {import('./providers/types.js').BracketGame} BracketGame
 * @typedef {import('./providers/types.js').LeagueDetail} LeagueDetail
 * @typedef {import('./providers/types.js').LeagueUser} LeagueUser
 * @typedef {import('./providers/types.js').Matchup} Matchup
 * @typedef {import('./providers/types.js').Player} Player
 * @typedef {import('./providers/types.js').Roster} Roster
 * @typedef {import('./providers/types.js').TradedPick} TradedPick
 * @typedef {import('./providers/types.js').Transaction} Transaction
 */
/**
 * @typedef {Object} Annotation
 * @property {string} transactionId
 * @property {string} ownerId Durable author identity — a Sleeper platform user id
 *   (a PRINCIPAL's ownerId, D22), never a roster id.
 * @property {string} reasoning
 * @property {string|null} posture
 * @property {Date} createdAt
 * @property {Date} updatedAt
 */
/**
 * Matchup tagged with its season (the domain Matchup carries only week).
 * @typedef {Matchup & { season: string }} HistoryMatchup
 */
/**
 * @typedef {Object} Me
 * @property {string} userId
 * @property {number|null} rosterId
 * @property {string} displayName
 * @property {string|null} teamName
 */
/**
 * The single corpus object every derivation engine (strategy, dossier, gameplan,
 * superlatives) consumes as a pure function's input. See this file's header for
 * what's DB-free vs DB-backed.
 * @typedef {Object} LeagueHistory
 * @property {string} provider
 * @property {LeagueDetail} currentLeague
 * @property {LeagueDetail[]} chain oldest -> newest
 * @property {LeagueUser[]} users
 * @property {Map<string, LeagueUser>} usersById
 * @property {Map<number, Roster>} rostersById
 * @property {Roster[]} rosters
 * @property {Map<string, Player>} players
 * @property {Transaction[]} transactions chronological asc
 * @property {TradedPick[]} tradedPicks current-league snapshot: who owns which future pick right now
 * @property {TradedPick[]} tradedPicksHistory pick movement across every season in the chain
 * @property {HistoryMatchup[]} matchups
 * @property {Map<string, BracketGame[]>} brackets winners bracket per season
 * @property {Map<string, Annotation>} annotations keyed by `annotationKey(transactionId, ownerId)`
 * @property {Me} me the LENS: whose public data this render is about
 * @property {string|null} [authorId] the SEAT: whose private authorship this request may read/edit (see `viewerAuthorId`)
 * @property {number} currentSeasonYear
 * @property {import('./util/gaps.js').Gap[]} [gaps] what failed to load while this
 *   corpus was assembled (endpoint, season, week, reason). A failed transaction week
 *   is listed here and is NOT an empty week. Optional so hand-built test corpora need
 *   not carry it; absent reads as "nothing known to be missing".
 * @property {Set<string>} [completedDraftSeasons] seasons whose rookie draft for the CURRENT
 *   league is `complete` on the provider (D115). Their picks are spent: Sleeper keeps
 *   listing them in traded_picks, but nothing is left to trade or value. Optional so
 *   hand-built test corpora need not carry it - absent reads as "no draft has run".
 */
/**
 * The annotations map is keyed by (transactionId, ownerId), NOT by transactionId
 * alone — a trade has two sides sharing one transactionId, and each side's
 * reasoning (if either bothered to write any) is independent. Every reader MUST
 * go through this key (or `myAnnotation` below) rather than `Map#get(transactionId)`
 * directly, or it will silently resolve to whichever author happens to be in the
 * map — possibly not the viewer at all.
 * @param {string} transactionId
 * @param {string} ownerId
 * @returns {string}
 */
export function annotationKey(transactionId, ownerId) {
  return `${transactionId}::${ownerId}`;
}
/**
 * Whose private authorship this request holds - the identity `myAnnotation` reads
 * against, and the one every downstream engine (ledger, strategy, recap) inherits
 * by going through it.
 *
 * `undefined` means "not resolved by an identity layer", which is a hand-built
 * corpus: a test fixture, a script. Those get the legacy answer, the lens, so
 * `buildFixtureHistory` and every test spread from it keep behaving exactly as they
 * did before seats existed. `null` is the OTHER thing entirely - an identity layer
 * ran and concluded this view holds no private authorship at all (see
 * `viewAuthorId` in lib/auth/seat.js) - and it must not collapse back to the lens,
 * which is precisely the bug the seat exists to fix.
 * @param {LeagueHistory} h
 * @returns {string|null}
 */
export function viewerAuthorId(h) {
  return h.authorId === undefined ? h.me.userId : h.authorId;
}
/** The VIEWER's own annotation for a transaction, or null. The one sanctioned way
 *  to answer "did I annotate this" — never `h.annotations.get(transactionId)`.
 * @param {LeagueHistory} h
 * @param {string} transactionId
 * @returns {Annotation|null}
 */
export function myAnnotation(h, transactionId) {
  const author = viewerAuthorId(h);
  if (!author) return null;
  return h.annotations.get(annotationKey(transactionId, author)) ?? null;
}
/**
 * Fixture-only seed annotation so the revealed-vs-stated demo works with no DB and
 * no seed script (the 2022 rebuild statement that the 2025 pivot contradicts).
 * Authored by "u1" — the fixture's own EZ8 seat (see providers/fixture/generate.js).
 */
/** @type {Annotation[]} */
const FIXTURE_SEED_ANNOTATIONS = [
  {
    transactionId: "fx-2022-rebuildA",
    ownerId: "u1",
    reasoning:
      "Full rebuild. I'm getting younger and stockpiling first-round picks. " +
      "Not chasing wins for the next 2-3 years - the goal is a young core that " +
      "peaks together. Moving every veteran who isn't part of the future.",
    posture: "rebuild",
    createdAt: new Date(0),
    updatedAt: new Date(0),
  },
];
/** Best-effort annotation load: DB if reachable, else empty; + fixture seed.
 * @param {string} providerNm
 * @returns {Promise<Map<string, Annotation>>}
 */
async function loadAnnotations(providerNm) {
  const map = new Map();
  if (providerNm === "fixture") {
    for (const a of FIXTURE_SEED_ANNOTATIONS) {
      map.set(annotationKey(a.transactionId, a.ownerId), a);
    }
  }
  // No database configured (D18's default deployment): skip Prisma entirely rather
  // than importing it and failing a connection on every assembly. Mirrors
  // `databaseConfigured()` in ./db.js, inlined so this check does not load Prisma.
  if (!(process.env.DATABASE_URL ?? "").trim()) return map;
  try {
    const { prisma } = await import("./db.js");
    const rows = await prisma.annotation.findMany();
    for (const a of rows) {
      map.set(annotationKey(a.transactionId, a.ownerId), {
        transactionId: a.transactionId,
        ownerId: a.ownerId,
        reasoning: a.reasoning,
        posture: a.posture,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
      });
    }
  } catch (err) {
    // DB not configured/reachable (e.g. Vercel without Postgres) — reads still work.
    //
    // The DEGRADATION stays (D18: the database is optional and no read may hard-fail
    // on it), but it no longer happens in silence. An empty annotations map on a
    // configured-but-broken database renders as "you have captured nothing", which is
    // the read-side twin of the write bug that lost a note in production: it invites
    // someone to retype reasoning the app merely failed to fetch.
    const { databaseConfigured, describeDbError } = await import("./db.js");
    if (databaseConfigured()) {
      const failure = describeDbError(err);
      console.error(
        `[annotations] LOAD FAILED against a configured database - the ledger will render as empty (code=${failure.code ?? "none"}): ${failure.message}`,
      );
    }
  }
  return map;
}
/**
 * Weekly matchups across the chain.
 *
 * DELIBERATELY FIXTURE-ONLY. Matchups exist solely to power the "trades after a
 * loss" (tilt) signal, and loading them live costs ~110 requests and roughly 15s of
 * cold-start latency. Measured on the real league it does work (1232 matchups, 4
 * managers flagged), but the owner judged that read not worth answering, so we don't
 * pay for it. Dossiers degrade cleanly: `afterLoss` is simply null and the tag never
 * fires. Flip this to load for all providers if the signal is ever wanted back.
 * @param {LeagueDetail[]} chain
 * @returns {Promise<HistoryMatchup[]>}
 */
async function loadMatchups(chain) {
  if (providerName() !== "fixture") return [];
  const provider = getLeagueProvider();
  const out = [];
  for (const league of chain) {
    for (let w = 1; w <= 22; w++) {
      const ms = await provider.getMatchups(league.leagueId, w);
      for (const m of ms) out.push({ ...m, week: w, season: league.season });
    }
  }
  return out;
}
/**
 * Sleeper's dynasty market for the current season (D116). One request, cached in
 * the shared fetch cache. Every failure degrades to an EMPTY map - a provider without the
 * method (fixture, CSV), a network error, a malformed payload - and an empty map
 * means valuation prices off `search_rank` exactly as it did before D116. The market
 * is an input the model prefers, never one the corpus depends on.
 * @param {{ getMarket?: (season: string) => Promise<Map<string, import('./providers/types.js').MarketEntry>> }} provider
 * @param {string} season
 * @returns {Promise<Map<string, import('./providers/types.js').MarketEntry>>}
 */
async function loadMarket(provider, season, gaps) {
  if (!provider.getMarket) return new Map();
  try {
    const market = await provider.getMarket(season);
    if (market.size) lastGoodMarket.set(season, market);
    return market;
  } catch (err) {
    // Last good market for the season if we ever had one (red-team, D116): a single
    // failed fetch must not reprice the whole league onto the redraft ordinal. The
    // shared fetch cache already serves a stale copy through a failed refresh, so
    // reaching here means no cached copy exists either. Then valuation does fall back
    // to the redraft rank - and the gap says so on the page instead of in silence.
    const last = lastGoodMarket.get(season);
    if (last) return last;
    gaps.push(gapFrom(err, { endpoint: "market", season }));
    return new Map();
  }
}
/** @type {Map<string, Map<string, import('./providers/types.js').MarketEntry>>} */
const lastGoodMarket = new Map();
/**
 * A copy of `p` carrying its market entry. A COPY, because the provider memoizes its
 * player list across corpus assemblies and the market refreshes on its own clock; a
 * mutation would leak one assembly's ADP into the next one's players.
 * @param {Player} p
 * @param {import('./providers/types.js').MarketEntry|undefined} m
 * @returns {Player}
 */
function withMarket(p, m) {
  if (!m) return p;
  return {
    ...p,
    dynastyAdp: m.dynastyAdp,
    redraftAdp: m.redraftAdp,
    projection: m.projection,
  };
}
/**
 * Winners brackets across the chain.
 *
 * Unlike matchups (deliberately fixture-only - see above), this is cheap: ONE request
 * per season, not one per week, and it answers the single question a dynasty league
 * cares most about. Every failure mode degrades to "no bracket for that season":
 * providers without the method (CSV), seasons whose playoffs have not been generated,
 * and a rate-limited response that comes back `null` rather than an array.
 *
 * Typed narrowly to just the one method this function calls, rather than the full
 * `LeagueProvider` interface: the concrete provider classes (Sleeper/CSV/fixture)
 * are not themselves JSDoc-annotated yet (out of this pass's scope — see D88), so
 * their inferred shapes don't structurally match `LeagueProvider` in every field,
 * and this function only ever needed `getBracket` anyway.
 * @param {{ name: string, getBracket?: (leagueId: string, kind: import('./providers/types.js').BracketKind) => Promise<BracketGame[]> }} provider
 * @param {LeagueDetail[]} chain
 * @returns {Promise<Map<string, BracketGame[]>>}
 */
async function loadBrackets(provider, chain, gaps) {
  const out = new Map();
  if (!provider.getBracket) return out;
  const results = await Promise.all(
    chain.map(async (league) => {
      try {
        return {
          season: league.season,
          games: await provider.getBracket(league.leagueId, "winners", {
            complete: league.status === "complete",
          }),
        };
      } catch (err) {
        gaps.push(
          gapFrom(err, {
            endpoint: "brackets",
            season: league.season,
            id: league.leagueId,
          }),
        );
        return { season: league.season, games: [] };
      }
    }),
  );
  for (const r of results) if (r.games.length) out.set(r.season, r.games);
  return out;
}
/**
 * @param {string} meUserId
 * @param {LeagueUser[]} users
 * @param {Roster[]} rosters
 * @returns {Me}
 */
function resolveMe(meUserId, users, rosters) {
  const user = users.find((u) => u.userId === meUserId) ?? users[0];
  const roster = rosters.find((r) => r.ownerId === user?.userId);
  return {
    userId: user?.userId ?? meUserId,
    rosterId: roster?.rosterId ?? null,
    displayName: user?.displayName ?? "You",
    teamName: user?.teamName ?? null,
  };
}
/**
 * The identity-independent piece of the corpus — everything `LeagueHistory` has
 * except `me`/`authorId`, plus the default "me" username resolution `getLeagueHistory`
 * layers a lens onto.
 * @typedef {Omit<LeagueHistory, 'me'|'authorId'> & { defaultMeUserId: string }} Corpus
 */
// Per-instance reuse of the assembled corpus (lib/util/memo.js). Sleeper responses
// themselves live in the shared fetch cache; this keeps the derived object's identity
// for five minutes. A corpus built on incomplete data is kept for 30 seconds only, so
// a transient failure is retried soon instead of being served as whole.
const CORPUS_TTL_MS = 5 * 60_000;
const CORPUS_GAP_TTL_MS = 30_000;
const CORPUS_KEY = "corpus";
const corpusMemo = createMemo({
  ttlMs: (corpus) => (corpus.gaps?.length ? CORPUS_GAP_TTL_MS : CORPUS_TTL_MS),
});
/**
 * D115. Which of the CURRENT league's rookie drafts have already run.
 *
 * Sleeper's `/league/{id}/traded_picks` does not drop a season once its draft is done
 * (verified on the live league: the 2026 draft completed - 42 picks - and 2026 rows are
 * still listed), so the snapshot alone would keep pricing spent picks as capital. The
 * draft's own `status` is the only signal that says otherwise. `getDrafts` is already
 * memoized by the Sleeper provider (lineage reads the same endpoint), so this costs no
 * new fetch in steady state.
 *
 * Optional on the provider (CSV has none) and a failure here must not take the corpus
 * down: both degrade to an EMPTY set, i.e. "no draft is known to have run", which is
 * the pre-D115 behaviour rather than an invented one.
 *
 * @param {import('./providers/types.js').LeagueProvider} provider
 * @param {string} leagueId
 * @returns {Promise<Set<string>>}
 */
export async function loadCompletedDraftSeasons(provider, leagueId, gaps = []) {
  if (!provider.getDrafts) return new Set();
  try {
    const drafts = await provider.getDrafts(leagueId);
    const seasons = completedSeasonsOf(drafts);
    lastGoodCompleted.set(leagueId, seasons);
    return seasons;
  } catch (err) {
    // LAST GOOD, not empty (D116, red-team). An empty set on a transient failure would
    // resurrect every spent pick as capital for one 5-minute corpus window and could
    // flip a trade verdict between two renders. A draft that was complete stays
    // complete; the only safe direction to be stale in is this one. With no last good
    // copy the empty set is all there is, and the gap records that.
    const last = lastGoodCompleted.get(leagueId);
    if (last) return last;
    gaps.push(gapFrom(err, { endpoint: "drafts", id: leagueId }));
    return new Set();
  }
}
/** @type {Map<string, Set<string>>} */
const lastGoodCompleted = new Map();
/**
 * @param {{ season: string, status: string }[]} drafts
 * @returns {Set<string>}
 */
export function completedSeasonsOf(drafts) {
  return new Set(
    (drafts ?? [])
      .filter((d) => d.status === "complete" && d.season)
      .map((d) => String(d.season)),
  );
}
/** @returns {Promise<Corpus>} */
async function assembleCorpus() {
  const provider = getLeagueProvider();
  const leagueId = activeLeagueId();
  /** @type {import('./util/gaps.js').Gap[]} */
  const gaps = [];
  const [currentLeague, users, rosters, tradedPicks, playerList] =
    await Promise.all([
      provider.getLeague(leagueId),
      provider.getUsers(leagueId),
      provider.getRosters(leagueId),
      provider.getTradedPicks(leagueId),
      provider.getPlayers(),
    ]);
  const market = await loadMarket(provider, currentLeague.season, gaps);
  const players = new Map(
    playerList.map((p) => [p.playerId, withMarket(p, market.get(p.playerId))]),
  );
  const chain = await assembleChain(provider, leagueId, gaps);
  // Everything below depends only on `chain` (or on nothing at all) and none of the
  // five depend on each other's result, so they run concurrently rather than one
  // after another. Measured against the real league before this change: chain
  // assembly done, these five ran in series at ~5.2s + ~0.2s + ~0.01s + ~0.05s
  // (collectTransactions dominates - it is already internally fanned out over
  // 5 seasons x 25 weeks - collectTradedPicks/loadAnnotations/loadMatchups/
  // loadBrackets add their own serial time on TOP of that, for no reason: none of
  // them wait on collectTransactions's result either). Running them together bounds
  // the group by the slowest one (collectTransactions) instead of the sum.
  const [rawTransactions, tradedPicksHistory, annotations, matchups, brackets] =
    await Promise.all([
      collectTransactions(provider, chain, gaps),
      // Pick movement across ALL seasons (the current league only knows future
      // picks).
      collectTradedPicks(provider, chain, gaps),
      loadAnnotations(provider.name),
      loadMatchups(chain),
      loadBrackets(provider, chain, gaps),
    ]);
  const completedDraftSeasons = await loadCompletedDraftSeasons(
    provider,
    leagueId,
    gaps,
  );
  // Rebuild commissioner-executed (often multi-team) trades into single trades.
  //
  // We deliberately do NOT try to attach the pick component that commissioner rows
  // drop (their `draft_picks` is always empty - see API_NOTES). The traded-picks
  // snapshot has no timestamps, so the only available signal is "both parties to
  // this pick hop are also in this trade" - which, tested against the real league,
  // blamed six unrelated hops spanning three seasons on a single 2023 deal. An
  // `attachInferredPicks` that tried to harden that signal (hop-level keys, a season
  // floor, an "ambiguous means skip" guard) sat here uncalled and was DELETED in
  // D19's second pass: re-measured, it reproduced the same six wrong hops, because
  // NSL Fantasy Hoops has exactly one coalesced trade and so the ambiguity guard can
  // never fire. Guessing trade contents is worse than admitting the data is gone, so
  // what gets published is the GAP: the `coalesced-` id this function mints is what
  // `isCommissionerExecuted()` reads, and every surface that shows one of these deals
  // says the same thing about it ("Pick record missing") rather than quietly rendering
  // it as an ordinary trade (D100). A `unrecordedPickMoves()` helper was cited here for
  // three rounds as surfacing them "separately"; it never had a caller and is gone.
  //
  // The one exception is a deal the owners have written down (D202): the July 2023
  // three-team trade is recorded in lib/derive/manualTrades.data.js with its picks,
  // and `applyManualTrades` swaps that record in for the coalesced rows. The record
  // is the owners' word, not an inference, so it does not reopen D19.
  const { transactions } = applyManualTrades(coalesceCommissionerTrades(rawTransactions).transactions);
  // Default "me" identity from the configured username (fixture=EZ8; sleeper env).
  const username = defaultUsername();
  let defaultMeUserId = users[0]?.userId ?? "";
  try {
    defaultMeUserId = (await provider.getUser(username)).userId;
  } catch (err) {
    // Fall back to the first user, and say so: the default lens is then a guess.
    gaps.push(gapFrom(err, { endpoint: "user" }));
  }
  const value = {
    provider: provider.name,
    currentLeague,
    chain,
    users,
    usersById: new Map(users.map((u) => [u.userId, u])),
    rosters,
    rostersById: new Map(rosters.map((r) => [r.rosterId, r])),
    players,
    transactions,
    tradedPicks,
    tradedPicksHistory,
    matchups,
    brackets,
    annotations,
    currentSeasonYear: parseInt(currentLeague.season, 10),
    completedDraftSeasons,
    gaps,
    defaultMeUserId,
  };
  if (gaps.length) {
    console.warn(
      `[corpus] assembled with ${gaps.length} gap(s): ${gaps
        .slice(0, 5)
        .map((g) => `${g.endpoint}${g.season ? ` ${g.season}` : ""}${g.week ? ` w${g.week}` : ""} (${g.reason})`)
        .join(", ")}${gaps.length > 5 ? ", ..." : ""}`,
    );
  }
  return value;
}
/**
 * @param {boolean} [fresh]
 * @returns {Promise<Corpus>}
 */
function getCorpus(fresh = false) {
  return corpusMemo.get(
    CORPUS_KEY,
    () => timed("corpus assembly", assembleCorpus),
    { fresh },
  );
}
/**
 * Everything the current view is known to be missing: the corpus's own gaps plus
 * those of the loaders that run beside it (principals, season rosters, the draft
 * index, the regret ledger). The root layout's banner reads this.
 * @returns {Promise<import('./util/gaps.js').Gap[]>}
 */
export async function getDataGaps() {
  let corpusGaps = [];
  try {
    corpusGaps = (await getCorpus()).gaps ?? [];
  } catch {
    // A corpus that failed outright is the page's error, not a banner's.
  }
  return [...corpusGaps, ...auxGapList()];
}
/** Read the "viewing as" roster from the cookie (request scope only).
 * @returns {Promise<number|null>}
 */
/** Redirect to the team picker with `next=` when the current page needs a lens. */
async function bounceUnknownLens() {
  let path = null;
  try {
    const { headers } = await import("next/headers");
    path = (await headers()).get(PATH_HEADER);
  } catch {
    return; // not in a request scope (tests, scripts)
  }
  if (!path || isOpen(path)) return;
  const { redirect } = await import("next/navigation");
  redirect(entryRedirectTarget(path.split("?")[0], path.includes("?") ? path.slice(path.indexOf("?")) : ""));
}
async function readSelectedRosterId() {
  try {
    const { cookies } = await import("next/headers");
    return parseLens((await cookies()).get(LENS_COOKIE)?.value);
  } catch {
    return null; // not in a request scope (e.g. tests)
  }
}
/**
 * @typedef {Object} GetLeagueHistoryOpts
 * @property {boolean} [fresh] force a fresh corpus assembly, bypassing the TTL cache
 * @property {number|null} [meRosterId] override the "viewing as" roster instead of reading the cookie (tests)
 */
/**
 * @param {GetLeagueHistoryOpts} [opts]
 * @returns {Promise<LeagueHistory>}
 */
export async function getLeagueHistory(opts = {}) {
  const corpus = await getCorpus(opts.fresh);
  const selected = opts.meRosterId ?? (await readSelectedRosterId());
  let me;
  if (selected != null && corpus.rostersById.has(selected)) {
    const r = corpus.rostersById.get(selected);
    const user = r.ownerId ? corpus.usersById.get(r.ownerId) : undefined;
    me = {
      userId: user?.userId ?? r.ownerId ?? "",
      rosterId: selected,
      displayName: user?.displayName ?? `Roster ${selected}`,
      teamName: user?.teamName ?? null,
    };
  } else {
    // A lens naming no roster in this league (a stale or hand-edited cookie) is not a
    // reason to show the deploy owner's team as "you": bounce to the picker exactly as
    // a first-time visitor is, unless this page is one that works without a lens.
    if (selected != null && opts.meRosterId == null) await bounceUnknownLens();
    me = resolveMe(corpus.defaultMeUserId, corpus.users, corpus.rosters);
  }
  // The lens is settled; now the seat. In legacy mode (no AUTH_SECRET) this reduces
  // to `me.userId` and nothing downstream can tell the difference, which is the
  // whole backward-compatibility contract.
  const seat = await readSeat();
  const authorId = viewAuthorId(seat, me.userId);
  const { defaultMeUserId: _drop, ...rest } = corpus;
  void _drop;
  return { ...rest, me, authorId };
}
/** Invalidate the in-process corpus cache. Test hook, and the last resort for a
 *  writer that genuinely changed something the corpus derives from Sleeper. */
export function invalidateHistory() {
  corpusMemo.clear();
}
/**
 * Publish one just-written annotation into the cached corpus, so the writer sees their
 * own note on the very next read WITHOUT the corpus being thrown away.
 *
 * WHY THIS EXISTS. `/api/annotations` used to call `invalidateHistory()` after a
 * successful upsert, which threw away the whole corpus to publish one row: the next read
 * paid a full cold start - ~145 Sleeper requests and the 1.4s D25 calls a budget to
 * protect - plus a freshly minted `players` Map, which misses lib/valuation's WeakMap
 * and revalues every player in the league. A one-key write should not cost a league.
 * Annotations are the ONLY thing in the corpus that this process writes; everything else
 * it holds comes from Sleeper and is stale on a clock, not on our own writes. So the
 * write is applied to the cached copy directly and the TTL is left to do the job it was
 * always doing.
 *
 * WHAT IT DOES NOT REACH, MEASURED RATHER THAN ASSUMED. Next compiles route handlers
 * and server components in different layers, and this module is instantiated ONCE PER
 * LAYER: probed on the running dev server, `/api/annotations` and a page rendering the
 * same import reported different module instances, so the route handler's corpus and
 * the page's corpus are two separate caches. `invalidateHistory()` from this route
 * therefore never reached a reader's corpus either - a page render caught up on the
 * five-minute TTL, and the writer saw their own note immediately because `LedgerItem`
 * holds the text in React state, not because the server had it. That is a real and
 * separate defect (a capture is not durably visible to the reader's corpus for up to
 * five minutes) and it is NOT what this function claims to fix; what changes here is
 * that the write stops costing a reassembly to accomplish nothing. Within one layer -
 * which is what the tests exercise and what a single module registry gives you - the
 * publication is exact.
 *
 * WHY IN-PLACE MUTATION IS SAFE HERE, specifically:
 *
 *  - IDENTITY IS PRESERVED, WHICH IS THE POINT. `getLeagueHistory` shallow-spreads the
 *    corpus, so `h.annotations` IS this Map for every request served from this corpus,
 *    and `h.players` is untouched. lib/valuation's `valuesByCorpus` WeakMap keys on
 *    `h.players`, so it keeps its hit - the whole saving this change is after.
 *  - THE MUTATION IS ADDITIVE AND SCOPED TO ONE KEY. Every reader in the app reaches
 *    annotations through `myAnnotation`, a keyed lookup by (transactionId, ownerId) with
 *    no memoization behind it; nothing derives a cached aggregate from this Map that a
 *    new key could invalidate. The worst a concurrent in-flight render can observe is
 *    the writer's own note arriving a few milliseconds early, which is the behaviour the
 *    invalidation existed to produce.
 *  - THE RACE WITH A CONCURRENT ASSEMBLY CANNOT LOSE THE ROW, because the slot is read
 *    and awaited HERE rather than captured by the caller. Whatever corpus the current
 *    slot resolves to is the one mutated. An assembly that started before the database
 *    commit and therefore missed the row is still the slot we await and set into; an
 *    assembly that starts after the commit reads the row from the database itself. In
 *    both directions the next reader sees the note.
 *  - NO CACHED CORPUS AT ALL is not a failure. The next read assembles one and
 *    `loadAnnotations` reads the row it was just handed.
 *
 * Caller contract: only ever call this with a row the database ACCEPTED. Publishing an
 * unsaved note into the cache would show the writer a note that vanishes on the next
 * TTL expiry, which is the lie D36 exists to prevent, wearing a different hat.
 */
/**
 * @param {Annotation} a
 * @returns {Promise<void>}
 */
export async function publishAnnotation(a) {
  const pending = corpusMemo.peek(CORPUS_KEY);
  if (!pending) return;
  try {
    const corpus = await pending;
    corpus.annotations.set(annotationKey(a.transactionId, a.ownerId), a);
  } catch {
    // A failed assembly clears its own slot (see getCorpus); there is nothing to
    // publish into, and the next read will assemble and load this row from the DB.
  }
}

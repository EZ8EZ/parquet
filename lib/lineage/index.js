import { getLeagueProvider } from "../providers/index.js";
import { ordinal, rosterName } from "../derive/describe.js";
import { timed } from "../timing.js";
import { createMemo } from "../util/memo.js";
import { gapFrom, setAuxGaps } from "../util/gaps.js";
const EMPTY_INDEX = { supported: false, bySeason: new Map(), gaps: [] };
// Per-instance reuse (lib/util/memo.js) over the shared fetch cache. An index with a
// season missing is kept 30 s, not 5 min.
const indexMemo = createMemo({
  ttlMs: (v) => (v.gaps?.length ? 30_000 : 5 * 60_000),
});
async function assembleDraftIndex(h) {
  const provider = getLeagueProvider();
  if (!provider.getDrafts || !provider.getDraftPicks) {
    return EMPTY_INDEX;
  }
  const getDrafts = provider.getDrafts.bind(provider);
  const getDraftPicks = provider.getDraftPicks.bind(provider);
  const bySeason = new Map();
  const gaps = [];
  for (const league of h.chain) {
    let drafts;
    try {
      drafts = await getDrafts(league.leagueId, {
        complete: league.status === "complete",
      });
    } catch (err) {
      // One bad season must not sink the whole feature, but it is recorded.
      gaps.push(
        gapFrom(err, { endpoint: "drafts", season: league.season, id: league.leagueId }),
      );
      continue;
    }
    for (const draft of drafts) {
      if (draft.hydrationError) {
        gaps.push(
          gapFrom(draft.hydrationError, {
            endpoint: "drafts",
            season: draft.season || league.season,
            id: draft.draftId,
          }),
        );
      }
      let picks = [];
      try {
        picks = await getDraftPicks(draft.draftId, {
          complete: draft.status === "complete",
        });
      } catch (err) {
        gaps.push(
          gapFrom(err, {
            endpoint: "draft_picks",
            season: draft.season || league.season,
            id: draft.draftId,
          }),
        );
        picks = [];
      }
      const slotOf = new Map();
      for (const [slot, rosterId] of Object.entries(draft.slotToRosterId)) {
        slotOf.set(rosterId, Number(slot));
      }
      const byRoundSlot = new Map();
      for (const p of picks) byRoundSlot.set(`${p.round}|${p.draftSlot}`, p);
      bySeason.set(draft.season || league.season, {
        draft,
        // Trust the API's pick_no for ordering — the round/slot formula is wrong
        // for snake drafts (verified, see API_NOTES).
        picks: [...picks].sort((a, b) => a.pickNo - b.pickNo),
        slotOf,
        byRoundSlot,
      });
    }
  }
  setAuxGaps("draft-index", gaps);
  return { supported: true, bySeason, gaps };
}
/**
 * Load every draft in the league chain and index it for lineage lookups.
 *
 * Never throws: a provider without draft support, or a season whose draft fails to
 * load, simply produces a smaller index and the callers report "unresolved". A failed
 * season is listed in `gaps` (and published to the layout's banner).
 */
export async function buildDraftIndex(h, opts = {}) {
  const key = `${h.provider}|${h.currentLeague.leagueId}`;
  return indexMemo.get(
    key,
    () => timed("buildDraftIndex", () => assembleDraftIndex(h)),
    { fresh: opts.fresh },
  );
}
/** Drop the memoized draft index (mirrors `invalidateHistory`). */
export function invalidateDraftIndex() {
  indexMemo.clear();
}
// ---------------------------------------------------------------- helpers
/**
 * The reasons a pick has no player yet, in the app's own words.
 *
 * EXPORTED because the provenance rail (lib/provenance) ends an undrafted pick's
 * chain on one of these sentences and prints it verbatim. Two surfaces describing
 * the same unresolved pick in two different ways is exactly the drift this feature
 * was rebuilt to remove: /drafts owns the pick's story, provenance owns the player's,
 * and they must speak the same language about the one thing they share.
 */
export const REASON_TEXT = {
  "no-draft-support": "This data source doesn't expose drafts.",
  "no-draft": "Not drafted yet - this pick is still in the future.",
  "not-yet-drafted": "The draft hasn't reached this pick yet.",
  "slot-unknown": "No draft slot for that team this season.",
  "no-player": "The pick was made but no player was recorded.",
};
/**
 * Most recent owner of a tradeable pick, from the chain-wide history.
 *
 * `collectTradedPicks` preserves each hop in chain order (oldest league first), so
 * the LAST match is the current owner. Absent entirely = never traded.
 */
function currentOwner(h, season, round, originalRoster) {
  let owner = originalRoster;
  let wasTraded = false;
  for (const tp of h.tradedPicksHistory) {
    if (tp.season !== season || tp.round !== round) continue;
    if (tp.rosterId !== originalRoster) continue;
    owner = tp.ownerId;
    wasTraded = true;
  }
  return { owner, wasTraded };
}
function unresolved(h, season, round, originalRoster, reason, partial = {}) {
  const { owner, wasTraded } = currentOwner(h, season, round, originalRoster);
  return {
    season,
    round,
    originalRoster,
    originalRosterName: rosterName(h, originalRoster),
    label: pickLabelFor(h, season, round, originalRoster),
    resolved: false,
    reason,
    reasonText: REASON_TEXT[reason],
    draftId: null,
    draftSlot: null,
    pickNo: null,
    currentOwnerRoster: owner,
    currentOwnerName: rosterName(h, owner),
    wasTraded,
    usedByRoster: null,
    usedByName: null,
    playerId: null,
    playerName: null,
    position: null,
    team: null,
    age: null,
    ...partial,
  };
}
/** e.g. `2024 1st (orig. Wire Warriors)` - the "(orig. ...)" only when traded. */
export function pickLabelFor(h, season, round, originalRoster) {
  const { wasTraded } = currentOwner(h, season, round, originalRoster);
  const base = `${season} ${ordinal(round)}`;
  return wasTraded ? `${base} (orig. ${rosterName(h, originalRoster)})` : base;
}
/** Player display fields, preferring the live player universe over pick metadata. */
function playerFields(h, pick) {
  const p = pick.playerId ? h.players.get(pick.playerId) : undefined;
  return {
    playerId: pick.playerId,
    playerName: p?.fullName ?? pick.playerName,
    position: p?.position ?? pick.position,
    team: p?.team ?? pick.team,
    age: p?.age ?? null,
  };
}
/**
 * Trace a traded pick to the player it actually became.
 *
 * Resolution path: original roster → draft slot (reverse `slotToRosterId`) → the
 * made pick at that `(round, slot)` → its player. Returns an unresolved lineage
 * (never throws) when the draft hasn't happened or the data isn't there.
 */
export async function resolvePickLineage(h, opts) {
  const { season, round, originalRoster } = opts;
  const index = opts.index ?? (await buildDraftIndex(h));
  if (!index.supported) {
    return unresolved(h, season, round, originalRoster, "no-draft-support");
  }
  const sd = index.bySeason.get(season);
  if (!sd) return unresolved(h, season, round, originalRoster, "no-draft");
  const slot = sd.slotOf.get(originalRoster);
  if (slot == null) {
    return unresolved(h, season, round, originalRoster, "slot-unknown", {
      draftId: sd.draft.draftId,
    });
  }
  const pick = sd.byRoundSlot.get(`${round}|${slot}`);
  if (!pick) {
    return unresolved(h, season, round, originalRoster, "not-yet-drafted", {
      draftId: sd.draft.draftId,
      draftSlot: slot,
    });
  }
  if (!pick.playerId) {
    return unresolved(h, season, round, originalRoster, "no-player", {
      draftId: sd.draft.draftId,
      draftSlot: slot,
      pickNo: pick.pickNo,
    });
  }
  const { owner, wasTraded } = currentOwner(h, season, round, originalRoster);
  // The made pick's own rosterId is ground truth for who used it — better than
  // reconstructing from traded_picks, which can miss commissioner-era hops.
  const usedBy = pick.rosterId ?? owner;
  return {
    season,
    round,
    originalRoster,
    originalRosterName: rosterName(h, originalRoster),
    label: pickLabelFor(h, season, round, originalRoster),
    resolved: true,
    reason: null,
    reasonText: null,
    draftId: sd.draft.draftId,
    draftSlot: slot,
    pickNo: pick.pickNo,
    currentOwnerRoster: owner,
    currentOwnerName: rosterName(h, owner),
    wasTraded: wasTraded || usedBy !== originalRoster,
    usedByRoster: usedBy,
    usedByName: rosterName(h, usedBy),
    ...playerFields(h, pick),
  };
}
/**
 * One season's draft in true pick order, with player names and the drafting roster
 * — this is what makes "click into that player's draft and see the surrounding
 * picks" possible. Returns an empty board with a reason rather than throwing.
 */
export async function getDraftBoard(
  h,
  season,
  /**
   * `principals` NAMES THE PERSON WHO WAS ON THE CLOCK, not whoever holds that seat
   * today. Every row on this board is a decision made in `season`, so resolving the
   * roster id through `ownerAt(season, rosterId)` is exactly what D22 asks for. Without
   * it, a seat that has changed hands credited its 2022-2024 picks to the manager who
   * arrived in 2025 - and disagreed with the report cards, the superlatives and the
   * provenance rail, all three of which already name the right person for the same
   * pick. Optional, so a caller without an index degrades to the seat's current name.
   */
  opts = {},
) {
  const nameAt = (rosterId) => {
    const ownerId = opts.principals?.ownerAt(season, rosterId);
    const pr = ownerId ? opts.principals?.byOwnerId.get(ownerId) : undefined;
    return pr ? pr.teamName || pr.displayName : rosterName(h, rosterId);
  };
  const index = opts.index ?? (await buildDraftIndex(h));
  const empty = (reason, sd) => ({
    season,
    draftId: sd?.draft.draftId ?? null,
    status: sd?.draft.status ?? null,
    type: sd?.draft.type ?? null,
    rounds: sd?.draft.rounds ?? 0,
    teams: sd?.draft.teams ?? 0,
    picks: [],
    reason,
    reasonText: REASON_TEXT[reason],
  });
  if (!index.supported) return empty("no-draft-support");
  const sd = index.bySeason.get(season);
  if (!sd) return empty("no-draft");
  if (sd.picks.length === 0) return empty("not-yet-drafted", sd);
  const picks = sd.picks.map((p) => {
    const original = sd.draft.slotToRosterId[p.draftSlot] ?? null;
    const usedBy = p.rosterId ?? null;
    return {
      pickNo: p.pickNo,
      round: p.round,
      draftSlot: p.draftSlot,
      originalRoster: original,
      originalRosterName: original != null ? nameAt(original) : null,
      usedByRoster: usedBy,
      usedByName: usedBy != null ? nameAt(usedBy) : null,
      wasTraded: original != null && usedBy != null && original !== usedBy,
      isMine: h.me.rosterId != null && usedBy === h.me.rosterId,
      ...playerFields(h, p),
    };
  });
  return {
    season,
    draftId: sd.draft.draftId,
    status: sd.draft.status,
    type: sd.draft.type,
    rounds: sd.draft.rounds,
    teams: sd.draft.teams,
    picks,
    reason: null,
    reasonText: null,
  };
}
/** Every season that has a draft, newest first, with headline counts. */
export async function getDraftSeasons(h, opts = {}) {
  const index = opts.index ?? (await buildDraftIndex(h));
  const out = [];
  for (const [season, sd] of index.bySeason) {
    let tradedCount = 0;
    let mineCount = 0;
    for (const p of sd.picks) {
      const original = sd.draft.slotToRosterId[p.draftSlot];
      if (original != null && p.rosterId != null && original !== p.rosterId) {
        tradedCount++;
      }
      if (h.me.rosterId != null && p.rosterId === h.me.rosterId) mineCount++;
    }
    out.push({
      season,
      draftId: sd.draft.draftId,
      status: sd.draft.status,
      type: sd.draft.type,
      rounds: sd.draft.rounds,
      teams: sd.draft.teams,
      pickCount: sd.picks.length,
      tradedCount,
      mineCount,
    });
  }
  return out.sort((a, b) => b.season.localeCompare(a.season));
}
/**
 * Every made pick in the chain, flattened.
 *
 * The reverse of `resolvePickLineage`: that answers "what did this pick become",
 * this answers "which pick produced this player", which is the join the provenance
 * rail walks backwards through. It lives here rather than in lib/provenance because
 * the `(round, draftSlot) -> original roster` join is this module's own invariant
 * and there must not be a second copy of it.
 */
export function madePicks(index) {
  const out = [];
  for (const [season, sd] of index.bySeason) {
    for (const p of sd.picks) {
      out.push({
        season,
        round: p.round,
        pickNo: p.pickNo,
        draftSlot: p.draftSlot,
        originalRoster: sd.draft.slotToRosterId[p.draftSlot] ?? null,
        usedByRoster: p.rosterId ?? null,
        playerId: p.playerId,
        at: sd.draft.startTime,
        rounds: sd.draft.rounds,
      });
    }
  }
  return out;
}
/**
 * Every pick that ever changed hands, traced to what it became — the headline
 * "what did that first-rounder turn into?" list.
 *
 * Deduped to one row per pick identity, keeping the FINAL destination, and sorted
 * newest season first then by round.
 */
export async function getTradedPickLineages(h, opts = {}) {
  const index = opts.index ?? (await buildDraftIndex(h));
  // Last hop wins: that is the party who ultimately held the pick.
  const finalHop = new Map();
  for (const tp of h.tradedPicksHistory) {
    if (tp.ownerId === tp.rosterId && tp.previousOwnerId === tp.rosterId)
      continue;
    finalHop.set(`${tp.season}|${tp.round}|${tp.rosterId}`, {
      season: tp.season,
      round: tp.round,
      originalRoster: tp.rosterId,
      from: tp.previousOwnerId,
      to: tp.ownerId,
    });
  }
  const rows = [];
  for (const hop of finalHop.values()) {
    if (
      opts.rosterId != null &&
      hop.from !== opts.rosterId &&
      hop.to !== opts.rosterId &&
      hop.originalRoster !== opts.rosterId
    ) {
      continue;
    }
    const lineage = await resolvePickLineage(h, {
      season: hop.season,
      round: hop.round,
      originalRoster: hop.originalRoster,
      index,
    });
    rows.push({
      ...lineage,
      fromRoster: hop.from,
      fromName: rosterName(h, hop.from),
      toRoster: hop.to,
      toName: rosterName(h, hop.to),
    });
  }
  return rows.sort(
    (a, b) =>
      // Resolved (already became someone) first — that's the interesting half.
      Number(b.resolved) - Number(a.resolved) ||
      b.season.localeCompare(a.season) ||
      a.round - b.round,
  );
}

/**
 * Who to credit as the drafter, for one lineage row rendered from one perspective.
 *
 * docs/SHELVED.md S3: on the "gave" side ("which players did other managers take with
 * my old picks") the drafting team's name is the point of the row, so state it
 * every time - `usedByName` falls back to `toName` because most trades are single-hop
 * and `usedByName` is only set when the pick moved again after the last recorded
 * trade, before the draft. Everywhere else (no perspective, or "got" - you already
 * know you're the drafter) only surface the name when it disagrees with `toName`,
 * since otherwise it would just repeat what the hop arrow already showed.
 */
export function draftedByName(l, perspective) {
  if (!l?.resolved) return null;
  if (perspective === "gave") return l.usedByName ?? l.toName ?? null;
  return l.usedByName && l.usedByName !== l.toName ? l.usedByName : null;
}

/** A draft dates every pick it resolved; `created` covers a draft that never scheduled. */
function draftTimeOf(index, season) {
  const draft = index.bySeason.get(season)?.draft;
  const at = draft?.startTime ?? draft?.created ?? null;
  return at != null && Number.isFinite(at) && at > 0 ? at : null;
}
/**
 * Picks that became players, restricted to picks that changed hands.
 *
 * A pick that never moved resolving into a player is just a draft happening; the story
 * worth surfacing here is the one the drafts surface already tells, which is what a
 * TRADED pick turned into. Degrades to an empty list on any provider without drafts.
 */
export async function resolvedPickTimeline(h) {
  let index;
  try {
    index = await buildDraftIndex(h);
  } catch {
    return []; // Drafts are an optional provider capability, never a hard dependency.
  }
  if (!index.supported) return [];
  const lineages = await getTradedPickLineages(h, { index });
  const out = [];
  for (const l of lineages) {
    if (!l.resolved || !l.playerName) continue;
    const resolvedAt = draftTimeOf(index, l.season);
    if (resolvedAt == null) continue;
    const ownerRoster = l.usedByRoster ?? l.currentOwnerRoster;
    out.push({
      key: `${l.season}|${l.round}|${l.originalRoster}`,
      label: l.label,
      playerName: l.playerName,
      // Carried through because `/recap` renders a `PlayerAvatar` for each of these
      // rows, and an avatar with no id can only ever be a monogram. The lineage has
      // both fields already (`playerFields`, lib/lineage/index.js) and this projection
      // was dropping them, so with photos on that list was a column of initials by
      // construction rather than by anybody's decision (D90).
      playerId: l.playerId,
      team: l.team,
      position: l.position,
      ownerRoster,
      ownerName: l.usedByName ?? l.currentOwnerName,
      season: l.season,
      resolvedAt,
    });
  }
  return out;
}


import { MANUAL_TRADES } from "./manualTrades.data.js";

/**
 * Puts each hand-recorded trade (manualTrades.data.js, D202) in place of the
 * commissioner rows it was executed as.
 *
 * Runs after `coalesceCommissionerTrades`. It replaces whichever of the trade's
 * source rows are present: the coalesced trade, or the loose commissioner rows if
 * coalescing ever stops grouping them. A league that holds none of a record's
 * source rows (another league, the fixture) is left exactly as it was.
 *
 * The result is an ordinary `type: "trade"` transaction with the recorded picks
 * attached, plus `recorded`, which says the record came from the owners rather
 * than from Sleeper. `pickRecordMissing()` reads that to stop saying the picks
 * are unknown.
 */
export function applyManualTrades(transactions, records = MANUAL_TRADES) {
  let out = transactions;
  let applied = 0;
  for (const rec of records) {
    const sources = new Set([rec.transactionId, ...rec.sourceTransactionIds]);
    const isSource = (t) => sources.has(t.transactionId) || isCoalescedFrom(t.transactionId, rec.sourceTransactionIds);
    const hits = out.filter(isSource);
    if (!hits.length) continue;
    const base = hits[0];
    const adds = {};
    const drops = {};
    for (const p of rec.players) {
      adds[p.playerId] = p.to;
      drops[p.playerId] = p.from;
    }
    const draftPicks = rec.picks.map((p) => ({
      round: p.round,
      season: String(p.season),
      rosterId: p.rosterId,
      ownerId: p.ownerId,
      previousOwnerId: p.previousOwnerId,
    }));
    const rosterIds = Object.keys(rec.rosters).map(Number).sort((a, b) => a - b);
    const trade = {
      ...base,
      transactionId: rec.transactionId,
      type: "trade",
      status: "complete",
      season: rec.season,
      week: rec.week,
      adds,
      drops,
      draftPicks,
      rosterIds,
      consenterIds: rosterIds,
      created: Math.min(...hits.map((t) => t.created)),
      statusUpdated: Math.max(...hits.map((t) => t.statusUpdated ?? t.created)),
      recorded: { recordedAt: rec.recordedAt, source: rec.source },
    };
    out = [...out.filter((t) => !isSource(t)), trade].sort((a, b) => a.created - b.created);
    applied++;
  }
  return { transactions: out, applied };
}

/** A coalesced id built from any of these source rows. */
function isCoalescedFrom(id, sourceIds) {
  if (typeof id !== "string" || !id.startsWith("coalesced-")) return false;
  const parts = id.slice("coalesced-".length).split("+");
  return parts.some((p) => sourceIds.includes(p));
}

/**
 * Is this deal's pick side unknown? True for a commissioner-executed deal (the
 * `coalesced-` id coalesce.js mints, D19/D100) unless the owners recorded it here,
 * in which case its picks are on the transaction like any other trade's.
 */
export function pickRecordMissing(t) {
  const id = t?.transactionId;
  return typeof id === "string" && id.startsWith("coalesced-") && !t?.recorded;
}

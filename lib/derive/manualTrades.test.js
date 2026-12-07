import { describe, expect, it } from "vitest";
import { coalesceCommissionerTrades } from "./coalesce.js";
import { applyManualTrades, pickRecordMissing } from "./manualTrades.js";
import { MANUAL_TRADES } from "./manualTrades.data.js";

// The four commissioner rows of 3 Jul 2023 as the provider normalizes them.
const row = (id, created, pid, from, to) => ({
  transactionId: id,
  type: "commissioner",
  status: "complete",
  season: "2023",
  week: 1,
  created,
  statusUpdated: created,
  adds: { [pid]: to },
  drops: { [pid]: from },
  draftPicks: [],
  rosterIds: [from, to],
  consenterIds: [],
});
const rows = [
  row("981392784131178496", 1688344782434, "1974", 7, 11),
  row("981392875004981248", 1688344804000, "1648", 11, 6),
  row("981393045398618112", 1688344844000, "2012", 6, 11),
  row("981396413038772224", 1688345647633, "1081", 11, 7),
];
const unrelated = { ...row("1", 1690000000000, "9", 3, 4), type: "trade" };

describe("the July 2023 three-team trade (D202)", () => {
  const rec = MANUAL_TRADES[0];

  it("replaces the coalesced commissioner deal with the recorded trade, picks included", () => {
    const coalesced = coalesceCommissionerTrades([...rows, unrelated]).transactions;
    expect(coalesced.find((t) => t.transactionId === rec.transactionId)).toBeTruthy();
    const { transactions, applied } = applyManualTrades(coalesced);
    expect(applied).toBe(1);
    expect(transactions).toHaveLength(2);
    const t = transactions.find((x) => x.transactionId === rec.transactionId);
    expect(t).toMatchObject({ type: "trade", season: "2023", week: 1, rosterIds: [6, 7, 11], created: 1688344782434 });
    expect(t.adds).toEqual({ 1648: 6, 2012: 11, 1974: 11, 1081: 7 });
    expect(t.drops).toEqual({ 1648: 11, 2012: 6, 1974: 7, 1081: 11 });
    expect(t.draftPicks).toHaveLength(8);
    expect(t.draftPicks.slice(0, 2)).toEqual([
      { round: 1, season: "2023", rosterId: 6, previousOwnerId: 6, ownerId: 7 },
      { round: 1, season: "2023", rosterId: 7, previousOwnerId: 7, ownerId: 6 },
    ]);
    // D206: the reconstructed legs, e.g. the Terror Twins' 2024 1st (NSLKB's own) back to NSLKB.
    expect(t.draftPicks).toContainEqual({ round: 1, season: "2024", rosterId: 11, previousOwnerId: 7, ownerId: 11 });
    expect(t.recorded.recordedAt).toBe("2026-12-07");
    expect(pickRecordMissing(t)).toBe(false);
    expect(transactions).toContain(unrelated);
  });

  it("still applies if coalescing ever stops grouping the rows", () => {
    const { transactions, applied } = applyManualTrades([...rows, unrelated]);
    expect(applied).toBe(1);
    expect(transactions.map((t) => t.transactionId)).toEqual([rec.transactionId, "1"]);
  });

  it("leaves a league without the source rows untouched", () => {
    const input = [unrelated];
    const { transactions, applied } = applyManualTrades(input);
    expect(applied).toBe(0);
    expect(transactions).toBe(input);
  });

  it("every pick leg moves between the three rosters in the deal, never to the giver", () => {
    for (const p of rec.picks) {
      expect([6, 7, 11]).toContain(p.previousOwnerId);
      expect([6, 7, 11]).toContain(p.ownerId);
      expect(p.previousOwnerId).not.toBe(p.ownerId);
    }
  });

  it("matches Sleeper's commissioner rows: the same four players moved between the same rosters", () => {
    const fromRows = {};
    for (const r of rows) for (const [pid, to] of Object.entries(r.adds)) fromRows[pid] = [r.drops[pid], to];
    for (const p of rec.players) expect(fromRows[p.playerId]).toEqual([p.from, p.to]);
    expect(rec.players).toHaveLength(rows.length);
  });
});

describe("pickRecordMissing", () => {
  it("is true for an unrecorded commissioner deal and false for an ordinary trade", () => {
    expect(pickRecordMissing({ transactionId: "coalesced-1+2" })).toBe(true);
    expect(pickRecordMissing({ transactionId: "coalesced-1+2", recorded: {} })).toBe(false);
    expect(pickRecordMissing({ transactionId: "123" })).toBe(false);
    expect(pickRecordMissing(null)).toBe(false);
  });
});

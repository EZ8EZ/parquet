import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSharedLocks, writeSharedLock } from "./sharedLocks.js";

const key = { leagueId: "L1", season: "2026", week: 7, rosterId: 6, playerId: "2445" };
function fakeDb() {
  const rows = new Map();
  const k = (r) => [r.leagueId, r.season, r.week, r.rosterId, r.playerId].join("|");
  return {
    rows,
    $executeRawUnsafe: vi.fn(async () => 0),
    lockReport: {
      upsert: vi.fn(async ({ where, create, update }) => {
        const id = k(where.leagueId_season_week_rosterId_playerId);
        rows.set(id, rows.has(id) ? { ...rows.get(id), ...update } : create);
      }),
      deleteMany: vi.fn(async ({ where }) => rows.delete(k(where))),
      findMany: vi.fn(async ({ where }) => [...rows.values()].filter((r) => r.leagueId === where.leagueId && r.season === where.season && r.week === where.week)),
    },
  };
}

describe("shared lock storage (D195)", () => {
  const prev = process.env.DATABASE_URL;
  beforeEach(() => { process.env.DATABASE_URL = "postgresql://example.invalid/db"; });
  afterEach(() => { process.env.DATABASE_URL = prev; });

  it("creates the table, stores a lock, reads it back, then clears it", async () => {
    const db = fakeDb();
    expect(await writeSharedLock({ key, state: "locked", score: 18.5, reportedBy: 6 }, db)).toEqual({ shared: true });
    expect(db.$executeRawUnsafe).toHaveBeenCalled();
    expect(await readSharedLocks("L1", "2026", 7, db)).toEqual([{ ...key, score: 18.5, source: "shared" }]);
    await writeSharedLock({ key, state: "clear" }, db);
    expect(await readSharedLocks("L1", "2026", 7, db)).toEqual([]);
  });

  it("a fresh read sees a report another server instance stored; a plain one may be 15 seconds behind (D261)", async () => {
    const db = fakeDb();
    const k = { ...key, leagueId: "L9" };
    expect(await readSharedLocks("L9", "2026", 7, db)).toEqual([]);
    db.rows.set("elsewhere", { ...k, score: 20 });
    expect(await readSharedLocks("L9", "2026", 7, db)).toEqual([]);
    expect(await readSharedLocks("L9", "2026", 7, db, { fresh: true })).toHaveLength(1);
  });

  it("a read error leaves the board on the recorded file ([]), a write error throws", async () => {
    const db = fakeDb();
    db.lockReport.findMany.mockRejectedValueOnce(new Error("down"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await readSharedLocks("L2", "2026", 7, db)).toEqual([]);
    db.lockReport.upsert.mockRejectedValueOnce(new Error("down"));
    await expect(writeSharedLock({ key, state: "locked", score: 1 }, db)).rejects.toThrow("down");
    spy.mockRestore();
  });

  it("with no database configured: reads are empty, writes say so", async () => {
    process.env.DATABASE_URL = "";
    const db = fakeDb();
    expect(await readSharedLocks("L3", "2026", 7, db)).toEqual([]);
    expect(await writeSharedLock({ key, state: "locked", score: 1 }, db)).toEqual({ shared: false, reason: "no_database" });
    expect(db.lockReport.upsert).not.toHaveBeenCalled();
  });
});

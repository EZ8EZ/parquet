import { describe, expect, it } from "vitest";
import { createMemo } from "@/lib/util/memo";
import { withoutShared } from "../../scripts/lockin/calls-and-alerts.mjs";
import { DESK_HOT_MS, DESK_QUIET_MS, deskTtl } from "./source";

const live = { status: "in_season", week: 10, generatedAt: "2026-12-23T08:00:00Z", slots: [], cards: [{ weekGames: [{ status: "in_game" }] }] };
const quiet = { ...live, cards: [] };

describe("staying inside the free plan (D254)", () => {
  it("keeps a board a minute in game hours, ten minutes overnight and in the morning", () => {
    expect(deskTtl(quiet, Date.parse("2026-12-24T01:00:00Z"))).toBe(DESK_HOT_MS); // 8 PM ET
    expect(deskTtl(quiet, Date.parse("2026-12-24T06:30:00Z"))).toBe(DESK_HOT_MS); // 1:30 AM ET
    expect(deskTtl(quiet, Date.parse("2026-12-24T14:00:00Z"))).toBe(DESK_QUIET_MS); // 9 AM ET
    expect(deskTtl(quiet, Date.parse("2026-12-24T17:00:00Z"))).toBe(DESK_HOT_MS); // noon ET
  });
  it("never keeps a live board long, whatever the hour", () => {
    expect(deskTtl(live, Date.parse("2026-12-24T14:00:00Z"))).toBe(DESK_HOT_MS);
  });
  it("drops every slot a test names", async () => {
    const m = createMemo({ ttlMs: 60_000 });
    let n = 0;
    const get = (k) => m.get(k, async () => ++n);
    await get("a");
    await get("a|x");
    await get("b");
    m.deleteWhere((k) => k === "a" || k.startsWith("a|"));
    expect(await get("b")).toBe(3);
    expect(await get("a")).toBe(4);
    expect(await get("a|x")).toBe(5);
  });
  it("holds back an alert for a lock already shared in the app", () => {
    const alerts = [{ key: "10|t" }, { key: "11|t" }];
    expect(withoutShared(alerts, [{ rosterId: 6, playerId: "10" }, { rosterId: 3, playerId: "11" }], 6)).toEqual([{ key: "11|t" }]);
    expect(withoutShared(alerts, null, 6)).toEqual(alerts);
  });
});

import { describe, expect, it } from "vitest";
import { buildFixtureHistory } from "../testing/fixtureHistory.js";
import { analyzeRoster } from "../roster.js";
import { byPositionAfter, startableAfter } from "./after.js";
import { assetsOf } from "./index.js";
const h = buildFixtureHistory();
const ME = h.me.rosterId;
const mine = assetsOf(analyzeRoster(h, ME));
describe("startableAfter and byPositionAfter still answer their own questions", () => {
  it("reads a pick as neither depth nor positional value", () => {
    const pick = mine.find((a) => a.kind === "pick");
    expect(startableAfter(["a"], [], [pick])).toEqual(["a"]);
    expect(
      byPositionAfter([{ pos: "PG", value: 100 }], [], [pick]).touched.size,
    ).toBe(0);
  });
  it("never lets a position go negative", () => {
    const out = byPositionAfter(
      [{ pos: "PG", value: 100 }],
      [{ kind: "player", position: "PG", value: 9999 }],
      [],
    );
    expect(out.byPosition.find((r) => r.pos === "PG").value).toBe(0);
  });
});

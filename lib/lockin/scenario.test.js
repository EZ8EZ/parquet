import { describe, expect, it } from "vitest";
import { buildWeekDesk } from "./index.js";
import { FIXTURE_LEAGUE_ID, FIXTURE_NOW, fixtureFetchJson, fixtureLiveWeek } from "./fixture.js";
import { parseAssume, serialiseAssume } from "./assume.js";
import { withChoices } from "./assumeView.js";
import { matchupView } from "./matchupView.js";
import { clearPick, deltaText, lockAt, scenarioKey, scenarioUrl, slotIn, toggleLock, unknownScores, withFork, onlySaid, winText } from "./scenario.js";
import { scenarioOf } from "./scenarioDesk.js";
import { createMemo } from "../util/memo.js";

const tile = (over) => ({ side: "theirs", index: 1, key: "unknown", value: 31.5, assumed: null, contradiction: null, choices: { options: [{ state: "locked" }, { state: "open" }, { state: null }] }, ...over });
const desk = (assume = [], rosterId = 2) => buildWeekDesk({ rosterId, leagueId: FIXTURE_LEAGUE_ID, fetchJson: fixtureFetchJson, fetchLiveWeek: fixtureLiveWeek, now: FIXTURE_NOW, assume });

describe("scenario lists", () => {
  it("the same picks in any order are one scenario", () => {
    const a = parseAssume("t5L,m3L30.5").list;
    const b = parseAssume("m3L30.5,t5L").list;
    expect(scenarioKey(a)).toBe(scenarioKey(b));
    expect(scenarioUrl(1, a)).toBe("/api/lockin/scenario?roster=1&assume=m3L30.5,t5L");
    expect(scenarioKey([])).toBe("");
  });

  it("the fork locks every unknown score except the ones the viewer picked", () => {
    const u = [tile({ index: 1 }), tile({ index: 2 })];
    const pins = [{ side: "theirs", slot: 1, state: "open" }];
    expect(serialiseAssume(withFork(pins, u, "locked"))).toBe("t1O,t2L");
    expect(withFork(pins, u, "open")).toBe(pins);
    expect(slotIn(u[0], pins, u, "locked")).toEqual({ locked: false, score: null, pinned: true });
    expect(slotIn(u[1], pins, u, "locked").locked).toBe(true);
  });

  it("a second tap on a lock switch goes back to the app's own reading, not to a new pick", () => {
    const t = tile();
    const on = toggleLock([], t, [t], "open");
    expect(serialiseAssume(on)).toBe("t1L");
    expect(toggleLock(on, t, [t], "open")).toEqual([]);
    // a slot the app reads as locked: off is a pick, on again is not
    const l = tile({ key: "locked" });
    const off = toggleLock([], l, [], "open");
    expect(serialiseAssume(off)).toBe("t1O");
    expect(toggleLock(off, l, [], "open")).toEqual([]);
    // under the locked fork, off is a pick that survives it
    expect(serialiseAssume(withFork(toggleLock([], t, [t], "locked"), [t], "locked"))).toBe("t1O");
  });

  it("a dragged score replaces the slot's pick, and clearing hands the slot back", () => {
    const t = tile();
    const p = lockAt([{ side: "theirs", slot: 1, state: "open" }], t, 40.5);
    expect(serialiseAssume(p)).toBe("t1L40.5");
    expect(clearPick(p, t)).toEqual([]);
  });

  it("unknown scores are theirs, above 0 and not already read as locked", () => {
    expect(unknownScores([tile(), tile({ side: "mine" }), tile({ key: "locked" }), tile({ value: 0 }), tile({ choices: null })])).toHaveLength(1);
  });

  it("a move is whole points with a sign, and nothing under one", () => {
    expect(deltaText(0.98, 0.8)).toBe("+18");
    expect(deltaText(0.71, 0.8)).toBe("\u22129");
    expect(deltaText(0.801, 0.8)).toBeNull();
    expect(deltaText(null, 0.8)).toBeNull();
  });
});

describe("scenarioOf", () => {
  it("is the board's own figures, with the no-assumption board as its base", async () => {
    const plain = await desk();
    const s = scenarioOf(plain);
    expect(s).toMatchObject({ key: "", win: plain.winProb.now, base: { win: plain.winProb.now } });
    expect(s.calls.length).toBeGreaterThan(0);
    const list = parseAssume("m1L60").list;
    const d = await desk(list);
    const w = scenarioOf(d, list);
    expect(w.key).toBe("m1L60");
    expect(w.win).toBe(d.winProb.now);
    expect(w.win).not.toBe(s.win);
    expect(w.base.win).toBe(s.win);
  });

  it("there is no 'all playing on' fork because the model already reads unknown scores that way (D253)", async () => {
    const plain = await desk();
    const theirs = withChoices(matchupView(plain, {}).oppSlots, plain, "theirs");
    const u = unknownScores(theirs);
    expect(u.length).toBe(3);
    const open = await desk(u.map((t) => ({ side: "theirs", slot: t.index, state: "open" })));
    expect(open.winProb.now).toBe(plain.winProb.now);
  });

  it("null off season or without a win chance", () => {
    expect(scenarioOf({ status: "offseason" })).toBeNull();
    expect(scenarioOf({ status: "in_season", winProb: null })).toBeNull();
  });
});

describe("memo max", () => {
  it("drops the oldest settled slots past the cap and keeps the newest", async () => {
    const m = createMemo({ ttlMs: 1000, max: 2 });
    for (const k of ["a", "b", "c"]) await m.get(k, async () => k);
    expect(m.peek("a")).toBeNull();
    expect(await m.peek("c")).toBe("c");
  });
});

describe("real locks beside what-ifs (D260)", () => {
  const t = { side: "mine", index: 0, playerId: "1", key: "unknown", value: 27, assumed: "locked", choices: { options: [{ state: "locked" }] } };
  const R = { side: "mine", slot: 0, state: "locked", said: true };
  it("trying a really locked player unlocked is a pick of its own, never an erased mark", () => {
    expect(toggleLock([R], t, [], "open")).toEqual([{ side: "mine", slot: 0, state: "open" }]);
    expect(onlySaid([R, { side: "theirs", slot: 1, state: "locked" }])).toEqual([R]);
  });
  it("never prints certainty for a chance that is only close to it", () => {
    expect(["0.997", "0.003", "1", "0", "0.584"].map((x) => winText(Number(x)))).toEqual([">99", "<1", "100", "0", "58"]);
  });
});

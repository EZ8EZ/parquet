import { describe, expect, it } from "vitest";
import { buildWeekDesk } from "./index.js";
import { FIXTURE_LEAGUE_ID, FIXTURE_NOW, fixtureFetchJson } from "./fixture.js";
import { parseAssume } from "./assume.js";
import { MINE_UNKNOWN_NOTE, validAssume, assumeFromSearch, assumeHref, assumeOptions, assumedOf, contradictionText, keepAssume, whatIfBar, withAssume, parseTypedScore } from "./assumeView.js";

describe("what-if choices on a slot tile", () => {
  it("does not offer 'playing on' for your own unknown slot, and says why", () => {
    const o = assumeOptions({ side: "mine", key: "unknown", banked: 33 });
    expect(o.options.map((x) => x.state)).toEqual(["locked", null]);
    expect(o.options[0].label).toBe("I locked him at 33.0");
    expect(assumeOptions({ side: "theirs", key: "unknown", banked: 33 }).options[0].label).toBe("Treat as locked at 33.0");
    expect(o.options[1].current).toBe(true);
    expect(o.note).toBe(MINE_UNKNOWN_NOTE);
  });
  it("offers both ways on their unknown slot, playing on against a lock, nothing on a final or empty slot", () => {
    expect(assumeOptions({ side: "theirs", key: "unknown", banked: 29 }).options.map((x) => x.state)).toEqual(["locked", "open", null]);
    expect(assumeOptions({ side: "theirs", key: "locked", banked: 45 }).options.map((x) => x.state)).toEqual(["open", null]);
    expect(assumeOptions({ side: "mine", key: "final" })).toBeNull();
    expect(assumeOptions({ side: "theirs", key: "empty" })).toBeNull();
    expect(assumeOptions({ side: "mine", key: "yet" })).toBeNull();
  });
  it("marks the current assumption", () => {
    const o = assumeOptions({ side: "theirs", key: "unknown", assumed: "open", banked: 29 });
    expect(o.options.find((x) => x.current).state).toBe("open");
    expect(assumedOf("assumed_open_live")).toBe("open");
    expect(assumedOf("assumed_locked")).toBe("locked");
    expect(assumedOf("banked_equals_latest_game")).toBeNull();
  });
});

describe("the assume param", () => {
  it("replaces one slot, keeps other params, and resets cleanly", () => {
    let list = withAssume([], "mine", 3, "locked");
    list = withAssume(list, "theirs", 0, "open");
    expect(assumeHref("/lockin", "tab=calls&open=lk02", list)).toBe("/lockin?tab=calls&open=lk02&assume=m3L,t0O");
    list = withAssume(list, "mine", 3, null);
    expect(assumeHref("/", "assume=m3L,t0O", list)).toBe("/?assume=t0O");
    expect(assumeHref("/lockin", "tab=week&assume=t0O", [])).toBe("/lockin?tab=week");
    expect(assumeFromSearch("tab=x&assume=m1L,t2O")).toEqual([{ side: "mine", slot: 1, state: "locked" }, { side: "theirs", slot: 2, state: "open" }]);
  });
  it("keeps assumptions in links between Home and the lock board while set", () => {
    const list = [{ side: "mine", slot: 1, state: "locked" }];
    expect(keepAssume("/lockin?tab=options", list)).toBe("/lockin?tab=options&assume=m1L");
    expect(keepAssume("/lockin", list)).toBe("/lockin?assume=m1L");
    expect(keepAssume("/lockin", [])).toBe("/lockin");
  });
});

describe("the What-if bar", () => {
  it("is absent without assumptions and says the change with them, rough-labelled by the caller", async () => {
    const plain = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson: fixtureFetchJson, now: FIXTURE_NOW });
    expect(whatIfBar(plain)).toBeNull();
    const desk = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson: fixtureFetchJson, now: FIXTURE_NOW, assume: parseAssume("m1L,t0O").list });
    const bar = whatIfBar(desk);
    expect(bar.count).toBe(2);
    expect(bar.fromPct).toMatch(/^\d+%$/);
    expect(bar.toPct).toMatch(/^\d+%$/);
    expect(bar.contradictions[0].text).toBe("Their PG: The app had this slot as locked; you're treating it as playing on.");
    expect(contradictionText({ inferred: "reset", state: "locked" })).toBe("The app had this slot as reset to 0; you're treating it as locked.");
  });
});

describe("QA next: what a board can honour", () => {
  it("offers nothing on a slot whose occupant has no games left (either side)", () => {
    expect(assumeOptions({ side: "theirs", key: "locked", banked: 38, gamesLeft: 0 })).toBeNull();
    expect(assumeOptions({ side: "mine", key: "unknown", banked: 30, gamesLeft: 0 })).toBeNull();
    expect(assumeOptions({ side: "theirs", key: "locked", banked: 38, gamesLeft: 1 }).options.map((o) => o.state)).toEqual(["open", null]);
  });
  it("drops locked-at-zero, playing-on-with-no-games and missing slots", async () => {
    const plain = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson: fixtureFetchJson, now: FIXTURE_NOW });
    const quill = plain.opponent.slots.find((s) => s.name === "Pat Quill");
    expect(quill.gamesLeft).toBe(0);
    const zero = plain.slots.find((s) => s.playerId && !(s.banked > 0));
    const ok = plain.slots.find((s) => s.banked > 0);
    const list = [{ side: "theirs", slot: quill.index, state: "open" }, { side: "mine", slot: zero.index, state: "locked" }, { side: "mine", slot: 9, state: "locked" }, { side: "mine", slot: ok.index, state: "locked" }];
    expect(validAssume(list, plain)).toEqual([{ side: "mine", slot: ok.index, state: "locked" }]);
  });
});

describe("QA next 2: no lock on a partial score; D177: a lock holds through his next game", () => {
  it("sets aside locked on a slot tracking a game in progress, keeps it on a finished score while he plays", () => {
    const plain = {
      slots: [
        { index: 0, label: "PG", playerId: "a", banked: 7, lockState: null, lockStateReason: "first_game_in_progress" },
        { index: 1, label: "SG", playerId: "b", banked: 30, lockState: "unknown_until_next_tip", lockStateReason: "banked_equals_latest_game" },
        { index: 2, label: "SF", playerId: "c", banked: 20, lockState: "unknown_until_next_tip", lockStateReason: "banked_equals_latest_game" },
      ],
      cards: [{ playerId: "c", gamesLeft: 2, weekGames: [{ status: "in_game" }] }, { playerId: "b", gamesLeft: 1, weekGames: [{ status: "pre_game" }] }],
      opponent: { slots: [{ index: 0, label: "PG", playerId: "x", banked: 12, lockState: null, lockStateReason: "reset_at_tip_now_tracking_live_game", gamesLeft: 1 }] },
    };
    const list = [{ side: "mine", slot: 0, state: "locked" }, { side: "mine", slot: 1, state: "locked" }, { side: "mine", slot: 2, state: "locked" }, { side: "theirs", slot: 0, state: "locked" }, { side: "theirs", slot: 0, state: "open" }];
    expect(validAssume(list, plain)).toEqual([{ side: "mine", slot: 1, state: "locked" }, { side: "mine", slot: 2, state: "locked" }, { side: "theirs", slot: 0, state: "open" }]);
  });
});


describe("kept marks (D177)", () => {
  it("builds the next tap on every mark set, not only those honoured now", async () => {
    const { keptAssume } = await import("./assumeView.js");
    const set = [{ side: "mine", slot: 0, state: "locked" }, { side: "theirs", slot: 3, state: "locked" }];
    expect(keptAssume({ assumeKept: set, assumptions: { list: [set[1]] } })).toEqual(set);
    expect(keptAssume({ assumptions: { list: [set[1]] } })).toEqual([set[1]]);
    expect(keptAssume(null)).toEqual([]);
  });
});

describe("what the viewer says and what he tries (D260)", () => {
  it("a real lock is not counted as assumed", () => {
    const desk = (list) => ({ assumptions: { list }, winProb: { now: 0.6, baseline: { p: 0.5 } } });
    const R = { side: "mine", slot: 0, state: "locked", said: true };
    expect(whatIfBar(desk([R]))).toBeNull();
    expect(whatIfBar(desk([R, { side: "mine", slot: 1, state: "locked" }]))).toMatchObject({ count: 1 });
    expect(withAssume([], "mine", 0, "locked", null, true)).toEqual([R]);
    expect(withAssume([R], "mine", 0, "open", null, true)).toEqual([{ side: "mine", slot: 0, state: "open" }]);
  });
  it("reads a decimal comma and refuses the rest whole", () => {
    expect(parseTypedScore("30,5")).toBe(30.5);
    for (const t of ["151", "1e2", "abc", "-5", ".5", "3,0,5", ""]) expect(parseTypedScore(t)).toBeNull();
  });
});

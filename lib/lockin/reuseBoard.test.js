import { describe, expect, it } from "vitest";
import { buildWeekDesk } from "./index.js";
import { callSnapshot } from "./callLog.js";
import { reuseProblems } from "./reuseCheck.js";
import { FIXTURE_LEAGUE_ID, FIXTURE_NOW, fixtureFetchJson } from "./fixture.js";

/** The fixture board with some players' listings (null = healthy) or the raw payloads changed. */
const board = ({ injuries = {}, edit = null, ...opts } = {}) =>
  buildWeekDesk({
    rosterId: 1,
    leagueId: FIXTURE_LEAGUE_ID,
    now: FIXTURE_NOW,
    ...opts,
    fetchJson: async (url, o) => {
      const d = structuredClone(await fixtureFetchJson(url, {}));
      if (url.endsWith("/v1/players/nba")) for (const [id, status] of Object.entries(injuries)) d[id].injury_status = status;
      const e = edit ? edit(url, d) : d;
      return o?.schema ? o.schema.parse(e) : e;
    },
  });
const card = (d, id) => d.cards.find((c) => c.playerId === id);
const held = (d) => d.cards.filter((c) => c.decision.kind === "lock_or_hold");

/** Players with that many more fantasy points in every past game. */
const boost = (add) => (url, d) => {
  const id = /\/stats\/nba\/player\/(lk\d+)/.exec(url)?.[1];
  if (add[id]) for (const rows of Object.values(d)) for (const g of rows) if (g.stats?.sp) g.stats.reb = (g.stats.reb || 0) + add[id];
  return d;
};
/** The bench guard (lk08, plays tonight): a star, and one good enough to make lk06's 26.5 a close lock. */
const star = boost({ lk08: 20 });
const close = boost({ lk08: 6 });
// lk07's finished 21 is the weakest spot, so the guard would go there: mark it locked
const LK07_LOCKED = { side: "mine", slot: 6, state: "locked" };
const LK08_TIP = "2026-11-12T21:30:00-05:00";
const consistent = (d) => {
  expect(reuseProblems(d)).toEqual([]);
  for (const c of held(d)) {
    const { reuse: r, decision, lean } = c;
    expect(r, c.playerId).toBeTruthy();
    expect(["lock_now", "wait", "hold"]).toContain(decision.action);
    if (r.verdict === "lock") expect(lean.value).toBe("lock");
    if (r.verdict === "reuse") expect([lean.value, decision.action]).toEqual(["hold", "hold"]);
    expect(decision.deadline).toBe(r.deadline);
    expect(decision.deadlineBy).toEqual(r.by ? { pid: r.by.playerId, name: r.by.name } : null);
    expect(r.deadline).toBe(r.by ? r.by.at : r.ownDeadline);
    expect(r.gain).toBeCloseTo(r.value - r.x, 5);
    expect(r.takers.length).toBeLessThanOrEqual(3);
    if (r.by) expect(r.takers.map((t) => t.playerId)).toContain(r.by.playerId);
    if (lean.winProbIfLock != null) expect([r.winIfLock, r.winIfReuse]).toEqual([lean.winProbIfLock, lean.winProbIfHold]);
    const act = d.whatIf?.plan.actions.find((a) => a.playerId === c.playerId && (a.kind === "lock" || a.kind === "hold"));
    if (act) expect(act.kind).toBe(lean.value);
    // nobody is started over a score the plan locks
    if (r.verdict === "lock") expect(d.whatIf?.plan.actions.some((a) => ["start", "then_start"].includes(a.kind) && a.replacesPlayerId === c.playerId) ?? false).toBe(false);
  }
  for (const c of d.cards) if (c.decision.kind !== "lock_or_hold") expect(c.reuse).toBeNull();
  // one bench player is started for one score
  const by = held(d).filter((c) => c.reuse.verdict === "reuse").map((c) => c.reuse.by.playerId);
  expect(new Set(by).size).toBe(by.length);
};

describe("card.reuse on the board", () => {
  it("a bench player tonight sets the deadline of a score that should be locked", async () => {
    const d = await board({ edit: close, assume: [LK07_LOCKED] });
    consistent(d);
    expect(card(d, "lk06")).toMatchObject({ lean: { value: "lock" }, reuse: { verdict: "lock", confidence: "marginal", by: { playerId: "lk08" }, ownDeadline: "2026-11-13T19:30:00-05:00" }, decision: { deadline: LK08_TIP } });
    expect(callSnapshot(d).calls.find((c) => c.pid === "lk06").reuse).toMatchObject({ v: "lock", own: "2026-11-13T19:30:00-05:00" });
  });
  it("a clear lock waits for its player's own next game, whoever plays before", async () => {
    const d = await board({ edit: close, assume: [LK07_LOCKED] });
    expect(card(d, "lk02")).toMatchObject({ lean: { value: "lock" }, reuse: { verdict: "wait", confidence: "clear", by: null, takers: [] }, decision: { deadline: "2026-11-14T19:30:00-05:00", deadlineBy: null } });
  });
  it("once that start has gone a close lock is an ordinary one, never a later and weaker name", async () => {
    const d = await board({ edit: close, assume: [LK07_LOCKED], now: new Date(Date.parse(LK08_TIP) + 60000) });
    expect(card(d, "lk06")).toMatchObject({ lean: { value: "lock" }, reuse: { verdict: "wait", by: null }, decision: { deadline: "2026-11-13T19:30:00-05:00" } });
  });
  it("a bench player without a real shot at the score is not an option", async () => {
    const d = await board({ assume: [LK07_LOCKED] });
    consistent(d);
    expect(held(d).every((c) => c.reuse.verdict === "wait")).toBe(true);
    expect(card(d, "lk06").reuse.passed).toContainEqual(expect.objectContaining({ playerId: "lk08", reason: "low" }));
  });
  it("a postponed next game: the log still has a stable key of the player's own", async () => {
    const d = await board({
      assume: [LK07_LOCKED],
      edit: (u, x) => {
        if (/\/(schedule|scores)\/nba\//.test(u) && Array.isArray(x)) for (const g of x) if (g.game_id?.endsWith("2026-11-13")) g.status = "postponed";
        return star(u, x);
      },
    });
    const c = held(d).find((x) => x.reuse.by && x.reuse.ownDeadline == null);
    expect(c).toBeTruthy();
    expect(callSnapshot(d).calls.find((x) => x.pid === c.playerId).reuse.own).toBe("2026-11-13");
  });
  it.each(["2026-11-12T12:00:00-05:00", "2026-11-13T12:00:00-05:00", "2026-11-14T12:00:00-05:00"])("no board contradicts itself: bench strengths on %s", async (now) => {
    for (const add of [{}, { lk08: 6 }, { lk08: 10 }, { lk08: 20 }, { lk11: 20 }, { lk08: 10, lk11: 10 }, { lk09: 25, lk08: 10 }])
      for (const assume of [[], [LK07_LOCKED]]) expect(reuseProblems(await board({ edit: boost(add), assume, now: new Date(now) })), JSON.stringify(add)).toEqual([]);
  });
  it("ruled out, that player leaves the deadline at the holder's own next game", async () => {
    const d = await board({ injuries: { lk08: "Out" } });
    consistent(d);
    expect(card(d, "lk02")).toMatchObject({ reuse: { verdict: "wait", by: null }, decision: { deadline: "2026-11-14T19:30:00-05:00", deadlineBy: null } });
    expect(card(d, "lk02").reuse.passed).toContainEqual(expect.objectContaining({ playerId: "lk08", reason: "out" }));
  });
  it("a much better bench player: give the score up, and the plan, options and log say the same", async () => {
    const d = await board({ edit: star, assume: [LK07_LOCKED] });
    consistent(d);
    const c = held(d).find((x) => x.reuse.verdict === "reuse");
    expect(c.reuse).toMatchObject({ by: { playerId: "lk08", at: LK08_TIP }, deadline: LK08_TIP });
    expect(d.whatIf.plan.actions).toContainEqual(expect.objectContaining({ kind: "start", playerId: "lk08", replacesPlayerId: c.playerId, deadline: LK08_TIP }));
    expect(d.whatIf.options.find((o) => o.id === `reuse:${c.playerId}`)).toMatchObject({ kind: "reuse", starts: "lk08", winProb: c.reuse.winIfReuse });
    // their own card and the holder's say the same
    expect(card(d, "lk08").decision).toMatchObject({ planStart: { replacesPlayerId: c.playerId, deadline: LK08_TIP }, text: expect.stringMatching(/^Start Hal Pruitt at .+ before 9:30 PM ET in place of/) });
    expect(c.decision.text).toMatch(/or start Hal Pruitt in the spot, before Thu 9:30 PM ET$/);
    // promised to one spot, so tonight's list does not offer them for another
    expect(d.tonight.timeline.some((t) => t.playerId === "lk08" && (t.kind === "start" || t.kind === "swap_check"))).toBe(false);
    expect(callSnapshot(d).calls.find((x) => x.pid === c.playerId)).toMatchObject({ action: "hold", deadline: LK08_TIP, reuse: { v: "reuse", by: { id: "lk08" }, takers: ["lk08"] } });
  });
  it("a holder ruled out of a last game still follows the verdict", async () => {
    const d = await board({ edit: star, injuries: { lk06: "Out", lk02: "Out" }, assume: [LK07_LOCKED] });
    consistent(d);
    expect(held(d).some((c) => c.reuse.verdict === "reuse" && c.decision.action === "hold")).toBe(true);
  });
  it("locks marked by hand leave the board, and the rest is settled without them", async () => {
    const before = await board({ edit: star, assume: [LK07_LOCKED] });
    const c = held(before).find((x) => x.reuse.verdict === "reuse");
    const d = await board({ edit: star, assume: [LK07_LOCKED, { side: "mine", slot: c.slotIndex, state: "locked" }] });
    consistent(d);
    expect(card(d, c.playerId).reuse).toBeNull();
    expect(held(d).some((x) => [...x.reuse.takers, ...x.reuse.passed].some((t) => t.playerId === "lk08"))).toBe(true);
    // "with your marks" is compared with the same plan the unmarked board follows
    expect(d.winProb.baseline.p).toBe((await board({ edit: star })).winProb.now);
  });
  it("without an opponent the verdict stands and the win chances are blank", async () => {
    const d = await board({ assume: [LK07_LOCKED], edit: (u, x) => close(u, /matchups/.test(u) && Array.isArray(x) ? x.map((m) => ({ ...m, matchup_id: null })) : x) });
    consistent(d);
    expect(card(d, "lk06").reuse).toMatchObject({ verdict: "lock", winIfLock: null, winIfReuse: null, winReal: null });
  });
  it("a postponed game tonight sets no deadline", async () => {
    const d = await board({
      edit: (u, x) => {
        if (/\/(schedule|scores)\/nba\//.test(u) && Array.isArray(x)) for (const g of x) if (g.game_id === "fx-2026-DAL-2026-11-12") g.status = "postponed";
        return x;
      },
    });
    consistent(d);
    expect(held(d).some((c) => c.decision.deadline === LK08_TIP)).toBe(false);
  });
  it("my bench never changes the opponent's side", async () => {
    const [a, b] = await Promise.all([board(), board({ edit: star })]);
    expect(b.opponent).toEqual(a.opponent);
    expect(b.winProb.theirs).toEqual(a.winProb.theirs);
  });
});

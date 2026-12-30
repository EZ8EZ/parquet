import { describe, expect, it } from "vitest";
import { simulateTotals, pWin, walkPlayer, rngFrom, startChain } from "./winprob.js";
import { recalibrateBeat, BEAT_RECAL } from "./recalibrate.js";
import { intentOf, profileFor } from "./managers.js";
import { buildWeekDesk } from "./index.js";
import { FIXTURE_LEAGUE_ID, FIXTURE_NOW, fixtureFetchJson, fixtureStandings } from "./fixture.js";
import { OWN_LABEL, pointsDiff, dropReplaced, alignTonight, honestLean, applyStarts, availabilityPerGame, handoverOf, ruledOutNext, isoEastern, leadTrigger, liveTonight, swapInto, triggerForAction, winGapReal, WIN_DIFF_FLOOR, teamSimInput, TRIGGER_LIMITS, OPP_LOCK_SHARE } from "./matchup.js";
import { playerModel } from "./model.js";
import { projectFinal, usualMinutes, gameFractionLeft } from "./ingame.js";

const sample = Array.from({ length: 30 }, (_, i) => 30 + (i % 10) - 4.5); // mean 30, spread +-4.5
const player = (id, x = null, games = 2) => ({
  id,
  sample,
  q: 1,
  r: [NaN, 30, 31, 32, 33, 34, 35],
  H: (j, y) => (j === 0 ? y : Math.max(y, 30)),
  games: Array.from({ length: games }, () => ({ plays: true })),
  x,
});

describe("simulation", () => {
  it("is deterministic for a seed and differs across seeds", () => {
    const team = { fixed: 50, riders: [player("a", 28)], slots: [player("b"), player("c")] };
    const a = simulateTotals(team, { sims: 500, seed: 1 });
    expect(simulateTotals(team, { sims: 500, seed: 1 })).toEqual(a);
    expect(simulateTotals(team, { sims: 500, seed: 2 })).not.toEqual(a);
  });

  it("pairs branches: removing one player leaves every other player's draws unchanged", () => {
    const with3 = simulateTotals({ fixed: 0, riders: [], slots: [player("a"), player("b"), player("c")] }, { sims: 300, seed: 9 });
    const onlyA = simulateTotals({ fixed: 0, riders: [], slots: [player("a")] }, { sims: 300, seed: 9 });
    const withoutA = simulateTotals({ fixed: 0, riders: [], slots: [player("b"), player("c")] }, { sims: 300, seed: 9 });
    for (let i = 0; i < 300; i++) expect(with3[i]).toBeCloseTo(onlyA[i] + withoutA[i], 9);
  });

  it("a DNP resets an unlocked score to 0 and an unplayed week banks 0", () => {
    const p = { ...player("d", 25), games: [{ plays: false }], H: () => 99, r: [NaN, 99] };
    expect(walkPlayer(p, rngFrom(1))).toBe(0);
    expect(walkPlayer({ ...player("e"), games: [{ plays: false }] }, rngFrom(1))).toBe(0);
  });

  it("a big lead favours locking, a big deficit favours holding, all else equal", () => {
    const base = { fixed: 100, riders: [], slots: [] };
    const h = player("h", 30, 2);
    const lock = simulateTotals({ ...base, fixed: 130 }, { sims: 2000, seed: 3 });
    const hold = simulateTotals({ ...base, slots: [{ ...h, x: null }] }, { sims: 2000, seed: 3 });
    const lead = new Float64Array(2000).fill(128);
    const deficit = new Float64Array(2000).fill(133);
    expect(pWin(lock, lead)).toBeGreaterThan(pWin(hold, lead));
    expect(pWin(hold, deficit)).toBeGreaterThan(pWin(lock, deficit));
  });
});

describe("QA regressions", () => {
  // B1 (QA, roster 14 on the recorded snapshot: 84.6% -> 64.7% after ece1971): a start for
  // tonight's game must not erase the replaced player's later games.
  it("a start keeps the replaced player's later games for the slot", () => {
    const tonightOnly = { ...player("kip", null, 1), sample: sample.map((y) => y - 10) }; // weak tonight
    const replaced = player("okafor", null, 2); // two later games
    const chain = startChain(tonightOnly, replaced);
    const withStart = simulateTotals({ fixed: 0, riders: [], slots: [chain] }, { sims: 2000, seed: 4 });
    const replacedAlone = simulateTotals({ fixed: 0, riders: [], slots: [replaced] }, { sims: 2000, seed: 4 });
    const overwritten = simulateTotals({ fixed: 0, riders: [], slots: [tonightOnly] }, { sims: 2000, seed: 4 });
    const mean = (a) => a.reduce((t, x) => t + x, 0) / a.length;
    expect(mean(withStart)).toBeGreaterThanOrEqual(mean(replacedAlone) - 0.5);
    expect(mean(withStart)).toBeGreaterThan(mean(overwritten) + 5);
    expect(chain.pick.id).toBe("okafor");
  });
});

describe("QA regressions: listed-out players", () => {
  // M2 (QA, roster 6: clearing only Mobley's Out listing moved 26.6% -> 33.2%): a player listed
  // Out for his only game left is never put in an open slot ahead of a healthy player.
  const mk = (mean) => Array.from({ length: 30 }, (_, i) => ({ date: `2026-10-${String(1 + i).padStart(2, "0")}`, fp: mean + ((i % 5) - 2) * 3, sp: 1800, min: 30, complete: true }));
  const fact = (pid, mean, dates) => ({ pid, who: { positions: ["PF"] }, log: mk(mean), remaining: dates.map((date, i) => ({ date, gameId: `${pid}-${i}` })), live: null, noData: false });
  it("fills an open slot with the healthy player, not the star listed Out", () => {
    const P = new Map([
      ["star", fact("star", 40, ["2026-11-25"])],
      ["sub", fact("sub", 15, ["2026-11-25"])],
    ]);
    const models = new Map([...P].map(([id, p]) => [id, playerModel(p.log, p.remaining[0].date)]));
    const input = teamSimInput({ slots: [{ index: 0, label: "PF", playerId: null, banked: null, lockState: null, lockStateReason: "empty_slot" }], P, modelAt: (id) => models.get(id), statusOf: (id) => (id === "star" ? "Out" : null), mode: "policy" });
    expect(input.team.slots.map((x) => x?.id)).toEqual(["sub"]);
    const healthy = teamSimInput({ slots: [{ index: 0, label: "PF", playerId: null, banked: null, lockState: null, lockStateReason: "empty_slot" }], P, modelAt: (id) => models.get(id), statusOf: () => null, mode: "policy" });
    expect(healthy.team.slots.map((x) => x?.id)).toEqual(["star"]);
  });
  it("applies the opponent's lock share at every deadline, on held scores only, or not at all (D152)", () => {
    const P = new Map([["h", fact("h", 20, ["2026-11-25", "2026-11-27"])]]);
    const models = new Map([...P].map(([id, p]) => [id, playerModel(p.log, p.remaining[0].date)]));
    const slots = [{ index: 0, label: "PF", playerId: "h", banked: 22, lockState: "unknown_until_next_tip", lockStateReason: "unknown_until_next_tip" }];
    const run = (o) => teamSimInput({ slots, P, modelAt: (id) => models.get(id), statusOf: () => null, mode: "policy", ...o }).team;
    expect(run({ wLocked: 0.319 }).lockShare).toBe(0.319);
    expect(run({ wLocked: 0.319 }).riders[0].wLocked).toBe(0.319);
    expect(run({ wLocked: 0.319, everyDeadline: false }).lockShare).toBeNull();
    expect(run({ wLocked: 0.319, everyDeadline: false }).riders[0].wLocked).toBe(0.319);
    expect(run({ wLocked: null }).lockShare).toBeNull();
    expect(run({ wLocked: null }).riders[0].wLocked).toBeNull();
    expect(OPP_LOCK_SHARE.mode).toBe("none");
  });
});

describe("QA regressions: listed-out bench players", () => {
  // M3 (QA, roster 4: "Paolo Banchero's game ..." set a deadline while Banchero was Out):
  // a bench player listed Out neither sets a deadline nor is suggested tonight.
  it("Hal Pruitt listed Out stops setting deadlines and is not suggested", async () => {
    // six more fantasy points a game make them worth a spot, close enough to a lock to set its deadline
    const better = async (url, opts) => {
      const d = structuredClone(await fixtureFetchJson(url, {}));
      if (url.includes("/stats/nba/player/lk08")) for (const rows of Object.values(d)) for (const g of rows) if (g.stats?.sp) g.stats.reb = (g.stats.reb || 0) + 6;
      return opts?.schema ? opts.schema.parse(d) : d;
    };
    const assume = [{ side: "mine", slot: 6, state: "locked" }];
    const before = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, now: FIXTURE_NOW, assume, fetchJson: better });
    expect(before.cards.some((c) => /Hal Pruitt/.test(c.decision.deadlineReason || ""))).toBe(true);
    const outFetch = async (url, opts) => {
      const d = await better(url);
      if (url.endsWith("/v1/players/nba")) d.lk08.injury_status = "Out";
      return opts?.schema ? opts.schema.parse(d) : d;
    };
    const after = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, now: FIXTURE_NOW, assume, fetchJson: outFetch });
    expect(after.cards.some((c) => /Hal Pruitt/.test(c.decision.deadlineReason || ""))).toBe(false);
    expect(after.tonight.timeline.some((t) => t.playerId === "lk08" && (t.kind === "start" || t.kind === "swap_check"))).toBe(false);
  });
});

describe("QA regressions: triggers", () => {
  const Y = Array.from({ length: 30 }, (_, i) => 10 + (i * 40) / 29);
  const holdT = Float64Array.from({ length: 900 }, (_, i) => 100 + Y[i % 30]);
  const lockT = new Float64Array(900).fill(135);
  // M4(a) (QA: "Hold instead if ..." on cards that already said hold): wording follows the
  // displayed action, and a win-chance lean that disagrees with it gives no trigger
  it("a hold card never says 'Hold instead'; a disagreeing win-chance lean gives no trigger", () => {
    const trailing = new Float64Array(900).fill(140); // win-chance lean: hold
    expect(leadTrigger({ lockT, holdT, theirs: trailing, projectedLead: 10, displayedLock: false }).text).toMatch(/^Lock if /);
    expect(leadTrigger({ lockT, holdT, theirs: trailing, projectedLead: 10, displayedLock: true })).toBeNull();
  });
  // M4(c) (QA: thresholds of 104, 77, 68, 65 from tail noise)
  it("suppresses thresholds beyond the margin limit and flips lost in noise", () => {
    expect(TRIGGER_LIMITS.maxMargin).toBe(40);
    const trailing = new Float64Array(900).fill(140);
    expect(leadTrigger({ lockT, holdT, theirs: trailing, projectedLead: 60, displayedLock: false })).toBeNull();
    const r = rngFrom(11);
    const noisyLock = Float64Array.from({ length: 900 }, () => 130 + r() * 2);
    const noisyHold = Float64Array.from({ length: 900 }, () => 130 + r() * 2);
    expect(leadTrigger({ lockT: noisyLock, holdT: noisyHold, theirs: new Float64Array(900).fill(131), projectedLead: 1, displayedLock: true })).toBeNull();
  });
  // M4 follow-up (SGA card: "Wait until Wed 7:30 PM" beside "Hold instead if your opponent's
  // projected lead grows past 45"): with action wait, the trigger names the deadline call it flips
  it("on a wait card, describes what flips the call made at the deadline", () => {
    const t = leadTrigger({ lockT, holdT, theirs: new Float64Array(900).fill(120), projectedLead: 5, displayedLock: true });
    expect(t.text).toMatch(/^Hold instead if your opponent's projected lead grows past \d+$/);
    const wed730 = Date.parse("2026-11-26T00:30:00Z"); // Wed 7:30 PM ET
    const w = triggerForAction(t, "wait", wed730);
    expect(w.text).toBe(`At the deadline (Wed 7:30 PM ET) the call is lock; it becomes hold if ${t.condition}`);
    expect(w).toMatchObject({ appliesAt: "deadline", flipsTo: "hold", threshold: t.threshold });
    expect(triggerForAction(t, "hold", wed730)).toBe(t);
  });
  // M4(b): no GTD/DTD triggers until a listed-play rate is measured
  it("never words a trigger on a GTD or DTD listing", async () => {
    const d = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, now: FIXTURE_NOW, fetchJson: fixtureFetchJson });
    const texts = d.cards.flatMap((c) => (c.decision.waitTriggers || []).map((t) => t.text));
    expect(texts.some((t) => /GTD|DTD/.test(t))).toBe(false);
  });
});

describe("audit fixes on the fixture", () => {
  const build = () => buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, now: FIXTURE_NOW, fetchJson: fixtureFetchJson });

  it("a player listed Out for his next game is never told to wait; Cal Rivers locks now", async () => {
    const d = await build();
    const cal = d.cards.find((c) => c.playerId === "lk03");
    expect(cal.injury.status).toBe("Out");
    expect(cal.decision.action).toBe("lock_now");
    expect(cal.decision.deadlineReason).toMatch(/listed Out/);
    expect(cal.decision.waitTriggers).toEqual([]);
    for (const c of d.cards) if (/^(out|ir|suspension|suspended|inactive)$/i.test(c.injury?.status || "")) expect(c.decision.action).not.toBe("wait");
  });

  it("every move Tonight recommends is in the plan, and the plan scores it", async () => {
    const d = await build();
    const moves = d.tonight.timeline.filter((t) => t.kind === "start" || t.kind === "swap_check");
    expect(moves.length).toBeGreaterThan(0);
    for (const t of moves) {
      const a = d.whatIf.plan.actions.find((x) => x.playerId === t.playerId && x.kind === t.kind);
      expect(a).toBeTruthy();
    }
    for (const t of moves.filter((x) => x.kind === "start")) {
      const opt = d.whatIf.options.find((o) => o.id === `swap:${t.playerId}:${t.replacesPlayerId ?? null}`);
      expect(opt.delta).toBe(0);
    }
  });

  it("lock and hold numbers are computed per player: lock equals the plan when the plan locks him, holds differ", async () => {
    const d = await build();
    const cards = d.cards.filter((c) => c.lean.winProbIfLock != null);
    for (const c of cards) {
      const planLocks = d.whatIf.plan.actions.find((a) => a.playerId === c.playerId)?.kind === "lock";
      if (planLocks) expect(c.lean.winProbIfLock).toBe(d.whatIf.baseline);
    }
    const holds = cards.map((c) => c.lean.winProbIfHold);
    expect(new Set(holds).size).toBe(holds.length);
  });

  it("flags a lock-vs-hold difference as real only above 2 paired SE and the 5-point floor, on the card and its options alike", async () => {
    const d = await build();
    for (const c of d.cards.filter((x) => x.lean.winProbIfLock != null)) {
      const gap = Math.abs(c.lean.winProbIfLock - c.lean.winProbIfHold);
      expect(c.lean.winProbDiffSe).toBeGreaterThanOrEqual(0);
      expect(c.lean.winProbDiffReal).toBe(gap >= 2 * c.lean.winProbDiffSe && Math.abs(Math.round(c.lean.winProbIfLock * 100) - Math.round(c.lean.winProbIfHold * 100)) >= WIN_DIFF_FLOOR * 100);
      // the same pair read from the options says the same thing
      const locks = d.whatIf.plan.actions.some((a) => a.playerId === c.playerId && a.kind === "lock");
      if (locks) expect(d.whatIf.options.find((o) => o.id === `hold:${c.playerId}`).real).toBe(c.lean.winProbDiffReal);
    }
    expect([winGapReal(0.847, 0.813, 0.006), winGapReal(0.847, 0.813, 0.006, WIN_DIFF_FLOOR), winGapReal(0.5254, 0.4757, 0.006, WIN_DIFF_FLOOR), winGapReal(0.9, 0.8, 0.06, WIN_DIFF_FLOOR)]).toEqual([true, false, true, false]);
    const none = d.cards.find((x) => x.lean.winProbIfLock == null);
    expect(none.lean.winProbDiffReal).toBe(false);
  });

  it("returns one display zone and every ISO time carries its offset", async () => {
    const d = await build();
    expect(d.displayTz).toBe("America/New_York");
    const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-0[45]:00$/;
    const times = [
      ...d.tonight.timeline.map((t) => t.at).filter(Boolean),
      ...d.tonight.tips.map((t) => t.at),
      ...d.cards.map((c) => c.decision.deadline).filter(Boolean),
      ...d.whatIf.options.map((o) => o.deadline).filter(Boolean),
    ];
    expect(times.length).toBeGreaterThan(3);
    for (const t of times) expect(t).toMatch(iso);
  });
});

describe("opponent-lead trigger", () => {
  // my hold branch: 100 + Y, Y spread 10..50 (mean 30); locking banks 35 -> 135
  const Y = Array.from({ length: 30 }, (_, i) => 10 + (i * 40) / 29);
  const holdT = Float64Array.from({ length: 900 }, (_, i) => 100 + Y[i % 30]);
  const lockT = new Float64Array(900).fill(135);

  it("trailing: names the projected lead at which locking becomes the better call", () => {
    const theirs = new Float64Array(900).fill(140); // projected 140 vs my 130: opponent +10
    const t = leadTrigger({ lockT, holdT, theirs, projectedLead: 10, displayedLock: false });
    expect(t).toMatchObject({ kind: "opponent_lead", threshold: 5, basis: "projected final margin" });
    expect(t.text).toBe("Lock if your opponent's projected lead falls below 5");
  });

  it("leading: names where holding would become the better call, in the manager's terms", () => {
    const theirs = new Float64Array(900).fill(120); // projected 120 vs my 135: I lead by 15
    const t = leadTrigger({ lockT, holdT, theirs, projectedLead: -15, displayedLock: true });
    expect(t.threshold).toBe(0);
    expect(t.text).toBe("Hold instead if the projected totals draw level");
    const ahead = leadTrigger({ lockT, holdT, theirs, projectedLead: -25, displayedLock: true });
    expect(ahead.text).toBe("Hold instead if you are projected to lead by less than 10");
  });
});

describe("recalibration", () => {
  it("is monotone, keeps 0 at 0, and applies the fitted map", () => {
    expect(recalibrateBeat(0)).toBe(0);
    expect(recalibrateBeat(null)).toBeNull();
    expect(recalibrateBeat(0.6)).toBeGreaterThan(recalibrateBeat(0.4));
    const expected = 1 / (1 + Math.exp(-(BEAT_RECAL.a + BEAT_RECAL.b * Math.log(0.5 / 0.5))));
    expect(recalibrateBeat(0.5)).toBeCloseTo(expected, 9);
  });
});

describe("profiles and intent", () => {
  it("falls back to the fitted league profile for an unknown owner", () => {
    const p = profileFor("nobody");
    expect(p.source).toBe("league");
    expect(p.shrinkage).toBe(1);
    expect(p.unknownLockedShare).toBeGreaterThan(0);
  });

  it("reads intent from evidence and phrases it as play, not a label", () => {
    const a = intentOf({ wins: 9, losses: 1, rank: 1, weeksPlayed: 10 });
    expect(a.label).toBe("contending");
    const b = intentOf({ wins: 1, losses: 9, rank: 14, weeksPlayed: 10, emptyPerWeek: 1.5 });
    expect(b.label).toBe("rebuilding");
    expect(b.text).toMatch(/^playing like a rebuild, based on /);
    expect(b.evidence.length).toBeGreaterThan(1);
  });
});

describe("opponent and what-if on the fixture", () => {
  const build = () => buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, now: FIXTURE_NOW, fetchJson: fixtureFetchJson });

  it("reads the opponent's slots with the same lock inference", async () => {
    const d = await build();
    const st = d.opponent.slots.map((s) => [s.lockState, s.lockStateReason]);
    expect(st).toEqual([
      ["locked", "banked_matches_earlier_game"],
      ["locked", "banked_matches_earlier_game"],
      ["unknown_until_next_tip", "banked_equals_latest_game"],
      ["reset", "latest_game_dnp"],
      [null, "no_game_yet"],
      [null, "final_game_score_stands"],
      [null, "empty_slot"],
    ]);
    expect(d.opponent).toMatchObject({ rosterId: 2, teamName: "Synthetic Sixers", bankedTotal: 131.5 });
    expect(d.opponent.projectedTotal.p10).toBeLessThan(d.opponent.projectedTotal.p90);
  });

  it("whatIf's lock and hold options are the card's win probabilities; baseline is the plan", async () => {
    const d = await build();
    expect(d.whatIf.baseline).toBe(d.whatIf.plan.winProb);
    expect(d.whatIf.baseline).toBe(d.winProb.now);
    for (const c of d.cards.filter((x) => x.lean.winProbIfLock != null)) {
      expect(d.whatIf.options.find((o) => o.id === `lock:${c.playerId}`).winProb).toBe(c.lean.winProbIfLock);
      // with a bench player worth starting, giving the score up means starting them
      const giveUp = d.whatIf.options.find((o) => o.id === `reuse:${c.playerId}`) ?? d.whatIf.options.find((o) => o.id === `hold:${c.playerId}`);
      expect(giveUp.winProb).toBe(c.lean.winProbIfHold);
    }
    const sorted = d.whatIf.options.map((o) => o.delta);
    expect([...sorted].sort((a, b) => b - a)).toEqual(sorted);
  });

  it("deadlines are ISO times with the Eastern offset", async () => {
    const d = await build();
    const c = d.cards.find((x) => x.playerId === "lk02");
    expect(c.decision.deadline).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-0[45]:00$/);
    expect(["lock_now", "wait", "hold"]).toContain(c.decision.action);
    expect(isoEastern(Date.parse("2026-11-13T00:30:00Z"))).toBe("2026-11-12T19:30:00-05:00");
  });
});

describe("QA regressions: games in progress", () => {
  // M7 (QA, roster 6: Suggs at 0 points 5 minutes in moved the win chance 26.6% -> 17.6%, his 0
  // counted as final). A game in progress counts at the in-game projection, not the score so far.
  const log = Array.from({ length: 30 }, (_, i) => ({ date: `2026-10-${String(1 + i).padStart(2, "0")}`, fp: 30 + ((i % 5) - 2) * 4, sp: 1800, min: 30, complete: true }));
  const live = { gameId: "g1", date: "2026-11-24", status: "in_game", row: { fp: 0, sp: 300 } };
  const P = new Map([["sg", { pid: "sg", who: { positions: ["SG"] }, log, remaining: [], live, noData: false }]]);
  const slot = { index: 0, label: "SG", playerId: "sg", banked: 0, lockState: "in_progress", lockStateReason: "game_in_progress" };
  const m = playerModel(log, live.date);
  const liveAt = (p) => {
    const pr = projectFinal({ fpSoFar: p.live.row.fp, secondsSoFar: p.live.row.sp, gameFractionLeft: gameFractionLeft({ status: "in_game", periods: 1 }), pregameMean: m.dist.mean, pregameSd: m.dist.sd, usualMinutes: usualMinutes(log, live.date).minutes });
    return { mean: pr.mean, sd: pr.sd };
  };
  it("draws tonight's final from the projection, so 0 points 5 minutes in is not a final 0", () => {
    const input = teamSimInput({ slots: [slot], P, modelAt: () => null, statusOf: () => null, liveAt });
    expect(input.team.fixed).toBe(0);
    // B-live2: the live slot is a chain (tonight from the projection, then the slot's continuation)
    expect(input.team.slots.map((x) => x.id)).toEqual(["sg"]);
    expect(input.team.slots[0]).toMatchObject({ kind: "start", live: true });
    const t = simulateTotals(input.team, { sims: 4000, seed: 7 });
    const mean = t.reduce((a, b) => a + b, 0) / t.length;
    // 30 a game over 30 minutes, 7/8 of regulation left: about 26 expected
    expect(mean).toBeGreaterThan(24);
    expect(mean).toBeLessThan(28.5);
    const theirs = new Float64Array(4000).fill(20);
    expect(pWin(t, theirs)).toBeGreaterThan(0.6);
    // without a projection it falls back to the current score and reports how many did
    const bare = teamSimInput({ slots: [slot], P, modelAt: () => null, statusOf: () => null });
    expect(bare.liveAtCurrent).toBe(1);
    expect(pWin(simulateTotals(bare.team, { sims: 4000, seed: 7 }), theirs)).toBe(0);
  });
});

describe("QA regressions: availability basis", () => {
  // MINOR 4: a GTD/DTD listing with no measured play rate changes nothing, so the basis must not
  // claim "+ listing"; an Out listing sets the next game to 0 and says so.
  const log = Array.from({ length: 30 }, (_, i) => ({ date: `2026-10-${String(1 + i).padStart(2, "0")}`, fp: 30, sp: 1800, min: 30, complete: true }));
  const p = { pid: "a", log, remaining: [{ date: "2026-11-25" }, { date: "2026-11-27" }] };
  const mdl = playerModel(log, "2026-11-25");
  it("names the listing only when it changed a value", () => {
    const plain = availabilityPerGame(p, mdl, null);
    const gtd = availabilityPerGame(p, mdl, "GTD");
    expect(gtd.perGame).toEqual(plain.perGame);
    expect(gtd.basis).not.toMatch(/listing/);
    const out = availabilityPerGame(p, mdl, "Out");
    expect(out.perGame[0].pPlay).toBe(0);
    expect(out.basis).toMatch(/\+ listing Out$/);
  });
});

describe("QA round 3: a game on before his log has tonight's row", () => {
  // B-live (QA, 2026-11-25 00:22Z, roster 7 read "0% to win, projected 99"): the schedule says
  // in_game before the log has the row, and the slot was fixed at its current score with his later
  // games dropped. Replay with tonight's rows removed: r7 49.5% -> 0.1%, r12 93.1% -> 67%, r6 48.6% -> 19.1%.
  const log = Array.from({ length: 30 }, (_, i) => ({ date: `2026-10-${String(1 + i).padStart(2, "0")}`, fp: 30 + ((i % 5) - 2) * 4, sp: 1800, min: 30, complete: true }));
  const m = playerModel(log, "2026-11-24");
  const mLater = playerModel(log, "2026-11-26");
  const fact = (row) => ({ pid: "pg", who: { positions: ["PG"] }, log, remaining: [{ date: "2026-11-26", gameId: "g2" }], live: { gameId: "g1", date: "2026-11-24", status: "in_game", row }, noData: false });
  const slot = { index: 0, label: "PG", playerId: "pg", banked: 0, lockState: null, lockStateReason: "first_game_in_progress" };
  const liveAt = (p) => liveTonight(p, m, { status: "in_game", periods: null });
  it("liveTonight: projection with a row, the pre-game forecast without one, null without a model", () => {
    expect(liveTonight(fact(null), m, null)).toEqual({ mean: m.dist.mean, sd: m.dist.sd, basis: "pregame" });
    expect(liveTonight(fact({ fp: 12, sp: 600 }), m, null).basis).toBe("projection");
    expect(liveTonight(fact(null), null, null)).toBeNull();
    // review 6: no row yet, but the slot already shows points above his forecast
    expect(liveTonight(fact(null), m, null, 45)).toMatchObject({ mean: 45, basis: "pregame" });
    expect(liveTonight(fact(null), m, null, 7).mean).toBe(m.dist.mean);
    // no usual minutes (no played games): pre-game, raised to the points showing
    const thin = { ...fact({ fp: 45, sp: 1500 }), log: [] };
    expect(liveTonight(thin, m, null)).toMatchObject({ mean: 45, basis: "pregame" });
  });
  const run = (row) => {
    const P = new Map([["pg", fact(row)]]);
    const input = teamSimInput({ slots: [slot], P, modelAt: () => mLater, statusOf: () => null, liveAt });
    const t = simulateTotals(input.team, { sims: 6000, seed: 3 });
    return { input, mean: t.reduce((a, b) => a + b, 0) / t.length, t };
  };
  it("counts tonight at his pre-game forecast and keeps his later game and the lock rule", () => {
    const noRow = run(null);
    expect(noRow.input.team.fixed).toBe(0);
    expect(noRow.input.livePregame).toBe(1);
    expect(noRow.input.liveAtCurrent).toBe(0);
    expect(noRow.input.team.slots[0].pick.games).toHaveLength(1);
    // one game at ~30 then the rule over one more: above a single game's mean, never ~0
    expect(noRow.mean).toBeGreaterThan(30);
  });
  it("matches the projected-live path at the tip (row with 0 seconds) within simulation noise", () => {
    const noRow = run(null);
    const atTip = run({ fp: 0, sp: 0 });
    expect(atTip.input.livePregame).toBe(0);
    expect(Math.abs(noRow.mean - atTip.mean)).toBeLessThan(0.5);
    const theirs = new Float64Array(6000).fill(32);
    expect(Math.abs(pWin(noRow.t, theirs) - pWin(atTip.t, theirs))).toBeLessThan(0.02);
  });
});

describe("QA round 3: the plan plays tonight's lineup as Tonight shows it", () => {
  // M-plan (QA, roster 6: removing Suggs, who plays tonight in his slot, left the plan's 53.5%
  // unchanged; the plan's week-long assignment ignored tonight's lineup)
  const mk = (mean) => Array.from({ length: 30 }, (_, i) => ({ date: `2026-10-${String(1 + i).padStart(2, "0")}`, fp: mean + ((i % 5) - 2) * 3, sp: 1800, min: 30, complete: true }));
  const fact = (pid, mean, dates) => ({ pid, who: { positions: ["PF"] }, log: mk(mean), remaining: dates.map((date, i) => ({ date, gameId: `${pid}-${i}` })), live: null, noData: false });
  const P = new Map([
    ["tonightGuy", fact("tonightGuy", 40, ["2026-11-24"])],
    ["laterGuy", fact("laterGuy", 20, ["2026-11-26"])],
  ]);
  const models = new Map([...P].map(([id, p]) => [id, playerModel(p.log, p.remaining[0].date)]));
  const slot = { index: 0, label: "PF", playerId: "tonightGuy", banked: 0, lockState: null, lockStateReason: "no_game_yet" };
  const input = (lineup) => teamSimInput({ slots: [slot], P, modelAt: (id) => models.get(id), statusOf: () => null, mode: "policy", tonight: { date: "2026-11-24", lineup } });
  const mean = (team) => {
    const t = simulateTotals(team, { sims: 4000, seed: 5 });
    return t.reduce((a, b) => a + b, 0) / t.length;
  };
  it("tonight's player plays tonight's game in his slot; the policy takes the games after tonight", () => {
    const withHim = input(new Map([[0, "tonightGuy"]]));
    expect(withHim.team.slots[0]).toMatchObject({ kind: "start", id: "tonightGuy", tonightLineup: true });
    expect(withHim.team.slots[0].first.games).toHaveLength(1);
    expect(withHim.team.slots[0].pick.id).toBe("laterGuy");
    expect(withHim.team.slots[0].pick.games.every((g) => g.date > "2026-11-24")).toBe(true);
    // banks his ~40 tonight rather than waiting for a ~20 later
    expect(mean(withHim.team)).toBeGreaterThan(35);
    // nobody in the slot tonight: only the later game counts, so removing him moves the total
    const without = input(new Map());
    expect(without.team.slots[0].id).toBe("laterGuy");
    expect(mean(without.team)).toBeLessThan(25);
  });
});

describe("review MUST 1: no player counted in two slots", () => {
  // Reviewer (cross.mjs): two UTIL slots, A mean 40 / B mean 15, both playing tonight; A could
  // bank tonight in one slot and also be the other slot's continuation: 68.9 vs 87.4 by slot order.
  const T = "2026-11-24";
  const mk = (mean, sp) => Array.from({ length: 30 }, (_, i) => ({ date: `2026-10-${String(1 + i).padStart(2, "0")}`, fp: mean + ((i % 5) - 2) * sp, sp: 1800, min: 30, complete: true }));
  const fact = (pid, mean, sp) => ({ pid, who: { positions: ["PF"] }, log: mk(mean, sp), remaining: [T, "2026-11-26", "2026-11-28"].map((date, i) => ({ date, gameId: `${pid}-${i}` })), live: null, noData: false });
  const P = new Map([["A", fact("A", 40, 8)], ["B", fact("B", 15, 3)]]);
  const models = new Map([...P].map(([id, p]) => [id, playerModel(p.log, T)]));
  const run = (order) => {
    const slots = order.map((pid, i) => ({ index: i, label: "UTIL", playerId: pid, banked: 0, lockState: null, lockStateReason: "no_game_yet" }));
    const inp = teamSimInput({ slots, P, modelAt: (id) => models.get(id), statusOf: () => null, mode: "policy", tonight: { date: T, lineup: new Map(order.map((pid, i) => [i, pid])) } });
    const t = simulateTotals(inp.team, { sims: 8000, seed: 7 });
    return { inp, mean: t.reduce((a, b) => a + b, 0) / t.length };
  };
  it("pins each tonight player's later games to his own slot, so slot order does not change the total", () => {
    const ab = run(["A", "B"]);
    const ba = run(["B", "A"]);
    for (const { inp } of [ab, ba]) for (const s of inp.team.slots) expect(s.pick?.id ?? s.id).toBe(s.id);
    expect(Math.abs(ab.mean - ba.mean)).toBeLessThan(0.3);
  });
  it("a swap does not offer the incoming player's later games when another slot already has them", () => {
    const inc = { id: "I", sample: [10, 20, 30], q: 1, r: [NaN, 20, 20], H: (j, y) => y, games: [{ plays: true, date: T }, { plays: true, date: "2026-11-26" }], x: null };
    expect(startChain(inc, null).pick?.streamId).toBe("I|after");
    expect(startChain(inc, null, { allowAfter: false }).pick).toBeNull();
  });
});

describe("review 2: swapping in for a player whose game is on", () => {
  // Reviewer (swaplive.mjs, livesnap r5 Carrington for Bane +8.2 pts): the outgoing player was in
  // team.live, the incoming chain was pushed as an extra slot and the live player still counted.
  const sim = (id, games) => ({ id, sample: [20], q: 1, r: [NaN, 99, 99], H: (j, y) => y, games, x: null });
  it("removes the live player's tonight and keeps only his later games for the slot", () => {
    const live = [{ ...sim("bane", [{ plays: true, date: "2026-11-26" }]), xLive: { mean: 25, sd: 5 } }];
    const slots = [sim("other", [{ plays: true, date: "2026-11-26" }])];
    swapInto({ slots, live, outId: "bane", incoming: sim("carr", [{ plays: true, date: "2026-11-24" }]) });
    expect(live).toEqual([]);
    expect(slots).toHaveLength(2);
    expect(slots[1]).toMatchObject({ kind: "start", id: "carr" });
    expect(slots[1].pick).toMatchObject({ id: "bane", streamId: "bane|after" });
    expect(slots[1].pick.xLive).toBeUndefined();
    // totals: one slot of 20 (other) + tonight 20 (carr) banked or bane's later 20; never three players
    const t = simulateTotals({ fixed: 0, riders: [], slots, live }, { sims: 200, seed: 1 });
    expect(Math.max(...t)).toBeLessThanOrEqual(40);
  });
});

describe("review 7: an earlier-tip start into a holder's slot is not dropped", () => {
  // Reviewer (code read): with continuations drawn from the whole pool, E could be another slot's
  // after-tonight continuation; the start into the holder's slot was then skipped, E's tonight game
  // vanished and, with the holder out, the slot played nobody tonight.
  const sim = (id, dates, extra = {}) => ({ id, sample: [20], q: 1, r: [NaN, 99, 99], H: (j, y) => y, games: dates.map((date) => ({ plays: true, date })), x: null, ...extra });
  const start = { item: { kind: "start", playerId: "E", replacesPlayerId: "H", slotIndex: 0 }, incoming: sim("E", ["2026-11-24", "2026-11-26"]), openPos: -1 };
  it("applies the start and keeps E's later games where they are", () => {
    const slots = [sim("E", ["2026-11-26"], { streamId: "E|after" })];
    applyStarts(slots, [start], { tonightMode: true });
    expect(slots).toHaveLength(2);
    expect(slots[1]).toMatchObject({ kind: "start", id: "E" });
    expect(slots[1].first.games).toHaveLength(1);
    // E's later game stays with the other slot, not offered twice
    expect(slots[1].pick).toBeNull();
  });
  it("still skips a start whose player already plays tonight in another slot", () => {
    const slots = [{ kind: "start", id: "E", first: sim("E", ["2026-11-24"]), pick: null, C: 0 }];
    applyStarts(slots, [start], { tonightMode: true });
    expect(slots).toHaveLength(1);
  });
});

describe("review2 SHOULD 2: a holder replaced by an earlier-tip start keeps his games", () => {
  // Reviewer (code read): the replaced holder was "out" for the week, so his later games and the
  // switch back before his own tip tonight were lost (same shape as B1).
  const sim = (id, dates, mean, extra = {}) => ({ id, sample: [mean - 2, mean, mean + 2], q: 1, r: [NaN, 99, 99, 99], H: (j, y) => y, games: dates.map((date) => ({ plays: true, date })), x: null, ...extra });
  const holder = sim("H", ["2026-11-24", "2026-11-26"], 30);
  const start = { item: { kind: "start", playerId: "E", replacesPlayerId: "H", slotIndex: 0 }, incoming: sim("E", ["2026-11-24"], 10), openPos: -1, holderCont: { ...holder, x: null } };
  const mean = (slots) => {
    const t = simulateTotals({ fixed: 0, riders: [], slots }, { sims: 2000, seed: 2 });
    return t.reduce((a, b) => a + b, 0) / t.length;
  };
  it("the start covers tonight only; the holder's games are the slot's continuation", () => {
    const slots = [];
    applyStarts(slots, [start], { tonightMode: true });
    expect(slots[0]).toMatchObject({ kind: "start", id: "E" });
    expect(slots[0].pick.id).toBe("H");
    expect(slots[0].pick.games).toHaveLength(2);
    // E's ~10 tonight is below what H's games are worth, so the slot goes back to H: ~30, not ~10
    expect(mean(slots)).toBeGreaterThan(25);
    // without the holder's continuation (before the fix) the slot was worth only E's game
    const before = [];
    applyStarts(before, [{ ...start, holderCont: undefined }], { tonightMode: true });
    expect(mean(before)).toBeLessThan(12);
  });
});

describe("review2 NICE b: the banked raise only on a first game in progress", () => {
  const log = Array.from({ length: 30 }, (_, i) => ({ date: `2026-10-${String(1 + i).padStart(2, "0")}`, fp: 30, sp: 1800, min: 30, complete: true }));
  const P = new Map([["x", { pid: "x", who: { positions: ["PG"] }, log, remaining: [], live: { gameId: "g", date: "2026-11-24", status: "in_game", row: null }, noData: false }]]);
  const seen = [];
  const liveAt = (p, banked) => {
    seen.push(banked);
    return { mean: 30, sd: 5, basis: "pregame" };
  };
  it("passes the banked score for first_game_in_progress, not for mid_game_unexplained", () => {
    for (const reason of ["first_game_in_progress", "mid_game_unexplained"]) {
      teamSimInput({ slots: [{ index: 0, label: "PG", playerId: "x", banked: 41, lockState: null, lockStateReason: reason }], P, modelAt: () => null, statusOf: () => null, liveAt });
    }
    expect(seen).toEqual([41, null]);
  });
});

describe("QA round 4: the tip does not change the plan's continuation", () => {
  // B-live2 (QA, BOS@WAS 01:18: r12 95.5% -> 76.9% at the tip; replaying the same snapshot with the
  // game set back to pre_game gave 95.5%). r12 started low forecasts tonight (9.8, 6.8, 20.4): before
  // the tip the slot moved on to a better bench player after tonight, after it the slot kept the live
  // player's own games. Here: a 10-a-game starter tonight, a 35-a-game bench player later.
  const T = "2026-11-24";
  const mk = (mean, sp) => Array.from({ length: 30 }, (_, i) => ({ date: `2026-10-${String(1 + i).padStart(2, "0")}`, fp: mean + ((i % 5) - 2) * sp, sp: 1800, min: 30, complete: true }));
  const fact = (pid, mean, dates, live = null) => ({ pid, who: { positions: ["PF"] }, log: mk(mean, 2), remaining: dates.map((date, i) => ({ date, gameId: `${pid}-${i}` })), live, noData: false });
  const models = new Map([["low", playerModel(mk(10, 2), T)], ["bench", playerModel(mk(35, 2), "2026-11-26")]]);
  const modelAt = (id) => models.get(id);
  const mean = (team) => {
    const t = simulateTotals(team, { sims: 6000, seed: 9 });
    return t.reduce((a, b) => a + b, 0) / t.length;
  };
  it("a live slot moves on to the same after-tonight fill as before the tip; totals match within noise", () => {
    const slot = { index: 0, label: "PF", playerId: "low", banked: 0, lockState: null, lockStateReason: "no_game_yet" };
    const pre = teamSimInput({
      slots: [slot],
      P: new Map([["low", fact("low", 10, [T, "2026-11-26"])], ["bench", fact("bench", 35, ["2026-11-26", "2026-11-28"])]]),
      modelAt, statusOf: () => null, mode: "policy", tonight: { date: T, lineup: new Map([[0, "low"]]) },
    });
    const liveGame = { gameId: "low-0", date: T, status: "in_game", row: { fp: 0, sp: 0 } };
    const post = teamSimInput({
      slots: [{ ...slot, lockStateReason: "first_game_in_progress" }],
      P: new Map([["low", fact("low", 10, ["2026-11-26"], liveGame)], ["bench", fact("bench", 35, ["2026-11-26", "2026-11-28"])]]),
      modelAt, statusOf: () => null, mode: "policy",
      liveAt: (p) => liveTonight(p, models.get("low"), { status: "in_game", periods: null }),
    });
    expect(pre.team.slots[0].pick.id).toBe("bench");
    expect(post.team.slots[0]).toMatchObject({ kind: "start", id: "low", live: true });
    expect(post.team.slots[0].pick.id).toBe("bench");
    expect(Math.abs(mean(post.team) - mean(pre.team))).toBeLessThan(1.5);
    // before the fix the live slot kept only his own later game: about 10, not about 35+
    expect(mean(post.team)).toBeGreaterThan(30);
  });
  it("an opponent's live slot (no tonight lineup) takes the team's shift once, as before the tip", () => {
    const team = { fixed: 0, riders: [], shift: -2, slots: [{ kind: "start", id: "x", first: { id: "x", games: [], xLive: { mean: 20, sd: 0 } }, pick: null, C: 0, live: true }] };
    expect(simulateTotals(team, { sims: 10, seed: 1 })[0]).toBe(18);
  });
});

describe("review3 MUST: the final buzzer does not change the slot's continuation", () => {
  // Reviewer (final.mjs): holder L, bench B 40 a game x2. Live near the end: 44.2; once final the
  // slot walked only L's own later game: 30.0 (x=30), 26.0 (x=20).
  const T = "2026-11-24";
  const mk = (mean) => Array.from({ length: 30 }, (_, i) => ({ date: `2026-10-${String(1 + i).padStart(2, "0")}`, fp: mean + ((i % 5) - 2) * 5, sp: 1800, min: 30, complete: true }));
  const base = (pid, mean, dates) => ({ pid, who: { positions: ["PF"] }, log: mk(mean), remaining: dates.map((date, i) => ({ date, gameId: `${pid}-${i}` })), live: null, noData: false });
  const B = base("B", 40, ["2026-11-26", "2026-11-28"]);
  const L = base("L", 25, ["2026-11-27"]);
  const models = new Map([["L", playerModel(L.log, "2026-11-27")], ["B", playerModel(B.log, "2026-11-26")]]);
  const modelAt = (id) => models.get(id);
  const mean = (team) => {
    const t = simulateTotals(team, { sims: 8000, seed: 1 });
    return t.reduce((a, b) => a + b, 0) / t.length;
  };
  for (const x of [20, 30, 45]) {
    it(`live at ${x} with ~0 spread and final at ${x} give the same total`, () => {
      const liveL = { ...L, live: { gameId: "Lg", date: T, status: "in_game", row: { fp: x, sp: 2700 } } };
      const live = teamSimInput({ slots: [{ index: 0, label: "UTIL", playerId: "L", banked: x, lockState: null, lockStateReason: "first_game_in_progress" }], P: new Map([["L", liveL], ["B", B]]), modelAt, statusOf: () => null, liveAt: () => ({ mean: x, sd: 0.01, basis: "projection" }) });
      const fin = teamSimInput({ slots: [{ index: 0, label: "UTIL", playerId: "L", banked: x, lockState: "unknown_until_next_tip", lockStateReason: "banked_equals_latest_game" }], P: new Map([["L", L], ["B", B]]), modelAt, statusOf: () => null });
      expect(fin.team.riders[0]).toMatchObject({ kind: "hold", id: "L", x });
      expect(fin.team.riders[0].cont.id).toBe("B");
      expect(Math.abs(mean(live.team) - mean(fin.team))).toBeLessThan(0.5);
    });
  }
  it("a final score that stands yields to a better bench continuation", () => {
    const done = base("D", 25, []);
    const r = teamSimInput({ slots: [{ index: 0, label: "UTIL", playerId: "D", banked: 20, lockState: null, lockStateReason: "final_game_score_stands" }], P: new Map([["D", done], ["B", B]]), modelAt, statusOf: () => null });
    expect(r.team.fixed).toBe(0);
    expect(r.team.slots[0]).toMatchObject({ kind: "hold", id: "D", x: 20 });
    expect(mean(r.team)).toBeGreaterThan(40);
    // "do nothing" leaves his score as it stands
    const n = teamSimInput({ slots: [{ index: 0, label: "UTIL", playerId: "D", banked: 20, lockState: null, lockStateReason: "final_game_score_stands" }], P: new Map([["D", done], ["B", B]]), modelAt, statusOf: () => null, mode: "nothing" });
    expect(n.team.fixed).toBe(20);
  });
  it("ruledOutNext drops only that player's next game from a continuation", () => {
    const sim = (id) => ({ id, games: [{ plays: null, p: 1, date: "a" }, { plays: null, p: 1, date: "b" }] });
    expect(ruledOutNext(sim("L"), "L").games.map((g) => g.plays)).toEqual([false, null]);
    expect(ruledOutNext(sim("B"), "L").games.map((g) => g.plays)).toEqual([null, null]);
    expect(ruledOutNext({ kind: "start", first: sim("L"), pick: sim("B") }, "L").first.games[0].plays).toBe(false);
    expect(ruledOutNext(null, "L")).toBeNull();
  });
});

describe("review3 SHOULD 3: the assumptions describe the chain", () => {
  it("says an unlocked score yields to the policy's best available player, not his own later games", async () => {
    const d = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, now: FIXTURE_NOW, fetchJson: fixtureFetchJson });
    const text = d.winProb.assumptions.join(" ");
    expect(text).toMatch(/otherwise the slot continues with the policy's best available player/);
    expect(text).not.toMatch(/his later games still count|walks his own later games/);
  });
});

describe("review4 MUST: every move the plan's number assumes is named", () => {
  // Reviewer (ab.json r3): "All of the model's calls: 26%" listed four holds only, while the number
  // assumed Kel'el Ware, Podziemski and Murray-Boyles taking slots; the bench cards said "Move into a
  // slot or leave on the bench" and Graves's card set 13.5 expected if held beside a 26% that used 19.0.
  const sim = (id, dates) => ({ id, sample: [10, 20, 30], q: 1, r: [NaN, 99, 99], H: (j, y) => y, games: dates.map((date) => ({ plays: null, p: 1, date })), x: null });
  it("handoverOf: who takes the slot, from when, and on what condition", () => {
    expect(handoverOf(sim("A", ["d1"]), "A")).toBeNull();
    expect(handoverOf(sim("B", ["d2", "d3"]), "A")).toEqual({ playerId: "B", from: "d2", conditional: false, C: null });
    const chain = { kind: "start", id: "A", first: sim("A", ["d1"]), pick: sim("B", ["d2"]), C: 21 };
    expect(handoverOf(chain, "A")).toEqual({ playerId: "B", from: "d2", conditional: true, C: 21, after: "A" });
    // review5 MUST: a try-out start whose slot returns to its occupant (B) is a move too
    expect(handoverOf(chain, "B")).toEqual({ playerId: "B", from: "d2", conditional: true, C: 21, after: "A", returns: true });
    // a held score: nobody takes the slot when the rule keeps it
    expect(handoverOf({ kind: "hold", id: "A", x: 25, C: 20, cont: sim("B", ["d2"]) }, "A")).toBeNull();
    expect(handoverOf({ kind: "hold", id: "A", x: 15, C: 20, cont: sim("B", ["d2"]) }, "A")).toMatchObject({ playerId: "B", C: 20, replaced: 15 });
  });
  it("on the fixture, every then_start names its player, and bench players get that call", async () => {
    const d = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, now: FIXTURE_NOW, fetchJson: fixtureFetchJson });
    const later = d.whatIf.plan.actions.filter((a) => a.kind === "then_start");
    expect(later.length).toBeGreaterThan(0);
    for (const a of later) {
      const c = d.cards.find((x) => x.playerId === a.playerId);
      expect(a.text).toContain(c.name);
      expect(a.text).toMatch(a.returns ? new RegExp(`^Then .+ returns to ${a.slotLabel}`) : new RegExp(`^Then start .+ at ${a.slotLabel}`));
      if (c.role === "bench") {
        expect(c.decision.text).toBe(a.text);
        expect(c.decision.planStart).toMatchObject({ slotLabel: a.slotLabel, from: a.from });
      }
    }
    // a hold option or card that hands the slot to someone else names him, and the card's
    // expected-if-held is the value of that hold branch
    for (const o of d.whatIf.options.filter((x) => x.kind === "hold" && x.handover)) expect(o.text).toContain(d.cards.find((c) => c.playerId === o.handover.playerId).name);
    for (const c of d.cards.filter((x) => x.stopping?.expectedIfHeldBasis === "slot_continuation")) {
      expect(c.lean.reason).toContain(c.stopping.heldContinuation.name);
      expect(c.lean.reason).toContain(`${c.stopping.expectedIfHeld.toFixed(1)} expected if held`);
    }
    // D262: every call says where the hold ends up, and it agrees with the expected-if-held beside it
    const calls = d.cards.filter((x) => x.stopping);
    expect(calls.length).toBeGreaterThan(0);
    for (const { stopping: st } of calls) {
      const h = st.heldEnds;
      expect(h.ends).toHaveLength(20);
      expect(Math.abs(h.pHigher * h.higherBy - h.pLower * h.lowerBy - (st.expectedIfHeld - st.x))).toBeLessThan(0.2);
    }
  });
  it("D262: with no opponent to plan against, the endings still average to the expected-if-held shown", async () => {
    const alone = async (u, o) => {
      const d = await fixtureFetchJson(u, o);
      return /matchups/.test(u) && Array.isArray(d) ? d.map((m) => ({ ...m, matchup_id: null })) : d;
    };
    const d = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, now: FIXTURE_NOW, fetchJson: alone });
    const calls = d.cards.filter((x) => x.stopping);
    expect(calls.length).toBeGreaterThan(0);
    for (const { stopping: st } of calls) expect(Math.abs(st.heldEnds.pHigher * st.heldEnds.higherBy - st.heldEnds.pLower * st.heldEnds.lowerBy - (st.expectedIfHeld - st.x))).toBeLessThan(0.2);
  });
});

describe("review4 follow-up: Tonight's thresholds are the plan's", () => {
  // Coordinator (roster 6 live): Tonight said "Trevon Brazile: 10.6 expected if held" while the plan
  // said "Then start Onyeka Okongwu at PF from Fri if Brazile's score tonight is under 23".
  it("an after-game line uses the then_start threshold for the same slot and names the incoming player", async () => {
    const d = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, now: FIXTURE_NOW, fetchJson: fixtureFetchJson });
    const later = d.whatIf.plan.actions.filter((a) => a.kind === "then_start" && a.after);
    expect(later.length).toBeGreaterThan(0);
    for (const a of later) {
      const it = d.tonight.timeline.find((x) => x.kind === "after_game" && x.playerId === a.after);
      if (!it) continue;
      expect(it.inputs.expectedIfHeld).toBe(a.afterThreshold);
      expect(it.inputs.basis).toBe("slot_continuation");
      expect(it.text).toContain(d.cards.find((c) => c.playerId === a.playerId).name);
      expect(d.tonight.players.find((p) => p.playerId === a.after).expectedIfHeldAfterTonight).toBe(a.afterThreshold);
      expect(a.text).toContain(`under ${a.afterThreshold}`);
    }
  });
  it("alignTonight rewrites only slots handed to another player", () => {
    const desk = { tonight: { status: "games", timeline: [{ kind: "after_game", playerId: "B", text: "x", inputs: { expectedIfHeld: 10.6 } }, { kind: "after_game", playerId: "C", text: "own", inputs: { expectedIfHeld: 12 } }], players: [{ playerId: "B", expectedIfHeldAfterTonight: 10.6 }] } };
    alignTonight(desk, { laterStarts: [{ playerId: "O", after: "B", afterThreshold: 23, from: "2026-11-27" }], cards: new Map() }, (id) => ({ O: "Onyeka Okongwu" })[id]);
    expect(desk.tonight.timeline[0]).toMatchObject({ inputs: { expectedIfHeld: 23, expectedIfHeldOwn: 10.6 }, text: "After his game: lock it if it reaches 23.0; otherwise Onyeka Okongwu takes the slot from Fri" });
    expect(desk.tonight.timeline[1].inputs.expectedIfHeld).toBe(12);
    expect(desk.tonight.players[0].expectedIfHeldAfterTonight).toBe(23);
  });
});

describe("review5: every Tonight threshold is the plan's", () => {
  // Reviewer (align.mjs): ab r14 Tonight said "P.J. Washington: 17.7 expected if held" while the plan
  // kept his score only at 33.2, else Bam Adebayo returned from Wed (no then_start); own-games lines
  // used holdValue with playsNext=true while the plan uses per-game play chances (56/56 differed).
  it("a try-out start that returns the slot to its occupant is worded as a return, with the plan's threshold", () => {
    const desk = { tonight: { status: "games", timeline: [
      { kind: "start", playerId: "W", slotIndex: 5, text: "Start P.J. Washington in UTIL for his game; Bam Adebayo has no game tonight and keeps his later games" },
      { kind: "after_game", playerId: "W", text: "x", inputs: { expectedIfHeld: 17.7, gamesAfter: 1 } },
    ], players: [{ playerId: "W", expectedIfHeldAfterTonight: 17.7 }] } };
    const names = { W: "P.J. Washington", A: "Bam Adebayo" };
    alignTonight(desk, { laterStarts: [{ playerId: "A", after: "W", afterThreshold: 33.2, from: "2026-11-25", returns: true, slotIndex: 5 }], cards: new Map(), tonightC: new Map([["W", { C: 33.2, pick: "A" }]]) }, (id) => names[id]);
    expect(desk.tonight.timeline[1]).toMatchObject({ inputs: { expectedIfHeld: 33.2, expectedIfHeldOwn: 17.7 }, text: "After his game: lock it if it reaches 33.2; otherwise Bam Adebayo returns to the slot from Wed" });
    expect(desk.tonight.timeline[0].text).toBe("Start P.J. Washington in UTIL for his game; Bam Adebayo has no game tonight and returns to the slot from Wed unless P.J. Washington's score reaches 33.2");
    expect(desk.tonight.players[0].expectedIfHeldAfterTonight).toBe(33.2);
  });
  it("own later games show the plan's value, the old figure kept as 'if he plays every game'", () => {
    const desk = { tonight: { status: "games", timeline: [{ kind: "after_game", playerId: "M", text: "x", inputs: { expectedIfHeld: 30.3, gamesAfter: 2 } }], players: [{ playerId: "M", expectedIfHeldAfterTonight: 30.3 }] } };
    alignTonight(desk, { laterStarts: [], cards: new Map(), tonightC: new Map([["M", { C: 24.2, pick: "M" }]]) });
    expect(desk.tonight.timeline[0]).toMatchObject({ inputs: { expectedIfHeld: 24.2, expectedIfHeldOwn: 30.3, expectedIfHeldOwnLabel: OWN_LABEL, basis: "plan" }, text: "After his game: 24.2 expected if held, 2 games left after tonight" });
    expect(OWN_LABEL).toBe("if he plays every game");
    expect(desk.tonight.players[0].expectedIfHeldAfterTonight).toBe(24.2);
  });
  it("on the fixture, holder cards show the hold branch's value", async () => {
    const d = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, now: FIXTURE_NOW, fetchJson: fixtureFetchJson });
    const lockOpts = new Map(d.whatIf.options.filter((o) => o.kind === "hold").map((o) => [o.playerId, o]));
    for (const c of d.cards.filter((x) => x.stopping?.expectedIfHeldBasis === "plan")) {
      expect(lockOpts.has(c.playerId)).toBe(true);
      expect(c.stopping.expectedIfHeldOwnLabel).toBe(OWN_LABEL);
      expect(c.lean.reason).toContain(`${c.stopping.expectedIfHeld.toFixed(1)} expected if held`);
    }
  });
});

describe("coordinator, review5: a lean that contradicts the card's figures says why", () => {
  const base = (lean, stopping) => ({ name: "Trey Murphy III", lean: { value: lean, reason: "19.0 now against 18.2 expected if held, 2 games left", confidence: "clear", inputs: { valueIfLock: 40.1, valueIfHold: 41.3 } }, stopping });
  it("explains a hold over a score that reaches the plan's value from his every-game figure, marginal at most", () => {
    const c = honestLean(base("hold", { x: 19, expectedIfHeld: 18.2, expectedIfHeldOwn: 21.4, expectedIfHeldBasis: "plan", k: 2 }));
    expect(c.lean).toMatchObject({ value: "hold", basisDisagrees: true, confidence: "marginal", confidenceModel: "clear" });
    expect(c.lean.reason).toBe("Model leans hold because its lineup rule counts his remaining games as if he plays them all (21.4); with his chances of playing, the slot is worth 18.2 after tonight, so this is a close call");
    expect(c.lean.reasonShort).toBe("Close: if he plays every game left, holding is worth 21.4");
  });
  it("explains a lineup-driven contradiction (no every-game figure) and leaves agreeing cards alone", () => {
    const c = honestLean(base("hold", { x: 24, expectedIfHeld: 18.4, k: 2 }));
    expect(c.lean.basisDisagrees).toBe(true);
    expect(c.lean.reason).toMatch(/^Model leans hold because its lineup rule weighs every open slot and who can fill it \(41\.3 for the open slots if he holds, 40\.1 if he locks\); on this slot alone, 24\.0 now against 18\.4/);
    expect(c.lean.reasonShort).toBe("Close: every open slot together, 41.3 held, 40.1 locked");
    const ok = honestLean(base("hold", { x: 15, expectedIfHeld: 18.2, k: 2 }));
    expect(ok.lean.basisDisagrees).toBeUndefined();
    expect(ok.lean.confidence).toBe("clear");
    const lock = honestLean(base("lock", { x: 15, expectedIfHeld: 18.2, k: 2 }));
    expect(lock.lean).toMatchObject({ value: "lock", basisDisagrees: true, confidence: "marginal" });
  });
});

describe("week 6 follow-up (D147)", () => {
  const live = (_season, week) => fixtureFetchJson(`https://api.sleeper.app/v1/league/${FIXTURE_LEAGUE_ID}/matchups/${week}`).then((payload) => ({ fetchedAt: "2026-11-09T05:00:00Z", season: "2026", week, leagueId: FIXTURE_LEAGUE_ID, payload }));
  const make = (fetchLiveWeek) => buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson: fixtureFetchJson, now: FIXTURE_NOW, fetchLiveWeek, fetchStandings: fixtureStandings });

  it("each lock-or-hold call says what each branch needs to pass their projection", async () => {
    const d = await make(null);
    const cards = d.cards.filter((c) => c.lean.winProbIfLock != null);
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) {
      const n = c.lean.need;
      expect(n.theirs).toBeCloseTo(d.winProb.theirs.mean, 0);
      expect(n.x).toBeCloseTo(c.decision.x ?? n.x, 5);
      // the two branches differ by his score: locking banks it, holding leaves it to the open slots
      const lockPts = d.whatIf.options.find((o) => o.id === `lock:${c.playerId}`).pointsMean;
      const holdPts = (d.whatIf.options.find((o) => o.id === `reuse:${c.playerId}`) ?? d.whatIf.options.find((o) => o.id === `hold:${c.playerId}`)).pointsMean;
      expect(n.banked + n.x + n.lockRest).toBeCloseTo(lockPts, 0);
      expect(n.banked + n.holdRest).toBeCloseTo(holdPts, 0);
    }
  });

  it("grades finished weeks from the live copies, and leaves them out (no gap) without them", async () => {
    const graded = (d) => d.scorecard?.season?.weeks.map((w) => w.week) ?? [];
    const withLive = await make(live);
    expect(graded(withLive)).toEqual([1, 2, 3]);
    for (const w of withLive.scorecard.season.weeks) expect(w.diff).toBeCloseTo(w.modelBanked - w.banked, 5);
    const without = await make(async () => {
      throw new Error("offline");
    });
    expect(graded(without)).toEqual([]);
    expect(without.gaps).toEqual(withLive.gaps);
    // a copy of another week is ignored
    expect(graded(await make(() => live("2026", 2)))).not.toContain(3);
  });

  it("still grades a week whose starter has left the team since (D266)", async () => {
    // someone outside both rosters started week 2; his log is an ordinary one
    const urls = [];
    const fetchJson = (url, o) => {
      urls.push(url);
      return fixtureFetchJson(url.replace("/gone", "/lk02"), o);
    };
    const swapped = async (season, week) => {
      const w = await live(season, week);
      return week === 2 ? { ...w, payload: w.payload.map((m) => (m.roster_id === 1 ? { ...m, starters: m.starters.map((p, i) => (i === 0 ? "gone" : p)) } : m)) } : w;
    };
    const d = await buildWeekDesk({ rosterId: 1, leagueId: FIXTURE_LEAGUE_ID, fetchJson, now: FIXTURE_NOW, fetchLiveWeek: swapped, fetchStandings: fixtureStandings });
    expect(urls.some((u) => u.includes("/gone"))).toBe(true);
    expect(d.scorecard.season.weeks.map((w) => w.week)).toEqual([1, 2, 3]);
  });
});

describe("pointsDiff (D193)", () => {
  it("is the paired mean change with its standard error", () => {
    const a = Float64Array.from([10, 12, 14, 16]);
    const b = Float64Array.from([9, 11, 14, 14]);
    const { delta, se } = pointsDiff(a, b);
    expect(delta).toBeCloseTo(1, 6);
    expect(se).toBeCloseTo(Math.sqrt(0.5 / 4), 6);
    expect(pointsDiff(a, a)).toEqual({ delta: 0, se: 0 });
  });
});

describe("dropReplaced (D193 fix)", () => {
  const team = { fixed: 100, slots: [] };
  it("takes a finished player's standing score out when a swap replaces him", () => {
    expect(dropReplaced(team, "none", { playerId: "j", banked: 18.5, lockStateReason: "final_game_score_stands" }).fixed).toBeCloseTo(81.5, 6);
  });
  it("leaves a locked score, and swaps that replaced a simulated slot, alone", () => {
    expect(dropReplaced(team, "none", { playerId: "j", banked: 18.5, lockState: "locked" })).toBe(team);
    expect(dropReplaced(team, "slot", { playerId: "j", banked: 18.5 })).toBe(team);
    expect(dropReplaced(team, "none", undefined)).toBe(team);
  });
});

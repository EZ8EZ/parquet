import { describe, expect, it } from "vitest";
import { indexKnownLocks } from "./knownLocks.js";
import { slotLockState } from "./slotLock.js";

const g = (date, fp, status = "complete") => ({ gameId: date, date, status, row: status === "complete" ? { sp: 30, fp } : null });
const tips = { "2026-12-23": "2026-12-24T00:00:00Z", "2026-12-25": "2026-12-26T03:30:00Z", "2026-12-26": "2026-12-27T03:30:00Z" };
const tipOf = (x) => Date.parse(tips[x.date]);
const at = (recordedAt, weekGames, sp) =>
  slotLockState({ L: { season: "2026", resolved: { week: 10 } }, sp, slotIndex: 0, rosterId: 5, leagueId: "L", playerId: "p", weekGames, tipOf,
    knownIndex: indexKnownLocks([{ leagueId: "L", season: "2026", week: 10, rosterId: 5, playerId: "p", open: true, recordedAt }]) }).ls;

describe("a slot seen not locked rules out only locks already settled by then (D277)", () => {
  const wed = g("2026-12-23", 27);
  const fri = g("2026-12-25", 12);
  const sat = g("2026-12-26", 9);
  it("believes a lock made after the screenshot: seen open Friday morning, Wednesday's score still held after Friday's tip", () => {
    expect(at("2026-12-25T14:31:00Z", [wed, fri], 27)).toMatchObject({ state: "locked", score: 27 });
  });
  it("refuses a lock on a game whose window had closed when it was seen open", () => {
    expect(at("2026-12-26T14:00:00Z", [wed, fri, g("2026-12-26", 0, "pre_game")], 27)).toMatchObject({ state: null, reason: "reported_open" });
  });
  it("still allows Friday's score to be locked after a Saturday-morning screenshot", () => {
    expect(at("2026-12-26T14:00:00Z", [wed, fri, sat], 12)).toMatchObject({ state: "locked", score: 12 });
  });
  it("holds all week without a time", () => {
    expect(at(undefined, [wed, fri, sat], 12)).toMatchObject({ state: null, reason: "reported_open" });
  });
});

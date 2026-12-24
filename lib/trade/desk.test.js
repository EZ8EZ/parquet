import { describe, expect, it } from "vitest";
import { cleanDeal, inTen, offerText, priceSplit, seasonLabels, seatDeal, tradesLastYear } from "./desk.js";

const a = (id, ownerRosterId) => ({ id, name: id, ownerRosterId });
const deal = (give, get) => ({ give, get, givePicks: [], getPicks: [] });

describe("seating a deal", () => {
  it("keeps yours on your side and names the partner", () => {
    const d = seatDeal(deal([a("x", 1)], [a("y", 2)]), 1);
    expect([d.give[0].id, d.partner, d.many]).toEqual(["x", 2, false]);
  });
  it("turns a link round for the manager it was sent to", () => {
    const d = seatDeal(deal([a("x", 1)], [a("y", 2)]), 2);
    expect([d.give[0].id, d.get[0].id, d.partner]).toEqual(["y", "x", 1]);
  });
  it("marks a third team", () => {
    expect(seatDeal(deal([a("x", 1)], [a("y", 2), a("z", 3)]), 1)).toMatchObject({ partner: null, many: true });
  });
  it("turns round a deal that only asks for the viewer's player", () => {
    expect(seatDeal(deal([], [a("y", 2)]), 2)).toMatchObject({ give: [{ id: "y" }], get: [], left: 2, partner: null });
  });
  it("opened by a bystander, belongs to the sender", () => {
    expect(seatDeal(deal([a("x", 1)], [a("y", 2)]), 4)).toMatchObject({ left: 1, partner: 2, many: false });
  });
  it("has no left side when a side mixes two teams", () => {
    // a third team's link opened by one of the two asked: his half would carry someone else's player
    expect(seatDeal(deal([a("x", 1)], [a("y", 2), a("z", 3)]), 2)).toMatchObject({ left: null, many: true });
    expect(seatDeal(deal([a("x", 1)], [a("y", 1)]), 1)).toMatchObject({ left: null });
  });
  it("counts each piece once, and drops one that is on both sides", () => {
    const d = cleanDeal(deal([a("x", 1), a("x", 1), a("w", 1)], [a("y", 2), a("w", 1)]));
    expect([d.give.map((p) => p.id), d.get.map((p) => p.id)]).toEqual([["x"], ["y"]]);
  });
  it("an empty deal has no partner", () => {
    expect(seatDeal(deal([], []), 1)).toMatchObject({ partner: null, many: false });
  });
});

it("price split counts past trades at least as one-sided", () => {
  expect(priceSplit(50, 50)).toEqual({ mine: 50, send: 50, get: 50, asLopsided: 96, of: 96 });
  expect(priceSplit(0, 10)).toMatchObject({ mine: 100, asLopsided: 1 });
  expect(priceSplit(70, 30).asLopsided).toBe(priceSplit(30, 70).asLopsided);
  expect(priceSplit(0, 0)).toBeNull();
});

it("counts completed trades in the last year only", () => {
  const now = Date.UTC(2026, 11, 24);
  const t = (days, type = "trade", status = "complete") => ({ type, status, statusUpdated: now - days * 864e5, rosterIds: [1, 2] });
  expect(tradesLastYear([t(10), t(400), t(5, "waiver"), t(5, "trade", "failed")], now)).toEqual({ 1: 1, 2: 1 });
});

it("writes the message and the labels", () => {
  expect(offerText({ give: [a("Castle"), a("White")], givePicks: [{ label: "2027 1st" }], get: [a("Ball")], getPicks: [] })).toBe("What do you think about Castle, White and 2027 1st for Ball?");
  expect(seasonLabels("2026")).toEqual(["This season", "'27-28", "'28-29", "'29-30"]);
  expect(inTen(0.99)).toBe("9 in 10");
});

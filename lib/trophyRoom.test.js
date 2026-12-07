import { describe, it, expect } from "vitest";
import { trophyRecords } from "./trophyRoom.js";

describe("trophyRecords (D213)", () => {
  const seasons = [
    { season: "2023", standings: [{ rosterId: 1, name: "A", manager: "Roon", wins: 15, losses: 5, fpts: 4000, banked: 4000, trueMax: 4500 }, { rosterId: 2, name: "B", wins: 18, losses: 2, fpts: 4300, banked: 4300, trueMax: 5000 }], weeks: [{ week: 3, rosterId: 1, points: 250 }] },
    { season: "2024", standings: [{ rosterId: 2, name: "B2", wins: 18, losses: 2, fpts: 4100, banked: 4100, trueMax: 4200 }], weeks: [{ week: 20, rosterId: 2, points: 263.5 }] },
  ];
  const r = Object.fromEntries(trophyRecords(seasons).map((x) => [x.id, x]));
  it("names the holder of each record, with the figure", () => {
    expect(r["best-week"]).toMatchObject({ holders: [{ season: "2024", name: "B2" }], stat: "263.5 in week 20" });
    expect(r["most-points"]).toMatchObject({ holders: [{ name: "B" }], stat: "4,300 points" });
    expect(r["true-max"]).toMatchObject({ holders: [{ name: "B2" }], stat: "97.6% of the true max banked" });
  });
  it("names every holder of a shared record", () => {
    expect(r["most-wins"].holders.map((h) => h.name)).toEqual(["B", "B2"]);
    expect(r["most-wins"].stat).toBe("18-2");
  });
});

import { describe, expect, it } from "vitest";
import { headToHead } from "./headToHead.js";

const owners = { "2025|1": "me", "2025|2": "x", "2025|3": "y", "2026|1": "me", "2026|2": "z", "2026|3": "y" };
const ownerAt = (s, r) => owners[`${s}|${r}`] ?? null;

describe("headToHead", () => {
  it("counts official winners per person, regular season and playoffs apart", () => {
    const rows = headToHead(
      [
        { season: "2026", games: [{ week: 1, a: 1, b: 3, winner: 3 }, { week: 2, a: 2, b: 1, winner: 1 }] },
        {
          season: "2025",
          games: [{ week: 1, a: 1, b: 3, winner: 1 }, { week: 2, a: 1, b: 2, winner: "tie" }, { week: 3, a: 3, b: 1, winner: null }],
          winners: [{ r: 1, t1: 1, t2: 3, w: 1 }, { r: 2, t1: 2, t2: 3, w: 2 }],
        },
      ],
      ownerAt,
      "me",
    );
    const y = rows.find((r) => r.ownerId === "y");
    expect(y).toMatchObject({ wins: 1, losses: 1, ties: 0, playoffWins: 1, playoffLosses: 0, games: 3, rosterId: 3 });
    expect(y.last).toEqual({ season: "2026", label: "2026 week 1", result: "L" });
    // roster 2 changed hands: x's tie stays with x, z's loss with z
    expect(rows.find((r) => r.ownerId === "x")).toMatchObject({ ties: 1, games: 1 });
    expect(rows.find((r) => r.ownerId === "z")).toMatchObject({ wins: 1, games: 1 });
    expect(rows[0].ownerId).toBe("y");
  });

  it("returns nothing for a manager with no games", () => {
    expect(headToHead([{ season: "2025", games: [{ week: 1, a: 2, b: 3, winner: 2 }] }], ownerAt, "me")).toEqual([]);
  });
});

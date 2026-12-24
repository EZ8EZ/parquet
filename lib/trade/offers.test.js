import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { FULL_ACCESS_COOKIE, PREVIEW_COOKIE, accessToken } from "@/lib/auth/focus";

const rows = vi.hoisted(() => []);
vi.mock("@/lib/providers", () => ({ activeLeagueId: () => "L1" }));
vi.mock("../db.js", () => {
  const hits = (w) => rows.filter((r) => Object.entries(w).every(([k, v]) => r[k] === v));
  return {
    databaseConfigured: () => true,
    describeDbError: (e) => ({ message: String(e) }),
    prisma: {
      $executeRawUnsafe: async () => 0,
      tradeOffer: {
        create: async ({ data }) => (rows.push({ id: BigInt(rows.length + 1), answer: null, at: new Date(0), ...data }), rows.at(-1)),
        findMany: async ({ where }) => hits(where),
        updateMany: async ({ where, data }) => ({ count: hits(where).map((r) => Object.assign(r, data)).length }),
        deleteMany: async ({ where }) => ({ count: hits(where).map((r) => rows.splice(rows.indexOf(r), 1)).length }),
      },
    },
  };
});
const { POST, PATCH, DELETE } = await import("@/app/api/offers/route");
const { readOffers } = await import("./offers.js");
const { offerDeal, offerKey, pieces, sortOffers } = await import("./offerList.js");

const deal = { give: [{ id: "1", label: "A" }], get: [{ id: "2", label: "B" }], givePicks: [], getPicks: [{ id: "2027-1-4", label: "2027 1st" }] };
const offer = { partnerId: 4, deal, facts: { send: 10, get: 12, you: 1.5, them: null } };
const call = async (method, body, { roster = 6, password = "pw", preview } = {}) => {
  const cookie = [roster && `parquet_roster=${roster}`, password && `${FULL_ACCESS_COOKIE}=${await accessToken(password)}`, preview && `${PREVIEW_COOKIE}=1`].filter(Boolean).join("; ");
  return { POST, PATCH, DELETE }[method](new NextRequest("http://x/api/offers", { method, headers: { cookie }, body: typeof body === "string" ? body : JSON.stringify(body) }));
};

describe("offers sent (D274)", () => {
  vi.stubEnv("PARQUET_FULL_ACCESS_PASSWORD", "pw");
  afterEach(() => rows.splice(0));

  it("needs the password for every method, and the public preview counts as public", async () => {
    for (const m of ["POST", "PATCH", "DELETE"]) {
      expect((await call(m, offer, { password: null })).status, m).toBe(401);
      expect((await call(m, offer, { password: "old" })).status, m).toBe(401);
      expect((await call(m, offer, { preview: true })).status, m).toBe(401);
    }
    expect(rows).toEqual([]);
  });
  it("keeps an offer, its answer, and lets it be taken back", async () => {
    const res = await call("POST", offer);
    expect(res.status).toBe(200);
    const { offer: saved } = await res.json();
    expect(saved).toMatchObject({ id: "1", partnerId: 4, deal, answer: null });
    expect(await readOffers({ leagueId: "L1", rosterId: 6 })).toHaveLength(1);
    expect((await call("PATCH", { id: "1", answer: "no" })).status).toBe(200);
    expect(rows[0]).toMatchObject({ leagueId: "L1", rosterId: 6, answer: "no", answeredAt: expect.any(Date), facts: offer.facts });
    await call("PATCH", { id: "1", answer: null });
    expect(rows[0]).toMatchObject({ answer: null, answeredAt: null });
    expect((await call("DELETE", { id: "1" })).status).toBe(200);
    expect(rows).toEqual([]);
  });
  it("never touches another team's offers", async () => {
    await call("POST", offer);
    expect((await call("PATCH", { id: "1", answer: "yes" }, { roster: 7 })).status).toBe(404);
    expect((await call("DELETE", { id: "1" }, { roster: 7 })).status).toBe(404);
    expect(await readOffers({ leagueId: "L1", rosterId: 7 })).toEqual([]);
    expect(rows[0].answer).toBeNull();
  });
  it("refuses a one-sided deal, a bad answer, junk and a browser with no team", async () => {
    expect((await call("POST", { ...offer, deal: { ...deal, give: [] } })).status).toBe(400);
    expect((await call("PATCH", { id: "1", answer: "maybe" })).status).toBe(400);
    expect((await call("POST", "{")).status).toBe(400);
    expect((await call("POST", offer, { roster: null })).status).toBe(400);
  });
});

describe("the offers list", () => {
  it("keeps names and ids, and knows the same deal in any order", () => {
    const desk = { give: [{ id: "1", name: "A", value: 9 }, { id: "3", name: "C" }], get: [{ id: "2", name: "B" }], givePicks: [], getPicks: [{ id: "p", label: "2027 1st" }] };
    expect(offerDeal(desk).give).toEqual([{ id: "1", label: "A" }, { id: "3", label: "C" }]);
    expect(offerKey(desk)).toBe(offerKey({ ...desk, give: [...desk.give].reverse() }));
    expect(pieces(offerDeal(desk), "get")).toBe("B + 2027 1st");
  });
  it("splits waiting from answered", () => {
    const s = sortOffers([{ answer: null }, { answer: "yes" }, { answer: "no" }, { answer: "counter" }]);
    expect([s.waiting.length, s.answered.length, s.accepted]).toEqual([1, 3, 1]);
  });
});

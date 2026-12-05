import { describe, expect, it } from "vitest";
import { pickAlerts } from "./alerts.js";

const tip = "2026-12-06T00:30:00.000Z"; // 7:30 PM Eastern
const now = Date.parse("2026-12-05T23:30:00.000Z"); // an hour before
const snap = (call) => ({ tz: "America/New_York", calls: [{ pid: "p2", name: "Cal Reed", x: 35, deadline: tip, ...call }] });

describe("pickAlerts", () => {
  it("sends one lock alert inside the window, with the decide-by time", () => {
    const { send, sent } = pickAlerts(snap({ action: "lock_now", lean: "lock", conf: "clear" }), {}, now);
    expect(send).toHaveLength(1);
    expect(send[0]).toMatchObject({ title: "Lock Cal at 35.0", message: "Lock Cal Reed at 35.0 by 7:20 PM (tips 7:30 PM).", priority: 4 });
    // the same call ten minutes later: nothing new
    expect(pickAlerts(snap({ action: "lock_now", lean: "lock" }), sent, now + 10 * 60_000).send).toEqual([]);
  });
  it("stays quiet outside the window, after the tip, for a hold, and for a zero", () => {
    expect(pickAlerts(snap({ action: "lock_now", lean: "lock" }), {}, now - 3 * 3600_000).send).toEqual([]);
    expect(pickAlerts(snap({ action: "lock_now", lean: "lock" }), {}, Date.parse(tip) + 1).send).toEqual([]);
    expect(pickAlerts(snap({ action: "hold", lean: "hold" }), {}, now).send).toEqual([]);
    expect(pickAlerts(snap({ action: "lock_now", lean: "lock", x: 0 }), {}, now).send).toEqual([]);
  });
  it("marks a marginal lock as a close call at lower priority", () => {
    const [a] = pickAlerts(snap({ action: "wait", lean: "lock", conf: "marginal" }), {}, now).send;
    expect(a.message).toMatch(/Close call\.$/);
    expect(a.priority).toBe(3);
  });
  it("sends a reversal once, only when it is clear and there is time to act", () => {
    const { sent } = pickAlerts(snap({ action: "lock_now", lean: "lock" }), {}, now);
    const flip = pickAlerts(snap({ action: "hold", lean: "hold", conf: "clear" }), sent, now + 20 * 60_000);
    expect(flip.send.map((a) => a.title)).toEqual(["Changed: hold Cal"]);
    expect(pickAlerts(snap({ action: "hold", lean: "hold", conf: "clear" }), flip.sent, now + 30 * 60_000).send).toEqual([]);
    expect(pickAlerts(snap({ action: "hold", lean: "hold", conf: "marginal" }), sent, now + 20 * 60_000).send).toEqual([]);
    expect(pickAlerts(snap({ action: "hold", lean: "hold", conf: "clear" }), sent, Date.parse(tip) - 10 * 60_000).send).toEqual([]);
  });
  it("forgets alerts two days after their tip", () => {
    const { sent } = pickAlerts(snap({ action: "lock_now", lean: "lock" }), {}, now);
    expect(pickAlerts({ calls: [] }, sent, now + 3 * 24 * 3600_000).sent).toEqual({});
  });
});

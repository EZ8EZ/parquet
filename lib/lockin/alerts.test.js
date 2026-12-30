import { describe, expect, it } from "vitest";
import { pickAlerts } from "./alerts.js";

const tip = "2026-12-06T00:30:00.000Z"; // 7:30 PM Eastern
const now = Date.parse("2026-12-05T23:30:00.000Z"); // an hour before
const snap = (call) => ({ tz: "America/New_York", calls: [{ pid: "p2", name: "Cal Reed", x: 35, deadline: tip, ...call }] });

describe("pickAlerts", () => {
  it("sends one lock alert inside the window, with the decide-by time", () => {
    const { send, sent } = pickAlerts(snap({ action: "lock_now", lean: "lock", conf: "clear" }), {}, now);
    expect(send).toHaveLength(1);
    expect(send[0]).toMatchObject({ title: "Lock Cal at 35.0", message: "Lock Cal Reed at 35.0 by 7:25 PM (tips 7:30 PM).", priority: 4 });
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

  describe("when a bench player's tip sets the deadline", () => {
    const own = "2026-12-08T00:00:00.000Z";
    const late = "2026-12-06T02:00:00.000Z"; // 9:00 PM
    const reuse = (v, name = "Ony Okon") => ({ v, own, by: { id: "ok", name }, takers: ["wi", "ok"] });
    const lock = { action: "lock_now", lean: "lock", conf: "moderate", reuse: reuse("lock") };
    const sub = { action: "hold", lean: "hold", conf: "moderate", reuse: reuse("reuse") };
    it("names that player in a lock and in a sub", () => {
      expect(pickAlerts(snap(lock), {}, now).send[0]).toMatchObject({ key: `p2|${own}`, title: "Lock Cal at 35.0", message: "Lock Cal Reed at 35.0 by 7:25 PM, or start Okon (Okon tips 7:30 PM)." });
      expect(pickAlerts(snap(sub), {}, now).send[0]).toMatchObject({ title: "Start Okon for Reed", message: "Start Ony Okon in place of Cal Reed's 35.0 by 7:25 PM (Okon tips 7:30 PM)." });
    });
    it("sends one alert for the score, not one per bench player's tip", () => {
      const { sent } = pickAlerts(snap(lock), {}, now);
      const next = { ...lock, deadline: late, reuse: reuse("lock", "Mik Brow") };
      const after = pickAlerts(snap(next), sent, Date.parse(late) - 60 * 60_000);
      expect(after.send).toEqual([]);
      // the last call before the player's own game, with no bench player left to name
      expect(pickAlerts(snap({ action: "lock_now", lean: "lock", deadline: "2026-12-07T19:00:00-05:00" }), after.sent, Date.parse(own) - 60 * 60_000).send).toEqual([]);
    });
    it("alerts again, once, when the call turns round, even for another player's tip", () => {
      const { sent } = pickAlerts(snap(lock), {}, now);
      const turned = pickAlerts(snap({ ...sub, deadline: late, reuse: reuse("reuse", "Mik Brow") }), sent, Date.parse(late) - 60 * 60_000);
      expect(turned.send.map((a) => a.title)).toEqual(["Changed: start Brow for Reed"]);
      expect(pickAlerts(snap({ ...lock, deadline: late }), turned.sent, Date.parse(late) - 40 * 60_000).send).toEqual([]);
      // not on a close call
      expect(pickAlerts(snap({ ...sub, conf: "marginal" }), sent, now + 60_000).send).toEqual([]);
    });
    it("a clear lock has no bench deadline, so nothing goes out before its own game's window", () => {
      const clear = { action: "lock_now", lean: "lock", conf: "clear", deadline: own };
      expect(pickAlerts(snap(clear), {}, now).send).toEqual([]);
      expect(pickAlerts(snap(clear), {}, Date.parse(own) - 60 * 60_000).send[0].message).not.toMatch(/or start/);
    });
    it("a close lock turning into an ordinary one after the tip says nothing new", () => {
      const { sent } = pickAlerts(snap({ ...lock, conf: "marginal" }), {}, now);
      expect(pickAlerts(snap({ action: "lock_now", lean: "lock", conf: "marginal", deadline: own }), sent, Date.parse(own) - 60 * 60_000).send).toEqual([]);
    });
    it("does not take back an alert whose tip has gone", () => {
      const { sent } = pickAlerts(snap(sub), {}, now);
      expect(pickAlerts(snap({ action: "hold", lean: "hold", conf: "clear", deadline: own }), sent, Date.parse(tip) + 60_000).send).toEqual([]);
    });
    it("remembers the alert until the player's own game", () => {
      const { sent } = pickAlerts(snap(lock), {}, now);
      expect(Object.keys(pickAlerts({ calls: [] }, sent, Date.parse(own)).sent)).toHaveLength(1);
    });
  });
});

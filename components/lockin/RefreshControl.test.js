import { describe, expect, it } from "vitest";
import { GRACE_MS, LIVE_REFRESH_MS, UPDATING_CAP_MS, UPDATING_REFRESH_MS, pollDelay } from "./RefreshControl.jsx";

describe("pollDelay (D230)", () => {
  const now = 1_000_000_000;
  it("checks a score that is catching up soon, then every 30 s", () => {
    expect(pollDelay({ live: false, updating: true, now, first: true })).toBe(8_000);
    expect(pollDelay({ live: false, updating: true, now, updatingSince: now - 60_000 })).toBe(UPDATING_REFRESH_MS);
  });
  it("checks every minute while live and through the grace after the last game", () => {
    expect(pollDelay({ live: true, updating: false, now })).toBe(LIVE_REFRESH_MS);
    expect(pollDelay({ live: false, updating: false, now, hotUntil: now + GRACE_MS - 1 })).toBe(LIVE_REFRESH_MS);
    expect(pollDelay({ live: false, updating: false, now, hotUntil: now - 1 })).toBeNull();
  });
  it("stops the 30 s checks on a score stuck updating for 20 minutes", () => {
    expect(pollDelay({ live: false, updating: true, now, updatingSince: now - UPDATING_CAP_MS - 1 })).toBeNull();
    expect(pollDelay({ live: true, updating: true, now, updatingSince: now - UPDATING_CAP_MS - 1 })).toBe(LIVE_REFRESH_MS);
  });
});

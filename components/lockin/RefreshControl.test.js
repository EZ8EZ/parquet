import { describe, expect, it } from "vitest";
import { CHECK_MS, QUIET_CHECK_MS } from "@/lib/lockin/pulse";
import { GRACE_MS, checkDelay } from "./RefreshControl.jsx";

describe("checkDelay (D230, D256)", () => {
  const now = 1_000_000_000;
  it("looks every minute while a game or a score is moving, and through the grace after", () => {
    expect(checkDelay({ live: true, updating: false, now })).toBe(CHECK_MS);
    expect(checkDelay({ live: false, updating: true, now })).toBe(CHECK_MS);
    expect(checkDelay({ live: false, updating: false, now, hotUntil: now + GRACE_MS - 1 })).toBe(CHECK_MS);
  });
  it("looks every five minutes otherwise, so a board opened before tip still wakes up", () => {
    expect(checkDelay({ live: false, updating: false, now, hotUntil: now - 1 })).toBe(QUIET_CHECK_MS);
  });
  it("takes its starting point soon after a board lands", () => {
    expect(checkDelay({ live: false, updating: false, now, first: true })).toBeLessThan(5_000);
  });
});

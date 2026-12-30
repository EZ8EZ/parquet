import { describe, expect, it } from "vitest";
import { countdownLabel } from "./TonightClock.jsx";

describe("countdownLabel", () => {
  const at = "2026-12-29T19:00:00-05:00";
  const label = (clock, o) => countdownLabel(at, Date.parse(`2026-12-29T${clock}-05:00`), { bufferMin: 5, ...o });
  it("counts to the decide-by time, says now until the tip, then passed", () => {
    expect(label("18:24:00")).toBe("in 31 min");
    expect(label("18:54:59")).toBe("in 1 s");
    expect(label("18:55:00")).toBe("now");
    expect(label("18:59:59")).toBe("now");
    expect(label("19:00:00")).toBe("passed");
  });
  it("has a short form", () => {
    expect(label("16:22:00", { compact: true })).toBe("in 2h 33m");
    expect(label("18:52:30", { compact: true })).toBe("in 2m");
  });
});

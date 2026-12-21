import { describe, expect, it } from "vitest";
import { tabKeyTarget } from "./tabKeys";

describe("tabKeyTarget (WAI-ARIA tabs keys)", () => {
  it("steps right and left, wrapping at both ends", () => {
    expect(tabKeyTarget("ArrowRight", 0, 2)).toBe(1);
    expect(tabKeyTarget("ArrowRight", 1, 2)).toBe(0);
    expect(tabKeyTarget("ArrowLeft", 1, 2)).toBe(0);
    expect(tabKeyTarget("ArrowLeft", 0, 2)).toBe(1);
  });
  it("jumps to the ends on Home and End", () => {
    expect(tabKeyTarget("Home", 3, 5)).toBe(0);
    expect(tabKeyTarget("End", 1, 5)).toBe(4);
  });
  it("ignores every other key, and an empty tablist", () => {
    for (const k of ["ArrowUp", "ArrowDown", "Enter", " ", "Tab", "a"]) expect(tabKeyTarget(k, 0, 3)).toBeNull();
    expect(tabKeyTarget("End", 0, 0)).toBeNull();
  });
});

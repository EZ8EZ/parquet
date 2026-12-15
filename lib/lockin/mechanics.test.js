import { describe, expect, it } from "vitest";
import { CURRENT_MECHANICS, MECHANICS, mechanicsSince } from "./mechanics.js";
import { holdValue, perPlayerRuleLocks, playerModel } from "./model.js";

// A fixed made-up player: 60 games over two seasons, a steady scorer with some spread and a few
// missed games. Only the rule's decisions and hold values are fingerprinted, not this log.
const LOG = Array.from({ length: 60 }, (_, i) => {
  const d = new Date(Date.UTC(2025, 9, 22) + i * 3 * 86_400_000).toISOString().slice(0, 10);
  const fp = 30 + ((i * 7) % 11) - 5 + (i % 9 === 0 ? 14 : 0);
  return { date: d, fp, sp: i % 13 === 0 ? 0 : 1900, min: i % 13 === 0 ? 0 : 32, complete: true };
});

/** What the rule decides on a grid of scores, games left and play states, plus rounded hold values. */
function ruleFingerprint() {
  const out = [];
  for (const asOf of ["2026-01-15", "2026-03-01"]) {
    const m = playerModel(LOG, asOf);
    for (let k = 1; k <= 6; k++) {
      for (const plays of [true, false, null]) {
        const h = holdValue(m, k, plays);
        out.push(h == null ? "n" : h.toFixed(1));
        for (let x = 10; x <= 60; x += 2.5) {
          const v = perPlayerRuleLocks(m, x, k, plays);
          out.push(v == null ? "n" : v ? "L" : "H");
        }
      }
    }
  }
  // FNV-1a, 32 bits
  let hash = 0x811c9dc5;
  for (const ch of out.join("|")) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

describe("the lock rules ledger (D243)", () => {
  it("matches the rule as it is now: change the rule's output and this fails until the ledger says so", () => {
    const now = ruleFingerprint();
    expect(
      now,
      `The lock rule's decisions changed (fingerprint ${now}, ledger says ${CURRENT_MECHANICS.fingerprint}). Add an entry to lib/lockin/mechanics.js with fingerprint "${now}", what changed, and affectsPast: true. History will re-grade every finished week and show what moved.`,
    ).toBe(CURRENT_MECHANICS.fingerprint);
  });
  it("has unique ids, dates in order, and marks a past-affecting change whenever the fingerprint moved", () => {
    expect(new Set(MECHANICS.map((m) => m.id)).size).toBe(MECHANICS.length);
    for (let i = 1; i < MECHANICS.length; i++) {
      expect(MECHANICS[i].date >= MECHANICS[i - 1].date).toBe(true);
      if (MECHANICS[i].fingerprint !== MECHANICS[i - 1].fingerprint) expect(MECHANICS[i].affectsPast, MECHANICS[i].id).toBe(true);
    }
  });
  it("lists what changed since a version", () => {
    expect(mechanicsSince("R1").map((m) => m.id)).toEqual(MECHANICS.slice(1).map((m) => m.id));
    expect(mechanicsSince(CURRENT_MECHANICS.id)).toEqual([]);
    expect(mechanicsSince("nope").length).toBe(MECHANICS.length);
  });
});

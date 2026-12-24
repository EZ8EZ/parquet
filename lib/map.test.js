import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const map = readFileSync("docs/MAP.md", "utf8");

describe("docs/MAP.md", () => {
  it("names only files that exist", () => {
    const paths = [...new Set([...map.matchAll(/`((?:lib|app|components|scripts|docs|prisma|\.github)\/[^`\s]*|proxy\.js)`/g)].map((m) => m[1]))];
    expect(paths.length).toBeGreaterThan(40);
    expect(paths.filter((p) => !existsSync(p))).toEqual([]);
  });
  it("names only decisions on record", () => {
    const log = readFileSync("docs/DECISIONS.md", "utf8");
    const named = [...new Set(map.match(/\bD\d+\b/g))];
    expect(named.filter((d) => !new RegExp(`^## ${d}\\b`, "m").test(log))).toEqual([]);
  });
});

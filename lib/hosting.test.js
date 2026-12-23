import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { IDLE_MS } from "@/components/lockin/RefreshControl";
import { CHECK_MS, LIVE_ANYWAY_MS, LIVE_REFRESH_MS, QUIET_CHECK_MS, UPDATING_ANYWAY_MS, UPDATING_REFRESH_MS } from "@/lib/lockin/pulse";
import { DESK_HOT_MS, DESK_QUIET_MS } from "@/lib/lockin/source";

/**
 * D255: the free hosting plan switched the app off once, and support will not lift it twice. These are
 * the tripwires a test can see. If one fails, read docs/HOSTING.md and change the design, not the limit.
 */
const root = join(import.meta.dirname, "..");
const walk = (dir) =>
  readdirSync(join(root, dir)).flatMap((n) => {
    if (n === "node_modules") return [];
    const p = join(dir, n);
    return statSync(join(root, p)).isDirectory() ? walk(p) : [p];
  });
const read = (p) => readFileSync(join(root, p), "utf8");
const code = (p) => /\.(m?js|jsx)$/.test(p) && !/\.test\./.test(p);

describe("free hosting plan tripwires (docs/HOSTING.md)", () => {
  it("lets no job but the snapshot one know production's address", () => {
    const callers = [...walk(".github/workflows"), ...walk("scripts")].filter((p) => !/\.test\./.test(p) && read(p).includes("parquet-ez.vercel.app"));
    expect(callers.sort()).toEqual([".github/workflows/snapshot-lineups.yml", "scripts/lockin/calls-and-alerts.mjs"]);
    expect(read(".github/workflows/snapshot-lineups.yml")).not.toMatch(/\b(curl|wget)\b/);
  });
  it("runs Vercel schedules hourly at most, and no legacy crons", () => {
    const v = JSON.parse(read("vercel.json"));
    expect(v.crons).toBeUndefined();
    for (const [name, s] of Object.entries(v.schedules ?? {})) {
      expect(s.schedule.split(" ")[0], name).toMatch(/^\d+$/);
      expect(s.path, `${name} must not request a page`).toBeUndefined();
    }
  });
  it("prefetches nothing and transforms no images", () => {
    const files = [...walk("app"), ...walk("components")].filter(code);
    expect(files.filter((p) => /from ["']next\/link["']/.test(read(p)))).toEqual(["components/ui/Link.jsx"]);
    expect(read("components/ui/Link.jsx")).toContain("prefetch={false}");
    expect(files.filter((p) => /from ["']next\/image["']/.test(read(p)))).toEqual([]);
  });
  it("keeps live refresh and the board's cache no faster than the budget allows", () => {
    expect(LIVE_REFRESH_MS).toBeGreaterThanOrEqual(240_000);
    expect(LIVE_ANYWAY_MS).toBeGreaterThanOrEqual(600_000);
    expect(UPDATING_ANYWAY_MS).toBeGreaterThanOrEqual(120_000);
    expect(CHECK_MS).toBeGreaterThanOrEqual(60_000);
    expect(QUIET_CHECK_MS).toBeGreaterThanOrEqual(300_000);
    expect(UPDATING_REFRESH_MS).toBeGreaterThanOrEqual(60_000);
    expect(IDLE_MS).toBeLessThanOrEqual(20 * 60_000);
    expect(DESK_HOT_MS).toBeGreaterThanOrEqual(60_000);
    expect(DESK_QUIET_MS).toBeGreaterThanOrEqual(10 * 60_000);
  });
  it("answers the open phones' minute-by-minute question from the CDN (D256)", () => {
    expect(read("app/api/lockin/pulse/route.js")).toMatch(/s-maxage=50/);
    expect(read("app/api/lockin/pulse/route.js")).not.toMatch(/no-store|cookies|headers\(\)/);
  });
  it("asks crawlers to stay out", () => {
    expect(read("app/robots.js")).toMatch(/disallow: "\/"/);
  });
});

import { mkdtempSync, utimesSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { diskCachedFetch, lifeOf } from "./disk-cache.mjs";

const U = "https://api.example/v1/x";
const make = (status = 200) => {
  const dir = mkdtempSync(join(tmpdir(), "dc-"));
  let calls = 0;
  const get = diskCachedFetch(dir, { fetchImpl: async () => new Response(JSON.stringify({ n: ++calls }), { status }) });
  return { dir, get, calls: () => calls };
};

describe("disk cache (D254)", () => {
  it("reads the app's own cache options", () => {
    expect(lifeOf(U, { cache: "force-cache", next: { tags: ["a"] } })).toBe(Infinity);
    expect(lifeOf(U, { next: { revalidate: 120 } })).toBe(120);
    expect(lifeOf(U, { cache: "no-store" })).toBe(0);
    expect(lifeOf(U, { method: "POST", next: { revalidate: 120 } })).toBe(0);
    expect(lifeOf(U, { cache: "no-store" }, { "/v1/x": 60 })).toBe(60);
  });
  it("answers a repeat from disk until the entry is old", async () => {
    const c = make();
    const init = { next: { revalidate: 60 } };
    expect(await (await c.get(U, init)).json()).toEqual({ n: 1 });
    expect(await (await c.get(U, init)).json()).toEqual({ n: 1 });
    const old = Date.now() / 1000 - 61;
    for (const f of readdirSync(c.dir)) utimesSync(join(c.dir, f), old, old);
    expect(await (await c.get(U, init)).json()).toEqual({ n: 2 });
  });
  it("keeps no failure and never caches a live read", async () => {
    const bad = make(503);
    await bad.get(U, { cache: "force-cache" });
    await bad.get(U, { cache: "force-cache" });
    expect(bad.calls()).toBe(2);
    const live = make();
    await live.get(U, { cache: "no-store" });
    await live.get(U, { cache: "no-store" });
    expect(live.calls()).toBe(2);
  });
});

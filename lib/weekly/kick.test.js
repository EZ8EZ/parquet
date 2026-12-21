import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { WATCHDOG_WORKFLOW, kickWatchdog } from "./kick.js";

describe("outside nudge for the weekly watchdog (D247)", () => {
  it("dispatches the watchdog workflow on main with the token", async () => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push({ url, init });
      return new Response(null, { status: 204 });
    };
    const r = await kickWatchdog({ token: "t0k", fetchImpl });
    expect(r).toEqual({ dispatched: WATCHDOG_WORKFLOW, repo: "EZ8EZ/parquet", ref: "main" });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.github.com/repos/EZ8EZ/parquet/actions/workflows/weekly-watchdog.yml/dispatches");
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.headers.authorization).toBe("Bearer t0k");
    expect(JSON.parse(calls[0].init.body)).toEqual({ ref: "main" });
  });
  it("fails loudly without a token, and on any answer but 204, without echoing the body", async () => {
    await expect(kickWatchdog({ token: "", fetchImpl: async () => new Response(null, { status: 204 }) })).rejects.toThrow(/GITHUB_DISPATCH_TOKEN/);
    const err = await kickWatchdog({ token: "t", fetchImpl: async () => new Response("secret-ish detail", { status: 403 }) }).catch((e) => e);
    expect(err.message).toBe("watchdog dispatch failed: HTTP 403");
  });
  it("is wired to the workflow that exists and accepts a manual dispatch, and vercel.json schedules it", () => {
    const wf = readFileSync(new URL(`../../.github/workflows/${WATCHDOG_WORKFLOW}`, import.meta.url), "utf8");
    expect(wf).toMatch(/workflow_dispatch/);
    const vj = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"));
    expect(vj.functions["app/api/weekly-kick/route.js"].experimentalTriggers).toEqual([{ type: "schedule/v1beta" }]);
    expect(vj.schedules["weekly-watchdog-kick"]).toMatchObject({ function: "api/weekly-kick" });
  });
});

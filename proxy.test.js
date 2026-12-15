/**
 * The redirect itself, through the real proxy and a real NextRequest.
 *
 * `lib/auth/entry.test.js` pins the decision; this pins the WIRING - that the lens
 * cookie is the one being read, that a redirect response actually comes back, and
 * that the matcher's exclusions are not silently doing the opposite of what they say.
 * The decision being correct in a module nobody calls would be no comfort at all.
 */
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy, config } from "./proxy";
function request(path, cookie) {
  const req = new NextRequest(new URL(`http://localhost:3000${path}`));
  if (cookie) req.cookies.set("parquet_roster", cookie);
  return req;
}
describe("the front door", () => {
  it("REDIRECTS a fresh browser to the picker", async () => {
    const res = await proxy(request("/"));
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")).pathname).toBe("/teams");
  });
  it("lets a returning reader straight through to Home", async () => {
    const res = await proxy(request("/", "3"));
    expect(res.headers.get("location")).toBeNull();
  });
  it("carries a deep link through the detour so a shared link survives", async () => {
    const res = await proxy(request("/web?trade=abc"));
    const location = new URL(res.headers.get("location"));
    expect(location.pathname).toBe("/teams");
    expect(location.searchParams.get("next")).toBe("/web?trade=abc");
  });
  it("does not bounce the picker, the claim link, or the explainer", async () => {
    for (const path of ["/teams", "/claim", "/claim/invalid", "/about"]) {
      expect((await proxy(request(path))).headers.get("location")).toBeNull();
    }
  });
  it("excludes API routes and static files from the matcher", async () => {
    // A POST bounced to an HTML page is a far more confusing failure than a 401,
    // and an icon has no reader to redirect.
    const matcher = new RegExp(`^${config.matcher[0]}$`);
    for (const path of [
      "/api/annotations",
      "/_next/static/chunk.js",
      "/favicon.png",
      "/manifest.webmanifest",
    ]) {
      expect(matcher.test(path)).toBe(false);
    }
    for (const path of ["/", "/roster", "/managers/3", "/teams"]) {
      expect(matcher.test(path)).toBe(true);
    }
  });
});

describe("focus mode (PARQUET_FULL_ACCESS_PASSWORD)", () => {
  const withPw = async (fn) => {
    const prev = process.env.PARQUET_FULL_ACCESS_PASSWORD;
    process.env.PARQUET_FULL_ACCESS_PASSWORD = "hunter2-test";
    try {
      await fn();
    } finally {
      if (prev === undefined) delete process.env.PARQUET_FULL_ACCESS_PASSWORD;
      else process.env.PARQUET_FULL_ACCESS_PASSWORD = prev;
    }
  };
  const withFull = async (req) => {
    const { accessToken } = await import("./lib/auth/focus.js");
    req.cookies.set("parquet_full", await accessToken("hunter2-test"));
    return req;
  };
  it("is off without the variable: every page opens as before", async () => {
    delete process.env.PARQUET_FULL_ACCESS_PASSWORD;
    const res = await proxy(request("/trade", "3"));
    expect(res.headers.get("location")).toBeNull();
  });
  it("sends a public visitor from any other page to the team picker, deep link kept (D188)", async () => {
    await withPw(async () => {
      const res = await proxy(request("/trade/finder?x=1", "3"));
      const loc = new URL(res.headers.get("location"));
      expect(loc.pathname).toBe("/teams");
      expect(loc.searchParams.get("next")).toBe("/trade/finder?x=1");
    });
  });
  it("sends a public visitor on Max PF, Report card and Trades to /teams?next= (owner's choice, D188)", async () => {
    await withPw(async () => {
      for (const path of ["/odds", "/numbers", "/max-pf", "/report-card?week=5", "/trades", "/trades/1408259317710295040", "/beta"]) {
        const loc = new URL((await proxy(request(path, "3"))).headers.get("location"));
        expect(loc.pathname, path).toBe("/teams");
        expect(loc.searchParams.get("next"), path).toBe(path);
      }
    });
  });
  it("leaves the public pages, the picker and the claim link open", async () => {
    await withPw(async () => {
      for (const path of ["/lockin", "/lockin?tab=players", "/recap", "/teams", "/teams?next=/max-pf", "/claim"]) {
        const res = await proxy(request(path, "3"));
        expect(res.headers.get("location"), path).toBeNull();
      }
    });
  });
  it("never loops: the picker opens with or without a team, and a locked page without a team lands there once", async () => {
    await withPw(async () => {
      expect((await proxy(request("/teams?next=%2Fmax-pf"))).headers.get("location")).toBeNull();
      const loc = new URL((await proxy(request("/max-pf"))).headers.get("location"));
      expect(loc.pathname).toBe("/teams");
      expect(loc.searchParams.get("next")).toBe("/max-pf");
    });
  });
  it("serves a focused visitor the lock page at Home (a rewrite, no round trip), what-if kept; you keep Home", async () => {
    await withPw(async () => {
      const res = await proxy(request("/?assume=t2L", "3"));
      expect(res.headers.get("location")).toBeNull();
      const loc = new URL(res.headers.get("x-middleware-rewrite"));
      expect(loc.pathname + loc.search).toBe("/lockin?assume=t2L");
      // a fresh browser still picks a team first
      expect(new URL((await proxy(request("/"))).headers.get("location")).pathname).toBe("/teams");
      expect((await proxy(await withFull(request("/", "3")))).headers.get("location")).toBeNull();
    });
  });
  it("lets the right cookie through and refuses a wrong one", async () => {
    await withPw(async () => {
      const { accessToken } = await import("./lib/auth/focus.js");
      for (const path of ["/roster", "/max-pf", "/beta", "/trades/1408259317710295040"]) {
        expect((await proxy(await withFull(request(path, "3")))).headers.get("location"), path).toBeNull();
      }
      const bad = request("/roster", "3");
      bad.cookies.set("parquet_full", await accessToken("wrong"));
      expect(new URL((await proxy(bad)).headers.get("location")).pathname).toBe("/teams");
    });
  });
});

describe("view as public (D188): a preview that keeps the password", () => {
  const withPw = async (fn) => {
    const prev = process.env.PARQUET_FULL_ACCESS_PASSWORD;
    process.env.PARQUET_FULL_ACCESS_PASSWORD = "hunter2-test";
    try {
      await fn();
    } finally {
      if (prev === undefined) delete process.env.PARQUET_FULL_ACCESS_PASSWORD;
      else process.env.PARQUET_FULL_ACCESS_PASSWORD = prev;
    }
  };
  const full = async (path, preview) => {
    const { accessToken } = await import("./lib/auth/focus.js");
    const req = request(path, "3");
    req.cookies.set("parquet_full", await accessToken("hunter2-test"));
    if (preview) req.cookies.set("parquet_preview", preview);
    return req;
  };
  it("on: a locked page redirects exactly as for a public visitor", async () => {
    await withPw(async () => {
      for (const path of ["/max-pf", "/beta", "/roster"]) {
        const loc = new URL((await proxy(await full(path, "1"))).headers.get("location"));
        expect(loc.pathname, path).toBe("/teams");
        expect(loc.searchParams.get("next"), path).toBe(path);
      }
      expect((await proxy(await full("/recap", "1"))).headers.get("location")).toBeNull();
      expect(new URL((await proxy(await full("/", "1"))).headers.get("x-middleware-rewrite")).pathname).toBe("/lockin");
    });
  });
  it("off: full access again with the same cookie, no password asked", async () => {
    await withPw(async () => {
      for (const path of ["/max-pf", "/beta", "/roster"]) {
        expect((await proxy(await full(path, null))).headers.get("location"), path).toBeNull();
        expect((await proxy(await full(path, "0"))).headers.get("location"), path).toBeNull();
      }
    });
  });
  it("means nothing without the password variable", async () => {
    delete process.env.PARQUET_FULL_ACCESS_PASSWORD;
    const req = request("/max-pf", "3");
    req.cookies.set("parquet_preview", "1");
    expect((await proxy(req)).headers.get("location")).toBeNull();
  });
});

describe("accessView (lib/auth/focus.js)", () => {
  it("reads the three views", async () => {
    const { accessToken, accessView } = await import("./lib/auth/focus.js");
    const env = { PARQUET_FULL_ACCESS_PASSWORD: "pw" };
    const tok = await accessToken("pw");
    expect(await accessView(undefined, undefined, env)).toEqual({ full: false, locked: true, preview: false, canPreview: false });
    expect(await accessView(tok, undefined, env)).toEqual({ full: true, locked: false, preview: false, canPreview: true });
    expect(await accessView(tok, "1", env)).toEqual({ full: false, locked: true, preview: true, canPreview: true });
    // a preview cookie without the password is ignored
    expect(await accessView(undefined, "1", env)).toEqual({ full: false, locked: true, preview: false, canPreview: false });
    expect(await accessView(undefined, "1", {})).toEqual({ full: true, locked: false, preview: false, canPreview: false });
  });
});

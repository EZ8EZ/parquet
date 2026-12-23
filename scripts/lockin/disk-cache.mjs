/**
 * D254: a small stand-in for Next's fetch data cache, for scripts that run the app's engine in plain
 * node every ten minutes. It honours the cache options the app already passes to fetch
 * (`cache: "force-cache"`, `next: { revalidate }`), so a finished season's game log is asked of
 * Sleeper once per job, not 144 times a day. Only complete 200 responses are kept.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Seconds a request may be answered from disk: 0 = never, Infinity = always. */
export function lifeOf(url, init = {}, extra = {}) {
  const method = (init.method || "GET").toUpperCase();
  if (method !== "GET") return 0;
  const { pathname } = new URL(url);
  if (extra[pathname] != null) return extra[pathname];
  if (init.next?.revalidate > 0) return init.next.revalidate;
  return init.cache === "force-cache" ? Infinity : 0;
}

/** fetch with a disk cache in `dir`. `extra`: { pathname: seconds } for reads the app caches another way. */
export function diskCachedFetch(dir, { fetchImpl = globalThis.fetch, extra = {}, now = Date.now } = {}) {
  mkdirSync(dir, { recursive: true });
  return async (input, init = {}) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : null;
    const life = url ? lifeOf(url, init, extra) : 0;
    if (!life) return fetchImpl(input, init);
    const file = join(dir, createHash("sha1").update(url).digest("hex"));
    if (existsSync(file) && now() - statSync(file).mtimeMs < life * 1000) return new Response(readFileSync(file), { status: 200, headers: { "content-type": "application/json" } });
    const res = await fetchImpl(input, init);
    if (res.status !== 200) return res;
    const body = Buffer.from(await res.arrayBuffer());
    writeFileSync(`${file}.tmp`, body);
    renameSync(`${file}.tmp`, file);
    return new Response(body, { status: 200, headers: { "content-type": res.headers.get("content-type") ?? "application/json" } });
  };
}

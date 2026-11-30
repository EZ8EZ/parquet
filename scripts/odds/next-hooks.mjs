const ROOT = new URL("../../", import.meta.url);
export async function resolve(spec, ctx, next) {
  if (/^next\/(cache|headers|navigation|server)$/.test(spec)) return next(`${spec}.js`, ctx);
  if (spec.startsWith("@/")) return next(new URL(spec.slice(2) + (/\.\w+$/.test(spec) ? "" : ".js"), ROOT).href, ctx);
  return next(spec, ctx);
}

/** A chance as marks out of 20: none or all of them only when it is exactly that. Tiny on purpose, for the phone. */
export function marks20(p) {
  if (typeof p !== "number" || !(p >= 0 && p <= 1)) return null;
  return p === 0 ? 0 : p === 1 ? 20 : Math.min(19, Math.max(1, Math.round(p * 20)));
}

/**
 * Remembers which schema a parsed response already passed (D276), so a reader further in does not
 * check a few hundred game logs a second time. The answer is then the shared object itself, not a
 * copy: treat it as read-only.
 */
const passed = new WeakMap();
export function markChecked(data, schema) {
  if (data && typeof data === "object") passed.set(data, schema);
  return data;
}
export const isChecked = (data, schema) => !!data && typeof data === "object" && passed.get(data) === schema;
